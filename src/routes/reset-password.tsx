import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isValidStaffPassword, MIN_STAFF_PASSWORD_LENGTH } from "@/lib/staff-access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set Staff Password — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "Set a new Kiambu Philharmonic Orchestra staff password." },
      { property: "og:title", content: "Set Staff Password — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "Set a new Kiambu Philharmonic Orchestra staff password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "saving" | "saved">(
    "checking",
  );
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const parameters = new URLSearchParams(window.location.hash.slice(1));
    if (parameters.get("type") !== "recovery") {
      setState("invalid");
      return;
    }

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setState("ready");
    });
    supabase.auth.getSession().then(({ data: sessionData }) => {
      if (sessionData.session) setState("ready");
    });

    return () => data.subscription.unsubscribe();
  }, []);

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!isValidStaffPassword(password)) {
      setError(
        `Use at least ${MIN_STAFF_PASSWORD_LENGTH} characters, including letters and numbers.`,
      );
      return;
    }
    if (password !== confirmation) {
      setError("The two passwords do not match.");
      return;
    }

    setState("saving");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setState("ready");
      setError("This link may have expired. Request a fresh password setup link.");
      return;
    }
    setState("saved");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-lg">
        <KeyRound className="h-6 w-6 text-gold" />
        <h1 className="mt-3 font-display text-4xl">Set Staff Password</h1>

        {state === "checking" && (
          <p className="mt-4 text-sm text-muted-foreground">Checking your secure link…</p>
        )}

        {state === "invalid" && (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-muted-foreground">
              This password link is missing, invalid, or has expired. Request a fresh one from the
              staff sign-in page.
            </p>
            <Button asChild className="w-full rounded-full bg-gold text-background hover:bg-gold/90">
              <Link to="/auth">Back to staff sign in</Link>
            </Button>
          </div>
        )}

        {(state === "ready" || state === "saving") && (
          <form onSubmit={savePassword} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={MIN_STAFF_PASSWORD_LENGTH}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                At least {MIN_STAFF_PASSWORD_LENGTH} characters, with letters and numbers.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm Password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </div>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={state === "saving"}
              className="w-full rounded-full bg-gold text-background hover:bg-gold/90"
            >
              {state === "saving" ? "Saving password…" : "Save password"}
            </Button>
          </form>
        )}

        {state === "saved" && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-2 text-gold">
              <CheckCircle2 className="h-5 w-5" /> Password saved
            </div>
            <p className="text-sm text-muted-foreground">
              You can now use your email and new password to sign in.
            </p>
            <Button
              type="button"
              onClick={() => navigate({ to: "/staff", replace: true })}
              className="w-full rounded-full bg-gold text-background hover:bg-gold/90"
            >
              Continue to staff portal
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
