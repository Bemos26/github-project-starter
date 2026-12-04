import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MailCheck, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Staff Sign In — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "Secure email-link sign-in for Kiambu Philharmonic Orchestra staff." },
      { property: "og:title", content: "Staff Sign In — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "Secure email-link sign-in for Kiambu Philharmonic Orchestra staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) {
        setSignedIn(data.user.email);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userEmail = session?.user.email ?? null;
      setSignedIn(userEmail);
      if (event === "SIGNED_IN" && userEmail) {
        navigate({ to: "/staff", replace: true });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth` },
    });
    setState(error ? "error" : "sent");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-lg">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">
          <Shield className="h-4 w-4" /> Staff Portal
        </div>
        <h1 className="mt-2 font-display text-4xl">Staff Sign In</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          For Kiambu Philharmonic Super Admins and Gate Ushers.
        </p>

        {signedIn ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-muted-foreground">
              Signed in as <span className="font-medium text-foreground">{signedIn}</span>.
            </p>
            <Button
              asChild
              className="w-full rounded-full bg-gold text-background hover:bg-gold/90"
            >
              <Link to="/staff">Continue to staff portal</Link>
            </Button>
          </div>
        ) : state === "sent" ? (
          <div className="mt-6 space-y-4 rounded-xl border border-gold/30 bg-gold/10 p-4">
            <div className="flex items-center gap-2 font-medium text-gold">
              <MailCheck className="h-5 w-5" /> Check your email
            </div>
            <p className="text-sm text-muted-foreground">
              If <span className="text-foreground">{email}</span> is an invited staff account, a
              sign-in link is on its way. Check Spam if you don&apos;t see it.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => setState("idle")}>
              Use another email
            </Button>
          </div>
        ) : (
          <form onSubmit={send} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="staff-email">Staff Email</Label>
              <Input
                id="staff-email"
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              disabled={state === "sending"}
              className="w-full rounded-full bg-gold font-medium text-background hover:bg-gold/90"
            >
              {state === "sending" ? "Sending link…" : "Email me a sign-in link"}
            </Button>
            {state === "error" && (
              <p className="text-sm text-destructive">
                Couldn&apos;t send the sign-in link. Only invited staff accounts can sign in.
              </p>
            )}
          </form>
        )}

        <div className="mt-6 border-t border-border pt-4 text-center">
          <Link to="/" className="text-xs text-muted-foreground hover:text-gold">
            ← Back to public concert page
          </Link>
        </div>
      </div>
    </main>
  );
}
