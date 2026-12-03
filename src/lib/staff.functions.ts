import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  if (error || data !== true) throw new Error("Forbidden: super admins only");
}

export const listUshers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { data: roles } = await context.supabase.from("user_roles").select("user_id").eq("role", "usher");
    const ids = (roles ?? []).map((r) => r.user_id);
    if (ids.length === 0) return [];
    const { data } = await context.supabase.from("staff_profiles").select("user_id, full_name, email, created_at").in("user_id", ids).order("full_name");
    return data ?? [];
  });

export const createUsher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ fullName: z.string().trim().min(2).max(120), email: z.string().trim().email().max(200), password: z.string().min(8).max(72) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({ email, password: data.password, email_confirm: true, user_metadata: { full_name: data.fullName } });
    if (error || !created.user) return { ok: false as const, error: error?.message ?? "Could not create account" };
    const uid = created.user.id;
    const { error: rErr } = await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: "usher" });
    const { error: pErr } = await supabaseAdmin.from("staff_profiles").insert({ user_id: uid, full_name: data.fullName, email });
    if (rErr || pErr) {
      await supabaseAdmin.auth.admin.deleteUser(uid);
      return { ok: false as const, error: "Could not set up usher" };
    }
    return { ok: true as const, userId: uid };
  });

export const removeUsher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) return { ok: false as const, error: "You cannot remove yourself" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: data.userId, _role: "super_admin" });
    if (isAdmin) return { ok: false as const, error: "That account is a super admin" };
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const resendTicketEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { deliverTicketEmail } = await import("./ticket-email.server");
    return deliverTicketEmail(data.orderId, { force: true });
  });
