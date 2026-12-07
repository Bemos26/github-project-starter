import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const MAX_BODY_BYTES = 64 * 1024;
const invoiceId = z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/);

/** Convert decimal KES to cents without floating-point multiplication. */
export function decimalToMinor(value: string | number): number {
  const text = String(value);
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(text)) throw new Error("Invalid payment amount");
  const [whole = "0", fraction = ""] = text.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("Invalid payment amount");
  return minor;
}

const money = z.union([z.string().max(20), z.number().finite().nonnegative()])
  .transform((value, ctx) => {
    try { return decimalToMinor(value); }
    catch { ctx.addIssue({ code: "custom", message: "Invalid decimal amount" }); return z.NEVER; }
  });

export const verifiedInvoiceSchema = z.object({
  invoice_id: invoiceId,
  api_ref: z.string().max(140).nullable(),
  state: z.enum(["PENDING", "PROCESSING", "RETRY", "PARTIAL", "COMPLETE", "FAILED", "CANCELED"]),
  currency: z.string().regex(/^[A-Z]{3}$/),
  value: money,
  charges: money,
  net_amount: money,
  clearing_status: z.string().max(40).nullable().optional(),
  provider: z.string().max(80).nullable().optional(),
}).refine((invoice) => invoice.value === invoice.charges + invoice.net_amount, {
  message: "Invoice amounts do not reconcile",
});

export type VerifiedIntasendInvoice = z.infer<typeof verifiedInvoiceSchema>;

export function challengeMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  return timingSafeEqual(
    createHash("sha256").update(provided).digest(),
    createHash("sha256").update(expected).digest(),
  );
}

async function readLimitedBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > MAX_BODY_BYTES) { await reader.cancel(); return null; }
    chunks.push(chunk.value);
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(joined);
}

type WebhookDependencies = {
  challenge: string | undefined;
  verifyInvoice: (id: string) => Promise<VerifiedIntasendInvoice>;
  saveInvoice: (invoice: VerifiedIntasendInvoice) => Promise<void>;
};

/** Intake only: never issues tickets or sends money while migration is pending. */
export async function receiveIntasendWebhook(request: Request, deps: WebhookDependencies): Promise<Response> {
  if (!deps.challenge) return new Response("Webhook not configured", { status: 503 });
  const raw = await readLimitedBody(request);
  if (raw === null) return new Response("Payload too large", { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); }
  catch { return new Response("Invalid JSON", { status: 400 }); }
  const envelope = z.object({
    challenge: z.string().min(1).max(512),
    topic: z.string().min(1).max(80),
  }).safeParse(body);
  if (!envelope.success || !challengeMatches(envelope.data.challenge, deps.challenge)) {
    return new Response("Invalid challenge", { status: 401 });
  }
  if (envelope.data.topic !== "collection_event") return new Response("ok");
  const payload = z.object({ invoice_id: invoiceId }).safeParse(body);
  if (!payload.success) return new Response("Invalid invoice", { status: 400 });
  try {
    // Never trust amounts, completion or clearing status supplied in the notice.
    const invoice = await deps.verifyInvoice(payload.data.invoice_id);
    if (invoice.invoice_id !== payload.data.invoice_id) throw new Error("Invoice mismatch");
    await deps.saveInvoice(invoice);
    return new Response("ok");
  } catch {
    // A non-2xx response lets the provider retry. Do not log the secret or payload.
    console.error("IntaSend webhook verification or storage failed");
    return new Response("Please retry", { status: 503 });
  }
}
