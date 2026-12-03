import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { verifyCheckout } from "@/lib/checkout.functions";

export const Route = createFileRoute("/checkout/complete")({
  validateSearch: (s: Record<string, unknown>) => ({ reference: typeof s["reference"] === "string" ? s["reference"] : "" }),
  component: Complete,
});

function Complete() {
  const { reference } = Route.useSearch();
  const verify = useServerFn(verifyCheckout);
  const q = useQuery({ queryKey: ["checkout", reference], queryFn: () => verify({ data: { reference } }), enabled: !!reference, retry: false });
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-4xl">Your tickets</h1>
        {q.isLoading && <p className="mt-6 text-muted-foreground">Confirming your payment…</p>}
        {(q.isError || (q.data && !q.data.found) || !reference) && <p className="mt-6 text-muted-foreground">We couldn't find that order.</p>}
        {q.data?.found && q.data.status !== "paid" && <p className="mt-6 text-muted-foreground">Payment not confirmed yet. Refresh in a moment.</p>}
        {q.data?.found && q.data.status === "paid" && (
          <ul className="mt-6 space-y-3">
            {q.data.tickets.map((t) => (
              <li key={t.ticketCode} className="rounded-lg border border-border bg-card p-4">
                <p className="font-semibold text-gold">{t.ticketCode}</p>
                <p className="text-sm text-muted-foreground">{t.tier}</p>
              </li>
            ))}
          </ul>
        )}
        <Link to="/" className="mt-10 inline-block text-sm text-muted-foreground hover:text-gold">← Home</Link>
      </div>
    </main>
  );
}
