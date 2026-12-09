import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  canGenerateSuperAdminPassword,
  generateTemporaryStaffPassword,
} from "@/lib/staff-access";

async function assertSuperAdmin(supabase: any, userId: string) {
  const { data, error } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (error || data !== true) throw new Error("Forbidden: super admins only");
}

export const getStaffSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: isSuperAdmin }, { data: isUsher }, { data: profile }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "usher" }),
      context.supabase
        .from("staff_profiles")
        .select("full_name, email")
        .eq("user_id", context.userId)
        .maybeSingle(),
    ]);
    return {
      userId: context.userId,
      isSuperAdmin: isSuperAdmin === true,
      isUsher: isUsher === true,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
    };
  });

export const listUshers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "usher");
    const ids = (roles ?? []).map((r) => r.user_id);
    if (ids.length === 0) return [];
    const { data } = await context.supabase
      .from("staff_profiles")
      .select("user_id, full_name, email, created_at")
      .in("user_id", ids)
      .order("full_name");
    return data ?? [];
  });

export const listSuperAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { data: roles, error: rolesError } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("role", "super_admin");
    if (rolesError) throw new Error("Could not load super admins");
    const ids = (roles ?? []).map((role) => role.user_id);
    if (ids.length === 0) return [];
    const { data, error } = await context.supabase
      .from("staff_profiles")
      .select("user_id, full_name, email, created_at")
      .in("user_id", ids)
      .order("full_name");
    if (error) throw new Error("Could not load super admin profiles");
    return data ?? [];
  });

export const generateSuperAdminPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.guid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { data: targetIsSuperAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: data.userId,
      _role: "super_admin",
    });
    if (roleError) throw new Error("Could not verify the admin role");
    if (!canGenerateSuperAdminPassword(true, targetIsSuperAdmin === true)) {
      return { ok: false as const, error: "Temporary passwords are for super admins only" };
    }

    const temporaryPassword = generateTemporaryStaffPassword();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      password: temporaryPassword,
    });
    if (error) return { ok: false as const, error: "Could not generate the temporary password" };
    return { ok: true as const, temporaryPassword };
  });

export const createUsher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        fullName: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(200),
        origin: z.string().url().max(200),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { inviteStaff } = await import("./staff.server");
    return inviteStaff({
      email: data.email,
      fullName: data.fullName,
      role: "usher",
      redirectTo: `${new URL(data.origin).origin}/auth`,
    });
  });

export const removeUsher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.guid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    if (data.userId === context.userId)
      return { ok: false as const, error: "You cannot remove yourself" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: data.userId,
      _role: "super_admin",
    });
    if (isAdmin) return { ok: false as const, error: "That account is a super admin" };
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });

export const resendTicketEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.guid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context.supabase, context.userId);
    const { deliverTicketEmail } = await import("./ticket-email.server");
    return deliverTicketEmail(data.orderId, { force: true });
  });
