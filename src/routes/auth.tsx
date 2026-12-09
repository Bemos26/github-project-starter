import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, MailCheck, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Staff Sign In — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "Secure sign-in for Kiambu Philharmonic Orchestra staff." },
      { property: "og:title", content: "Staff Sign In — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "Secure sign-in for Kiambu Philharmonic Orchestra staff." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

type RequestState = "idle" | "sending" | "sent" | "error";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"admin" | "usher">("admin");
  const [signedIn, setSignedIn] = useState<string | null>(null);

  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminState, setAdminState] = useState<"idle" | "sending" | "error">("idle");
  const [resetState, setResetState] = useState<RequestState>("idle");

  const [usherEmail, setUsherEmail] = useState("");
  const [usherState, setUsherState] = useState<RequestState>("idle");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setSignedIn(data.user.email);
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

  async function signInAdmin(event: React.FormEvent) {
    event.preventDefault();
    setAdminState("sending");
    const { error } = await supabase.auth.signInWithPassword({
      email: adminEmail.trim(),
      password: adminPassword,
    });
    if (error) setAdminState("error");
  }

  async function sendAdminPasswordLink(event: React.FormEvent) {
    event.preventDefault();
    if (!adminEmail.trim()) {
      setResetState("error");
      return;
    }
    setResetState("sending");
    const { error } = await supabase.auth.resetPasswordForEmail(adminEmail.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetState(error ? "error" : "sent");
  }

  async function sendUsherLink(event: React.FormEvent) {
    event.preventDefault();
    setUsherState("sending");
    const { error } = await supabase.auth.signInWithOtp({
      email: usherEmail.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth` },
    });
    setUsherState(error ? "error" : "sent");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12 text-foreground">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-lg">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-gold">
          <Shield className="h-4 w-4" /> Staff Portal
        </div>
        <h1 className="mt-2 font-display text-4xl">Staff Sign In</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          For Kiambu Philharmonic Super Admins and invited Gate Ushers.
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
        ) : (
          <Tabs
            value={mode}
            onValueChange={(value) => setMode(value as "admin" | "usher")}
            className="mt-6"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="admin">Super Admin</TabsTrigger>
              <TabsTrigger value="usher">Usher</TabsTrigger>
            </TabsList>

            <TabsContent value="admin" className="space-y-5 pt-3">
              <p className="text-sm text-muted-foreground">
                Use your staff email and password to open the box office dashboard.
              </p>
              <form onSubmit={signInAdmin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="admin-email">Admin Email</Label>
                  <Input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="admin@example.com"
                    value={adminEmail}
                    onChange={(event) => {
                      setAdminEmail(event.target.value);
                      setResetState("idle");
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="admin-password">Password</Label>
                  <Input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={adminPassword}
                    onChange={(event) => setAdminPassword(event.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={adminState === "sending"}
                  className="w-full rounded-full bg-gold font-medium text-background hover:bg-gold/90"
                >
                  <KeyRound className="h-4 w-4" />
                  {adminState === "sending" ? "Signing in…" : "Sign in as Super Admin"}
                </Button>
                {adminState === "error" && (
                  <p className="text-sm text-destructive" role="alert">
                    The email or password is incorrect. Please try again.
                  </p>
                )}
              </form>

              <div className="border-t border-border pt-4">
                {resetState === "sent" ? (
                  <div className="space-y-2 rounded-xl border border-gold/30 bg-gold/10 p-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-gold">
                      <MailCheck className="h-4 w-4" /> Check your email
                    </div>
                    <p className="text-sm text-muted-foreground">
                      If this is a staff account, a password setup link is on its way.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={sendAdminPasswordLink} className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      First time using a password, or forgot it? Use your admin email above.
                    </p>
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={resetState === "sending"}
                    >
                      {resetState === "sending" ? "Sending…" : "Email me a password setup link"}
                    </Button>
                    {resetState === "error" && (
                      <p className="text-sm text-destructive" role="alert">
                        Enter your admin email above, then try again.
                      </p>
                    )}
                  </form>
                )}
              </div>
            </TabsContent>

            <TabsContent value="usher" className="space-y-5 pt-3">
              <p className="text-sm text-muted-foreground">
                No password needed. We&apos;ll send a secure sign-in link to your invited email.
              </p>
              {usherState === "sent" ? (
                <div className="space-y-4 rounded-xl border border-gold/30 bg-gold/10 p-4">
                  <div className="flex items-center gap-2 font-medium text-gold">
                    <MailCheck className="h-5 w-5" /> Check your email
                  </div>
                  <p className="text-sm text-muted-foreground">
                    If <span className="text-foreground">{usherEmail}</span> is an invited staff
                    account, a sign-in link is on its way. Check Spam if you don&apos;t see it.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setUsherState("idle")}
                  >
                    Use another email
                  </Button>
                </div>
              ) : (
                <form onSubmit={sendUsherLink} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="usher-signin-email">Invited Usher Email</Label>
                    <Input
                      id="usher-signin-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="usher@example.com"
                      value={usherEmail}
                      onChange={(event) => setUsherEmail(event.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={usherState === "sending"}
                    className="w-full rounded-full bg-gold font-medium text-background hover:bg-gold/90"
                  >
                    {usherState === "sending" ? "Sending link…" : "Email me a secure sign-in link"}
                  </Button>
                  {usherState === "error" && (
                    <p className="text-sm text-destructive" role="alert">
                      Couldn&apos;t send the sign-in link. Only invited staff accounts can sign in.
                    </p>
                  )}
                </form>
              )}
            </TabsContent>
          </Tabs>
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
