import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isValidPayment, paymentMethodFrom } from "./ticketing";
import { deliverTicketEmail } from "./ticket-email.server";

function secretKey(): string {
  const key = process.env["PAYSTACK_SECRET_KEY"];
  if (!key) throw new Error("Paystack is not configured");
  return key;
}

export async function paystack<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`https://api.paystack.co/${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const payload = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!res.ok || !payload?.status) {
    console.error(`Paystack ${path} failed [${res.status}]: ${payload?.message ?? "no body"}`);
    throw new Error(`Paystack request failed [${res.status}]`);
  }
  return payload.data as T;
}

export function verifyPaystackSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha512", secretKey()).update(rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Single source of truth for marking an order paid. Idempotent. */
export async function confirmPayment(reference: string): Promise<{ paid: boolean; orderId: string | null }> {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, total_amount_kes, email_sent_at")
    .eq("paystack_reference", reference)
    .maybeSingle();
  if (!order) return { paid: false, orderId: null };

  if (order.status !== "paid") {
    const tx = await paystack<{ status: string; amount: number; currency: string; channel: string; authorization?: { bank?: string } }>(
      `transaction/verify/${encodeURIComponent(reference)}`,
    );
    if (!isValidPayment(tx, order.total_amount_kes)) {
      if (tx.status === "failed") {
        await supabaseAdmin.from("orders").update({ status: "failed" }).eq("id", order.id).eq("status", "pending");
      }
      return { paid: false, orderId: order.id };
    }
    // Guarded on old status so concurrent confirmations update once.
    await supabaseAdmin
      .from("orders")
      .update({ status: "paid", payment_method: paymentMethodFrom(tx.channel, tx.authorization?.bank) })
      .eq("id", order.id)
      .neq("status", "paid");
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
