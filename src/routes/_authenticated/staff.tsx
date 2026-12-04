import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LayoutDashboard, LogOut, QrCode, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getStaffSession } from "@/lib/staff.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({
    meta: [
      { title: "Staff Portal — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "Authorized staff access to Kiambu Philharmonic Orchestra box office and check-in." },
      { property: "og:title", content: "Staff Portal — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "Authorized staff access to Kiambu Philharmonic Orchestra box office and check-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Staff,
});

function Staff() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchSession = useServerFn(getStaffSession);

  const me = useQuery({
    queryKey: ["staff-session"],
    queryFn: () => fetchSession(),
    retry: false,
  });

  useEffect(() => {
    if (!me.data) return;
    if (me.data.isSuperAdmin) {
      navigate({ to: "/admin", replace: true });
    } else if (me.data.isUsher) {
      navigate({ to: "/verify", replace: true });
    }
  }, [me.data, navigate]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-16 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Kiambu Philharmonic</p>
        <h1 className="mt-2 font-display text-4xl">Staff Area</h1>

        {me.isLoading && (
          <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <RefreshCw className="h-4 w-4 animate-spin text-gold" /> Checking your role…
          </div>
        )}

        {me.data && (
          <div className="mt-6 space-y-5">
            <p className="text-sm text-muted-foreground">
              {me.data.fullName ?? me.data.email ?? "Signed in"}
              {!me.data.isSuperAdmin && !me.data.isUsher && " · No staff role assigned"}
            </p>

            <div className="flex flex-col gap-3">
              {me.data.isSuperAdmin && (
                <Button asChild className="rounded-full bg-gold text-background hover:bg-gold/90">
                  <Link to="/admin">
                    <LayoutDashboard className="h-4 w-4" /> Open Super Admin Console
                  </Link>
                </Button>
              )}
              {(me.data.isSuperAdmin || me.data.isUsher) && (
                <Button asChild variant="outline" className="rounded-full">
                  <Link to="/verify">
                    <QrCode className="h-4 w-4" /> Open Gate QR Scanner
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={signOut}
                className="justify-start text-muted-foreground"
              >
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
