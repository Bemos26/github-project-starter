import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { verifyCheckout } from "@/lib/checkout.functions";
import { formatKes } from "@/lib/concert";
import { TicketPassCard } from "@/components/TicketPassCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/checkout/complete")({
  validateSearch: (s: Record<string, unknown>) => {
    const rawRef = typeof s["reference"] === "string" ? s["reference"] : "";
    const matchedRef = /^(KPO-[0-9a-f-]{36})/.exec(rawRef)?.[1] ?? rawRef;
    return {
      reference: matchedRef,
      tracking_id: typeof s["tracking_id"] === "string" ? s["tracking_id"] : undefined,
      checkout_id: typeof s["checkout_id"] === "string" ? s["checkout_id"] : undefined,
      signature: typeof s["signature"] === "string" ? s["signature"] : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Your Tickets — Kiambu Philharmonic Orchestra" },
      {
        name: "description",
        content: "Confirm your payment and view your Kiambu Philharmonic Orchestra tickets.",
      },
      { property: "og:title", content: "Your Tickets — Kiambu Philharmonic Orchestra" },
      {
        property: "og:description",
        content: "Confirm your payment and view your Kiambu Philharmonic Orchestra tickets.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Complete,
});

function Complete() {
  const { reference, tracking_id, checkout_id, signature } = Route.useSearch();
  const verify = useServerFn(verifyCheckout);
  const q = useQuery({
    queryKey: ["checkout", reference, tracking_id, checkout_id],
    queryFn: () =>
      verify({
        data: {
          reference,
          trackingId: tracking_id,
          checkoutId: checkout_id,
          signature,
        },
      }),
    enabled: !!reference,
    retry: false,
    refetchInterval: (query) => {
      const d = query.state.data;
      if (d?.found && d.status === "pending") return 3500;
      if (d?.found && d.status === "failed" && query.state.dataUpdateCount < 60) return 10_000;
      return false;
    },
  });

  const paidOrder = q.data?.found && q.data.status === "paid" ? q.data : null;

  return (
    <main className="min-h-screen bg-background px-6 py-12 text-foreground">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between print:hidden">
          <Link to="/" className="text-sm text-muted-foreground transition-colors hover:text-gold">
            ← Back to concert
          </Link>
          <span className="font-display text-lg tracking-wide">
            Kiambu <span className="text-gold">Philharmonic</span>
          </span>
        </div>

        <h1 className="mt-8 font-display text-4xl md:text-5xl">Your Tickets</h1>

        {!reference && (
          <div className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            Missing payment reference. If you completed payment, check your email or contact
            support.
          </div>
        )}

        {reference && q.isLoading && (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            <RefreshCw className="h-5 w-5 animate-spin text-gold" />
            <span>Confirming your payment…</span>
          </div>
        )}

        {reference && q.isError && (
          <div className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            We couldn&apos;t verify this payment right now. Your payment may still have gone
            through. Please check again, or contact support with reference{" "}
            <span className="font-mono text-foreground">{reference}</span>.
            <div className="mt-4">
              <Button type="button" variant="outline" onClick={() => q.refetch()}>
                <RefreshCw className="h-4 w-4" /> Check again
              </Button>
            </div>
          </div>
        )}

        {reference && q.data && !q.data.found && (
          <div className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            We couldn&apos;t find an order for reference{" "}
            <span className="font-mono text-foreground">{reference}</span>. Your payment may still
            have gone through. Please contact support and include this reference.
          </div>
        )}

        {q.data?.found && q.data.status !== "paid" && (
          <div className="mt-6 space-y-4 rounded-xl border border-border bg-card p-6">
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-gold" />
              <div>
                <p className="font-medium">
                  {q.data.status === "failed"
                    ? "Payment is not confirmed yet"
                    : "Waiting for payment confirmation"}
                </p>
                <p className="text-sm text-muted-foreground">
                  If M-Pesa deducted the money, do not pay again. We are checking the payment
                  status; if it remains unconfirmed, contact support with the reference below.
                </p>
              </div>
            </div>
            <Button type="button" variant="outline" onClick={() => q.refetch()}>
              <RefreshCw className="h-4 w-4" /> Check status now
            </Button>
          </div>
        )}

        {paidOrder && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 print:hidden">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-medium text-foreground">
                    Payment confirmed for {paidOrder.buyerName}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Total paid: {formatKes(paidOrder.totalKes)}
                    {paidOrder.paymentMethod
                      ? ` · via ${paidOrder.paymentMethod.toUpperCase()}`
                      : ""}{" "}
                    · Reference <span className="font-mono">{reference}</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {paidOrder.tickets.map((t) => (
                <TicketPassCard
                  key={t.ticketCode}
                  ticketCode={t.ticketCode}
                  qrToken={t.qrToken}
                  tierName={t.tier}
                  buyerName={paidOrder.buyerName}
                  event={paidOrder.event}
                  showDirectLink
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
