import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const initSchema = z.object({
  eventId: z.guid(),
  buyerName: z.string().trim().min(2).max(120),
  buyerEmail: z.string().trim().email().max(200),
  buyerPhone: z.string().trim().max(30).optional(),
  selections: z
    .array(z.object({ tierId: z.guid(), quantity: z.number().int().min(0).max(20) }))
    .min(1)
    .max(10),
  origin: z.string().max(200),
  // "inline" opens IntaSend's pop-up on our page; "hosted" redirects to IntaSend's full page.
  mode: z.enum(["inline", "hosted"]).optional(),
});

const APP_HOSTS = [
  "spark-and-clone-starter.lovable.app",
  "kiambuphilharmonic.co.ke",
  "www.kiambuphilharmonic.co.ke",
];
const PUBLISHED_URL = "https://spark-and-clone-starter.lovable.app";

function returnOrigin(browserOrigin: string): string {
  if (!URL.canParse(browserOrigin)) return PUBLISHED_URL;
  const { protocol, hostname, origin } = new URL(browserOrigin);
  const projectId = process.env["__LOVABLE_PROJECT_ID"] ?? "";
  const preview = new RegExp(
    `^id-preview(-[a-z0-9]+)?--${projectId}(\\.[a-z0-9-]+)?\\.lovable\\.app$`,
  );
  const own =
    (projectId !== "" && preview.test(hostname)) ||
    hostname === `project--${projectId}.lovable.app` ||
    APP_HOSTS.includes(hostname);
  return protocol === "https:" && own ? origin : PUBLISHED_URL;
}

export const initializeCheckout = createServerFn({ method: "POST" })
  .inputValidator((d) => initSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createIntasendCheckout } = await import("./intasend.server");
    const { priceOrder, generateTicketCode, splitFullName } = await import("./ticketing");

    const { data: event } = await supabaseAdmin
      .from("events")
      .select("id, is_active")
      .eq("id", data.eventId)
      .maybeSingle();
    if (!event?.is_active) return { ok: false as const, error: "This concert is not on sale" };

    const { data: tiers } = await supabaseAdmin
      .from("ticket_tiers")
      .select("id, name, price_kes, capacity, is_active")
      .eq("event_id", data.eventId);

    // Seats held: paid orders, plus pending orders from the last 30 minutes.
    const holdSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data: held } = await supabaseAdmin
      .from("tickets")
      .select("tier_id, orders!inner(status, created_at)")
      .eq("event_id", data.eventId)
      .or(`status.eq.paid,and(status.eq.pending,created_at.gte.${holdSince})`, {
        referencedTable: "orders",
      });
    const sold: Record<string, number> = {};
    for (const t of held ?? []) sold[t.tier_id] = (sold[t.tier_id] ?? 0) + 1;

    const priced = priceOrder(tiers ?? [], data.selections, sold);
    if (!priced.ok) return { ok: false as const, error: priced.error };

    const reference = `KPO-${crypto.randomUUID()}`;
    const { data: order, error: orderErr } = await supabaseAdmin
      .from("orders")
      .insert({
        event_id: data.eventId,
        buyer_name: data.buyerName,
        buyer_email: data.buyerEmail.toLowerCase(),
        buyer_phone: data.buyerPhone || null,
        total_amount_kes: priced.totalKes,
        paystack_reference: reference,
        status: "pending",
        channel: "online",
      })
      .select("id")
      .single();
    if (orderErr || !order) throw new Error("Could not create order");

    const rows = priced.lines.flatMap((l) =>
      Array.from({ length: l.quantity }, () => ({
        order_id: order.id,
        event_id: data.eventId,
        tier_id: l.tier.id,
        ticket_code: generateTicketCode(),
      })),
    );
    let { error: tErr } = await supabaseAdmin.from("tickets").insert(rows);
    if (tErr) {
      // Rare code collision: regenerate once.
      rows.forEach((r) => (r.ticket_code = generateTicketCode()));
      ({ error: tErr } = await supabaseAdmin.from("tickets").insert(rows));
      if (tErr) throw new Error("Could not create tickets");
    }

    const host = returnOrigin(data.origin);
    const redirectUrl = `${host}/checkout/complete?reference=${encodeURIComponent(reference)}`;

    if (data.mode === "inline") {
      try {
        const { intasendPublicConfig } = await import("./intasend.server");
        return {
          ok: true as const,
          mode: "inline" as const,
          reference,
          totalKes: priced.totalKes,
          redirectUrl,
          ...intasendPublicConfig(),
        };
      } catch (err) {
        // Pop-up not possible (e.g. key missing): fall through to the hosted checkout.
        console.error("Inline checkout unavailable, using hosted checkout", err);
      }
    }

    const { firstName, lastName } = splitFullName(data.buyerName);
    try {
      const checkout = await createIntasendCheckout({
        amountKes: priced.totalKes,
        email: data.buyerEmail.toLowerCase(),
        firstName,
        lastName,
        phoneNumber: data.buyerPhone || undefined,
        host,
        redirectUrl,
        apiRef: reference,
      });

      return { ok: true as const, mode: "hosted" as const, authorizationUrl: checkout.url, reference };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : "Could not start IntaSend checkout",
      };
    }
  });

