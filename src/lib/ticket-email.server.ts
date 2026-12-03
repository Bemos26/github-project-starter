import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type TicketEmailResult = { sent: boolean; reason?: string };

/**
 * Sends the ticket email for a paid order and stamps orders.email_sent_at.
 * Waiting on the email domain: until it is set up this returns not_configured
 * and leaves email_sent_at empty so the next verify/webhook/resend retries.
 */
export async function deliverTicketEmail(orderId: string, opts: { force?: boolean } = {}): Promise<TicketEmailResult> {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, email_sent_at")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.status !== "paid") return { sent: false, reason: "order_not_paid" };
  if (order.email_sent_at && !opts.force) return { sent: false, reason: "already_sent" };
  return { sent: false, reason: "email_not_configured" };
}
