import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Sends a sign-in invite link (no password) and gives the account a staff role + profile. */
export async function inviteStaff(opts: { email: string; fullName: string; role: "usher" | "super_admin"; redirectTo: string }) {
  const email = opts.email.trim().toLowerCase();
  let userId: string | null = null;
  const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    redirectTo: opts.redirectTo,
    data: { full_name: opts.fullName },
  });
  if (data?.user) userId = data.user.id;
  if (error) {
    // Already has an account: find it and just grant the role.
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    userId = list?.users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (!userId) return { ok: false as const, error: "Could not send the invite" };
  }
  await supabaseAdmin.from("user_roles").upsert({ user_id: userId!, role: opts.role }, { onConflict: "user_id,role", ignoreDuplicates: true });
  await supabaseAdmin.from("staff_profiles").upsert({ user_id: userId!, full_name: opts.fullName, email });
  return { ok: true as const, userId: userId!, invited: !error };
}
