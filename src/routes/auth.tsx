import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Staff sign in — Kiambu Philharmonic Orchestra" }, { name: "robots", content: "noindex" }] }),
  component: AuthPage,
});

function AuthPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(data.user?.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(session?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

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
      <div className="w-full max-w-sm">
        <h1 className="font-display text-4xl">Staff sign in</h1>
        {signedIn ? (
          <div className="mt-6 space-y-4">
            <p className="text-muted-foreground">Signed in as {signedIn}.</p>
            <Link to="/staff" className="inline-block rounded-md bg-primary px-4 py-2 text-primary-foreground">Go to staff area</Link>
          </div>
        ) : state === "sent" ? (
          <p className="mt-6 text-muted-foreground">If {email} is a staff account, a sign-in link is on its way. Open it on this device.</p>
        ) : (
          <form onSubmit={send} className="mt-6 space-y-4">
            <label className="block text-sm">
              Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-md border border-border bg-card px-3 py-2" />
            </label>
            <button disabled={state === "sending"} className="w-full rounded-md bg-primary px-4 py-2 text-primary-foreground">
              {state === "sending" ? "Sending…" : "Email me a sign-in link"}
            </button>
            {state === "error" && <p className="text-sm text-destructive">Couldn't send the link. Try again shortly.</p>}
          </form>
        )}
      </div>
    </main>
  );
}
