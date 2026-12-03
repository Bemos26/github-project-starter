import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (error || data !== true) throw new Error("Forbidden: super admins only");
}

export const getAdminDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const [
      { data: events, error: evErr },
      { data: tiers, error: tierErr },
      { data: orders, error: ordErr },
      { data: tickets, error: tErr },
    ] = await Promise.all([
      context.supabase
        .from("events")
        .select(
          "id, title, subtitle, event_date, time_label, venue, is_active, created_at, updated_at",
        )
        .order("created_at", { ascending: false }),
      context.supabase
        .from("ticket_tiers")
        .select("id, event_id, name, price_kes, perks, capacity, is_active, sort_order, created_at")
        .order("sort_order", { ascending: true })
        .order("price_kes", { ascending: true }),
      context.supabase
        .from("orders")
        .select(
          "id, event_id, buyer_name, buyer_email, buyer_phone, total_amount_kes, paystack_reference, status, channel, payment_method, email_sent_at, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(250),
      context.supabase
        .from("tickets")
        .select("id, order_id, event_id, tier_id, ticket_code, checked_in_at, created_at")
        .order("created_at", { ascending: false }),
    ]);

    if (evErr || tierErr || ordErr || tErr) {
      throw new Error("Could not load admin dashboard data");
    }

    const orderList = orders ?? [];
    const ticketList = tickets ?? [];
    const tierList = tiers ?? [];
    const eventList = events ?? [];

    const paidOrderIds = new Set(orderList.filter((o) => o.status === "paid").map((o) => o.id));
    const paidOrders = orderList.filter((o) => o.status === "paid");
    const paidTickets = ticketList.filter((t) => paidOrderIds.has(t.order_id));

    const totalRevenueKes = paidOrders.reduce((acc, o) => acc + o.total_amount_kes, 0);
    const checkedInCount = paidTickets.filter((t) => t.checked_in_at !== null).length;

    const channelBreakdown: Record<string, { count: number; revenueKes: number }> = {
      mpesa: { count: 0, revenueKes: 0 },
      airtel: { count: 0, revenueKes: 0 },
      bank: { count: 0, revenueKes: 0 },
      card: { count: 0, revenueKes: 0 },
      other: { count: 0, revenueKes: 0 },
    };

    for (const o of paidOrders) {
      const m = (o.payment_method ?? "other").toLowerCase();
      const bucket = m === "mpesa" || m === "airtel" || m === "bank" || m === "card" ? m : "other";
      const entry = channelBreakdown[bucket]!;
      entry.count += 1;
      entry.revenueKes += o.total_amount_kes;
    }

    const tierStats: Record<string, { sold: number; checkedIn: number }> = {};
    for (const t of paidTickets) {
      const current = tierStats[t.tier_id] ?? { sold: 0, checkedIn: 0 };
      current.sold += 1;
      if (t.checked_in_at) current.checkedIn += 1;
      tierStats[t.tier_id] = current;
    }

    const ticketsByOrder: Record<
      string,
      { ticket_code: string; tier_id: string; checked_in_at: string | null }[]
    > = {};
    for (const t of ticketList) {
      const list = ticketsByOrder[t.order_id] ?? [];
      list.push({ ticket_code: t.ticket_code, tier_id: t.tier_id, checked_in_at: t.checked_in_at });
      ticketsByOrder[t.order_id] = list;
    }

    return {
      events: eventList,
      tiers: tierList.map((tier) => ({
        ...tier,
        sold: tierStats[tier.id]?.sold ?? 0,
        checkedIn: tierStats[tier.id]?.checkedIn ?? 0,
      })),
      orders: orderList.map((o) => ({
        ...o,
        tickets: ticketsByOrder[o.id] ?? [],
      })),
      stats: {
        totalRevenueKes,
        paidOrdersCount: paidOrders.length,
        totalTicketsSold: paidTickets.length,
        checkedInCount,
        channelBreakdown,
      },
    };
  });

const eventSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(300).nullable().optional(),
  eventDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  timeLabel: z.string().trim().max(120).nullable().optional(),
  venue: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean(),
});

export const upsertEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => eventSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const payload = {
      title: data.title,
      subtitle: data.subtitle ?? null,
      event_date: data.eventDate ?? null,
      time_label: data.timeLabel ?? null,
      venue: data.venue ?? null,
      is_active: data.isActive,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("events")
        .update(payload)
        .eq("id", data.id)
        .select("*")
        .single();
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, event: updated };
    }

    const { data: created, error } = await context.supabase
      .from("events")
      .insert(payload)
      .select("*")
      .single();
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, event: created };
  });

const tierSchema = z.object({
  id: z.string().uuid().optional(),
  eventId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  priceKes: z.number().int().min(0).max(1_000_000),
  perks: z.array(z.string().trim().min(1).max(140)).max(12),
  capacity: z.number().int().min(1).max(100_000).nullable(),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(999),
});

export const upsertTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => tierSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const payload = {
      event_id: data.eventId,
      name: data.name,
      price_kes: data.priceKes,
      perks: data.perks,
      capacity: data.capacity,
      is_active: data.isActive,
      sort_order: data.sortOrder,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("ticket_tiers")
        .update(payload)
        .eq("id", data.id)
        .select("*")
        .single();
      if (error) return { ok: false as const, error: error.message };
      return { ok: true as const, tier: updated };
    }

    const { data: created, error } = await context.supabase
      .from("ticket_tiers")
      .insert(payload)
      .select("*")
      .single();
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const, tier: created };
  });

export const deleteTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ tierId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { count } = await context.supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("tier_id", data.tierId);
    if ((count ?? 0) > 0) {
      return {
        ok: false as const,
        error: "This tier already has tickets issued. Disable it instead of deleting.",
      };
    }
    const { error } = await context.supabase.from("ticket_tiers").delete().eq("id", data.tierId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
