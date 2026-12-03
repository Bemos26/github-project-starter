import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type PublicTier = {
  id: string;
  event_id: string;
  name: string;
  price_kes: number;
  perks: string[];
  capacity: number | null;
  sort_order: number;
  sold_count: number;
  remaining: number | null;
};

export type PublicEvent = {
  id: string;
  title: string;
  subtitle: string | null;
  event_date: string | null;
  time_label: string | null;
  venue: string | null;
};

export const getPublicCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: events, error: eventsErr } = await supabaseAdmin
    .from("events")
    .select("id, title, subtitle, event_date, time_label, venue")
    .eq("is_active", true)
    .order("event_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (eventsErr) throw new Error("Failed to load concert details");

  const activeEvents: PublicEvent[] = events ?? [];
  const primary = activeEvents[0] ?? null;
  if (!primary) {
    return { event: null, events: [] as PublicEvent[], tiers: [] as PublicTier[] };
  }

  const { data: tiers, error: tiersErr } = await supabaseAdmin
    .from("ticket_tiers")
    .select("id, event_id, name, price_kes, perks, capacity, sort_order")
    .eq("event_id", primary.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("price_kes", { ascending: true });

  if (tiersErr) throw new Error("Failed to load ticket tiers");

  const holdSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: held } = await supabaseAdmin
    .from("tickets")
    .select("tier_id, orders!inner(status, created_at)")
    .eq("event_id", primary.id)
    .or(`status.eq.paid,and(status.eq.pending,created_at.gte.${holdSince})`, {
      referencedTable: "orders",
    });

  const soldByTier: Record<string, number> = {};
  for (const row of held ?? []) {
    soldByTier[row.tier_id] = (soldByTier[row.tier_id] ?? 0) + 1;
  }

  const publicTiers: PublicTier[] = (tiers ?? []).map((t) => {
    const sold = soldByTier[t.id] ?? 0;
    return {
      ...t,
      sold_count: sold,
      remaining: t.capacity !== null ? Math.max(t.capacity - sold, 0) : null,
    };
  });

  return {
    event: primary,
    events: activeEvents,
    tiers: publicTiers,
  };
});

export const getPublicTicketByCode = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ ticketCode: z.string().trim().min(4).max(32) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const code = data.ticketCode.trim().toUpperCase();

    const { data: ticket, error } = await supabaseAdmin
      .from("tickets")
      .select(
        "ticket_code, qr_token, checked_in_at, orders!inner(status, buyer_name, payment_method), ticket_tiers!inner(name, price_kes, perks), events!inner(title, subtitle, event_date, time_label, venue)",
      )
      .eq("ticket_code", code)
      .maybeSingle();

    if (error || !ticket) return { found: false as const };

    const isPaid = ticket.orders.status === "paid";
    return {
      found: true as const,
      ticketCode: ticket.ticket_code,
      qrToken: isPaid ? ticket.qr_token : null,
      checkedInAt: ticket.checked_in_at,
      orderStatus: ticket.orders.status,
      buyerName: ticket.orders.buyer_name,
      paymentMethod: ticket.orders.payment_method,
      tierName: ticket.ticket_tiers.name,
      priceKes: ticket.ticket_tiers.price_kes,
      perks: ticket.ticket_tiers.perks,
      event: ticket.events,
    };
  });
