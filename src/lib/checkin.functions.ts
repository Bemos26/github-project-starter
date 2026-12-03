import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertStaff(supabase: any, userId: string): Promise<"super_admin" | "usher"> {
  const [{ data: isAdmin }, { data: isUsher }] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "usher" }),
  ]);
  if (isAdmin === true) return "super_admin";
  if (isUsher === true) return "usher";
  throw new Error("Forbidden: staff access only");
}

export type ScannedTicketDetails = {
  id: string;
  ticketCode: string;
  checkedInAt: string | null;
  checkedInBy: string | null;
  orderStatus: string;
  buyerName: string;
  tierName: string;
  eventTitle: string;
  eventDate: string | null;
  venue: string | null;
};

function mapTicketRow(row: {
  id: string;
  ticket_code: string;
  checked_in_at: string | null;
  checked_in_by: string | null;
  orders: { status: string; buyer_name: string };
  ticket_tiers: { name: string };
  events: { title: string; event_date: string | null; venue: string | null };
}): ScannedTicketDetails {
  return {
    id: row.id,
    ticketCode: row.ticket_code,
    checkedInAt: row.checked_in_at,
    checkedInBy: row.checked_in_by,
    orderStatus: row.orders.status,
    buyerName: row.orders.buyer_name,
    tierName: row.ticket_tiers.name,
    eventTitle: row.events.title,
    eventDate: row.events.event_date,
    venue: row.events.venue,
  };
}

export const lookupTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ raw: z.string().trim().min(1).max(400) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertStaff(context.supabase, context.userId);
    const { extractScanToken } = await import("./ticketing");

    const parsed = extractScanToken(data.raw);
    if (!parsed) {
      return {
        found: false as const,
        error: "Unrecognized QR code or ticket code (expected KPO-XXXXXX).",
      };
    }

    const baseQuery = context.supabase
      .from("tickets")
      .select(
        "id, ticket_code, checked_in_at, checked_in_by, orders!inner(status, buyer_name), ticket_tiers!inner(name), events!inner(title, event_date, venue)",
      );

    const { data: ticket, error } =
      parsed.kind === "qr"
        ? await baseQuery.eq("qr_token", parsed.value).maybeSingle()
        : await baseQuery.eq("ticket_code", parsed.value).maybeSingle();

    if (error || !ticket) {
      return { found: false as const, error: "No ticket matched that code." };
    }

    return { found: true as const, ticket: mapTicketRow(ticket) };
  });

export const checkInTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ticketId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertStaff(context.supabase, context.userId);

    const { data: current, error: fetchErr } = await context.supabase
      .from("tickets")
      .select(
        "id, ticket_code, checked_in_at, checked_in_by, orders!inner(status, buyer_name), ticket_tiers!inner(name), events!inner(title, event_date, venue)",
      )
      .eq("id", data.ticketId)
      .maybeSingle();

    if (fetchErr || !current) {
      return { status: "not_found" as const, error: "Ticket not found." };
    }
    if (current.orders.status !== "paid") {
      return {
        status: "unpaid" as const,
        ticket: mapTicketRow(current),
        error: `Order status is ${current.orders.status}, not paid.`,
      };
    }
    if (current.checked_in_at) {
      return { status: "already_checked_in" as const, ticket: mapTicketRow(current) };
    }

    const now = new Date().toISOString();
    const { data: updated, error: updateErr } = await context.supabase
      .from("tickets")
      .update({ checked_in_at: now, checked_in_by: context.userId })
      .eq("id", data.ticketId)
      .is("checked_in_at", null)
      .select(
        "id, ticket_code, checked_in_at, checked_in_by, orders!inner(status, buyer_name), ticket_tiers!inner(name), events!inner(title, event_date, venue)",
      )
      .maybeSingle();

    if (updateErr) {
      return { status: "error" as const, error: updateErr.message };
    }
    if (!updated) {
      // Concurrent scan beat us by milliseconds.
      const { data: latest } = await context.supabase
        .from("tickets")
        .select(
          "id, ticket_code, checked_in_at, checked_in_by, orders!inner(status, buyer_name), ticket_tiers!inner(name), events!inner(title, event_date, venue)",
        )
        .eq("id", data.ticketId)
        .maybeSingle();
      return {
        status: "already_checked_in" as const,
        ticket: latest ? mapTicketRow(latest) : mapTicketRow(current),
      };
    }

    return { status: "checked_in" as const, ticket: mapTicketRow(updated) };
  });

export const getGateStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.supabase, context.userId);

    const { data: rows, error } = await context.supabase
      .from("tickets")
      .select(
        "id, ticket_code, checked_in_at, orders!inner(status, buyer_name), ticket_tiers!inner(name)",
      )
      .eq("orders.status", "paid")
      .order("checked_in_at", { ascending: false, nullsFirst: false });

    if (error) throw new Error("Could not load check-in stats");

    const all = rows ?? [];
    const checkedInRows = all.filter((r) => r.checked_in_at !== null);

    return {
      totalPaid: all.length,
      checkedIn: checkedInRows.length,
      recentCheckIns: checkedInRows.slice(0, 12).map((r) => ({
        id: r.id,
        ticketCode: r.ticket_code,
        buyerName: r.orders.buyer_name,
        tierName: r.ticket_tiers.name,
        checkedInAt: r.checked_in_at!,
      })),
    };
  });
