import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/staff")({
  component: Staff,
});

function Staff() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", u.user!.id);
      return { email: u.user!.email, roles: (roles ?? []).map((r) => r.role) };
    },
  });
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const label = me.data?.roles.includes("super_admin") ? "Super admin" : me.data?.roles.includes("usher") ? "Usher" : "No staff role";
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-4xl">Staff area</h1>
        {me.data && <p className="mt-4 text-muted-foreground">{me.data.email} · {label}</p>}
        <button onClick={signOut} className="mt-8 rounded-md border border-border px-4 py-2 text-sm">Sign out</button>
      </div>
    </main>
  );
}
