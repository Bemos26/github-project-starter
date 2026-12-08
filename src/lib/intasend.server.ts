import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifiedInvoiceSchema, type VerifiedIntasendInvoice } from "./intasend-webhook";
import { normalizePhoneForIntasend, paymentMethodFrom } from "./ticketing";
import { deliverTicketEmail } from "./ticket-email.server";

function secretKey(): string {
  const key = process.env["INTASEND_SECRET_KEY"]?.trim();
  if (!key) throw new Error("IntaSend secret key is not configured");
  return key;
}

function publicKey(): string {
  const key = (
    process.env["INTASEND_PUBLIC_KEY"] || process.env["VITE_INTASEND_PUBLIC_KEY"]
  )?.trim();
  if (!key) throw new Error("IntaSend public key is not configured");
  return key;
}

/** Publishable key + environment for the browser pop-up SDK. The publishable key is designed to be public. */
export function intasendPublicConfig(): { publishableKey: string; live: boolean } {
  const key = publicKey();
  return { publishableKey: key, live: key.includes("_live_") };
}

function intasendBaseUrl(): string {
  return "https://api.intasend.com/api/v1";
}

function formatErrorValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(formatErrorValue).join(", ");
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatIntasendError(status: number, payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return `Could not start IntaSend checkout (HTTP ${status})`;
  }
  const obj = payload as Record<string, unknown>;
  if (typeof obj["detail"] === "string" && obj["detail"]) {
    return `IntaSend checkout failed (${status}): ${obj["detail"]}`;
  }
  if (typeof obj["message"] === "string" && obj["message"]) {
    return `IntaSend checkout failed (${status}): ${obj["message"]}`;
  }
  const parts: string[] = [];
  for (const [field, val] of Object.entries(obj)) {
    if ((Array.isArray(val) && val.length > 0) || (typeof val === "string" && val)) {
      parts.push(`${field}: ${formatErrorValue(val)}`);
    } else if (val !== null && typeof val === "object" && !Array.isArray(val)) {
      parts.push(`${field}: ${formatErrorValue(val)}`);
    }
  }
  if (parts.length > 0) {
    return `IntaSend checkout failed (${status}): ${parts.join("; ")}`;
  }
  return `Could not start IntaSend checkout (HTTP ${status})`;
}

export function parseVerifiedInvoicePayload(payload: unknown): VerifiedIntasendInvoice {
  const wrapped = z.object({ invoice: verifiedInvoiceSchema }).safeParse(payload);
  if (wrapped.success) return wrapped.data.invoice;
  return verifiedInvoiceSchema.parse(payload);
}