const hostedSchema = z.object({
  reference: z.string().regex(/^KPO-[0-9a-f-]{36}$/),
  origin: z.string().max(200),
});

/** Fallback when the pop-up cannot load: create the full-page checkout for an existing pending order. */
export const startHostedCheckout = createServerFn({ method: "POST" })
  .inputValidator((d) => hostedSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createIntasendCheckout } = await import("./intasend.server");
    const { splitFullName } = await import("./ticketing");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, status, buyer_name, buyer_email, buyer_phone, total_amount_kes")
      .eq("paystack_reference", data.reference)
      .maybeSingle();
    if (!order || order.status !== "pending") {
      return { ok: false as const, error: "This order can no longer be paid. Please start again." };
    }
    const host = returnOrigin(data.origin);
    const { firstName, lastName } = splitFullName(order.buyer_name);
    try {
      const checkout = await createIntasendCheckout({
        amountKes: order.total_amount_kes,
        email: order.buyer_email,
        firstName,
        lastName,
        phoneNumber: order.buyer_phone || undefined,
        host,
        redirectUrl: `${host}/checkout/complete?reference=${encodeURIComponent(data.reference)}`,
        apiRef: data.reference,
      });
      return { ok: true as const, authorizationUrl: checkout.url };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : "Could not start IntaSend checkout" };
    }
  });

// Extra redirect parameters from IntaSend are hints only. A malformed or oversized one must never
// block verification, so each is dropped (not rejected) when it doesn't fit.
const hint = (max: number) => z.string().trim().max(max).optional().catch(undefined);
const verifySchema = z.object({
  reference: z.string().regex(/^KPO-[0-9a-f-]{36}$/),
  trackingId: hint(120),
  checkoutId: hint(120),
  signature: hint(2048),
});

export const verifyCheckout = createServerFn({ method: "POST" })
  .inputValidator((d) => verifySchema.parse(d))
  .handler(async ({ data }) => {
    const { verifyIntasendCheckout } = await import("./intasend.server");
    const { loadOrderTickets } = await import("./order-view.server");
    try {
      const result = await verifyIntasendCheckout({
        reference: data.reference,
        trackingId: data.trackingId,
        checkoutId: data.checkoutId,
        signature: data.signature,
      });
      if (!result.orderId) return { found: false as const };
      const view = await loadOrderTickets(result.orderId);
      return { found: true as const, ...view, tickets: result.paid ? view.tickets : [] };
    } catch (e) {
      // Never surface a server error to a buyer who may already have paid: fall back to the order's
      // stored state. A paid order still shows its tickets; anything else shows "waiting" and the
      // page retries. This never marks an order paid by itself.
      console.error("verifyCheckout failed", { reference: data.reference, error: e });
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: order } = await supabaseAdmin
          .from("orders")
          .select("id, status")
          .eq("paystack_reference", data.reference)
          .maybeSingle();
        if (!order) return { found: false as const };
        const view = await loadOrderTickets(order.id);
        return { found: true as const, ...view, tickets: view.status === "paid" ? view.tickets : [] };
      } catch (inner) {
        console.error("verifyCheckout fallback failed", { reference: data.reference, error: inner });
        throw inner;
      }
    }
  });
