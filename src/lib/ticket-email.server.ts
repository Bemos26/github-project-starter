import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendTemplateEmail } from "./email-templates/send-email";
import { loadOrderTickets } from "./order-view.server";

export type TicketEmailResult = { sent: boolean; reason?: string };

const SITE_URL = "https://kiambuphilharmonic.co.ke";

/** Sends the ticket email for a paid order and stamps orders.email_sent_at. */
export async function deliverTicketEmail(orderId: string, opts: { force?: boolean } = {}): Promise<TicketEmailResult> {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, email_sent_at, buyer_email")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || order.status !== "paid") return { sent: false, reason: "order_not_paid" };
  if (order.email_sent_at && !opts.force) return { sent: false, reason: "already_sent" };

  const view = await loadOrderTickets(orderId);
  const ev = view.event;
  const result = await sendTemplateEmail("ticket-confirmation", order.buyer_email, {
    templateData: {
      buyerName: view.buyerName,
      eventTitle: ev?.title,
      eventWhen: [ev?.event_date, ev?.time_label].filter(Boolean).join(" · "),
      venue: ev?.venue,
      totalKes: view.totalKes,
      tickets: view.tickets.map((t) => ({ ticketCode: t.ticketCode, tier: t.tier, qrUrl: `${SITE_URL}/api/public/qr/${t.qrToken}.png` })),
    },
    // Resends (force) get a fresh key so they actually go out.
    idempotencyKey: opts.force ? `ticket-confirmation-${orderId}-${Date.now()}` : `ticket-confirmation-${orderId}`,
  });
  if (!result.sent) return { sent: false, reason: result.reason };
  await supabaseAdmin.from("orders").update({ email_sent_at: new Date().toISOString() }).eq("id", orderId);
  return { sent: true };
}