export async function createIntasendCheckout(input: {
  amountKes: number;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string | undefined;
  host: string;
  redirectUrl: string;
  apiRef: string;
}): Promise<{ url: string; checkoutId: string | null }> {
  const pubKey = publicKey();
  const normalizedPhone = normalizePhoneForIntasend(input.phoneNumber);

  const res = await fetch(`${intasendBaseUrl()}/checkout/`, {
    method: "POST",
    headers: {
      "X-IntaSend-Public-API-Key": pubKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      public_key: pubKey,
      amount: input.amountKes,
      currency: "KES",
      email: input.email,
      first_name: input.firstName,
      last_name: input.lastName,
      ...(normalizedPhone ? { phone_number: normalizedPhone } : {}),
      host: input.host,
      redirect_url: input.redirectUrl,
      api_ref: input.apiRef,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const payload = (await res.json().catch(() => null)) as {
    url?: string;
    id?: string;
    detail?: string;
    message?: string;
  } | null;

  if (!res.ok || !payload?.url) {
    const reason = formatIntasendError(res.status, payload);
    console.error(reason);
    throw new Error(reason);
  }

  return {
    url: payload.url,
    checkoutId: typeof payload.id === "string" ? payload.id : null,
  };
}

export async function fetchIntasendPaymentStatus(params: {
  invoiceId?: string | undefined;
  checkoutId?: string | undefined;
  signature?: string | undefined;
}): Promise<VerifiedIntasendInvoice> {
  const secKey = secretKey();
  const body: Record<string, string> = {};
  if (params.invoiceId) body["invoice_id"] = params.invoiceId;
  if (params.checkoutId) body["checkout_id"] = params.checkoutId;
  if (params.signature) body["signature"] = params.signature;

  if (!body["invoice_id"] && !body["checkout_id"]) {
    throw new Error("Missing IntaSend invoice_id or checkout_id");
  }

  const res = await fetch(`${intasendBaseUrl()}/payment/status/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`IntaSend status check failed [${res.status}]`);
  }

  const payload: unknown = await res.json();
  return parseVerifiedInvoicePayload(payload);
}

export async function saveVerifiedIntasendInvoice(invoice: VerifiedIntasendInvoice): Promise<void> {
  const { error } = await supabaseAdmin.from("intasend_collection_inbox").upsert(
    {
      invoice_id: invoice.invoice_id,
      api_ref: invoice.api_ref,
      state: invoice.state,
      currency: invoice.currency,
      value_minor: invoice.value,
      charges_minor: invoice.charges,
      net_amount_minor: invoice.net_amount,
      clearing_status: invoice.clearing_status ?? null,
      provider: invoice.provider ?? null,
      verified_at: new Date().toISOString(),
    },
    { onConflict: "invoice_id" },
  );
  if (error) throw new Error("Could not store verified invoice");
}

/** Single source of truth for confirming an IntaSend order and triggering ticket email delivery. Idempotent. */
export async function confirmIntasendOrder(
  invoice: Pick<VerifiedIntasendInvoice, "api_ref" | "state" | "currency" | "value" | "provider">,
): Promise<{ paid: boolean; orderId: string | null }> {
  if (!invoice.api_ref) return { paid: false, orderId: null };

  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, status, total_amount_kes, email_sent_at")
    .eq("paystack_reference", invoice.api_ref)
    .maybeSingle();

  if (error) throw new Error("Could not look up the order for this IntaSend payment");
  if (!order) return { paid: false, orderId: null };

  if (order.status !== "paid") {
    if (invoice.state === "FAILED" || invoice.state === "CANCELED") {
      const nextStatus = invoice.state === "CANCELED" ? "cancelled" : "failed";
      const { error: statusError } = await supabaseAdmin
        .from("orders")
        .update({ status: nextStatus })
        .eq("id", order.id)
        .eq("status", "pending");
      if (statusError) throw new Error("Could not record the IntaSend payment status");
      return { paid: false, orderId: order.id };
    }

    const validComplete =
      invoice.state === "COMPLETE" &&
      invoice.currency === "KES" &&
      invoice.value === order.total_amount_kes * 100;
    if (!validComplete) {
      return { paid: false, orderId: order.id };
    }

    const { error: paymentError } = await supabaseAdmin
      .from("orders")
      .update({
        status: "paid",
        payment_method: paymentMethodFrom(
          invoice.provider ?? undefined,
          invoice.provider ?? undefined,
        ),
      })
      .eq("id", order.id)
      .neq("status", "paid");
    if (paymentError) throw new Error("Could not record the confirmed IntaSend payment");
  }

  if (!order.email_sent_at) {
    try {
      await deliverTicketEmail(order.id);
    } catch (e) {
      console.error("Ticket email failed", e);
    }
  }

  return { paid: true, orderId: order.id };
}

/** Verifies an order by reference, checking already-paid state, verified inbox rows, and optional redirect status lookup. */
export async function verifyIntasendCheckout(params: {
  reference: string;
  trackingId?: string | undefined;
  checkoutId?: string | undefined;
  signature?: string | undefined;
}): Promise<{ paid: boolean; orderId: string | null }> {
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, status, email_sent_at")
    .eq("paystack_reference", params.reference)
    .maybeSingle();

  if (error) throw new Error("Could not look up the order for this IntaSend payment");
  if (!order) return { paid: false, orderId: null };

  if (order.status === "paid") {
    if (!order.email_sent_at) {
      try {
        await deliverTicketEmail(order.id);
      } catch (e) {
        console.error("Ticket email failed", e);
      }
    }
    return { paid: true, orderId: order.id };
  }

  // Check if webhook has already recorded a verified COMPLETE invoice for this order reference.
  const { data: inbox } = await supabaseAdmin
    .from("intasend_collection_inbox")
    .select("invoice_id, api_ref, state, currency, value_minor, provider")
    .eq("api_ref", params.reference)
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (inbox) {
    try {
      // Re-read IntaSend's current invoice state rather than treating an earlier
      // failure notice as final; M-Pesa confirmation can arrive after the notice.
      const invoice = await fetchIntasendPaymentStatus({ invoiceId: inbox.invoice_id });
      await saveVerifiedIntasendInvoice(invoice);
      if (invoice.api_ref === params.reference) return await confirmIntasendOrder(invoice);
    } catch (e) {
      // Logged and treated as "not confirmed yet": the confirmation page keeps polling, so a
      // transient failure retries instead of showing the buyer an error. Never reports paid.
      console.error("IntaSend invoice refresh failed", { reference: params.reference, error: e });
    }
  }

  // Fallback when buyer lands on redirect before webhook arrives.
  if (params.trackingId || params.checkoutId) {
    try {
      const invoice = await fetchIntasendPaymentStatus({
        invoiceId: params.trackingId,
        checkoutId: params.checkoutId,
        signature: params.signature,
      });
      await saveVerifiedIntasendInvoice(invoice);
      if (invoice.api_ref === params.reference) {
        return await confirmIntasendOrder(invoice);
      }
    } catch (e) {
      console.error("IntaSend redirect status verification failed", { reference: params.reference, error: e });
    }
  }

  return { paid: false, orderId: order.id };
}
