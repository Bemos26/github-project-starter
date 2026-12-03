import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function loadOrderTickets(orderId: string) {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, buyer_name, total_amount_kes, payment_method, events(title, subtitle, event_date, time_label, venue)")
    .eq("id", orderId)
    .single();
  const { data: tickets } = await supabaseAdmin
    .from("tickets")
    .select("ticket_code, qr_token, ticket_tiers(name)")
    .eq("order_id", orderId)
    .order("ticket_code");
  return {
    status: order?.status ?? "pending",
    buyerName: order?.buyer_name ?? "",
    totalKes: order?.total_amount_kes ?? 0,
    paymentMethod: order?.payment_method ?? null,
    event: order?.events ?? null,
    tickets: (tickets ?? []).map((t) => ({ ticketCode: t.ticket_code, qrToken: t.qr_token, tier: t.ticket_tiers?.name ?? "" })),
  };
}
