import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Calendar, Clock, Lock, MapPin, Minus, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { formatEventDate, formatKes } from "../lib/concert";
import { getPublicCatalog } from "../lib/events.functions";
import { initializeCheckout, startHostedCheckout } from "../lib/checkout.functions";
import { openIntasendPopup } from "@/lib/intasend-inline";
import { PaymentWindowHint } from "@/components/PaymentWindowHint";
import { MAX_TICKETS_PER_ORDER } from "../lib/ticketing";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/tickets")({
  validateSearch: (search: Record<string, unknown>): { tier?: string } =>
    typeof search["tier"] === "string" ? { tier: search["tier"] } : {},
  head: () => ({
    meta: [
      { title: "Tickets — Kiambu Philharmonic Orchestra" },
      {
        name: "description",
        content: "Select your seats and complete checkout for Kiambu Philharmonic Orchestra.",
      },
      { property: "og:title", content: "Tickets — Kiambu Philharmonic Orchestra" },
      {
        property: "og:description",
        content: "Select your seats and complete checkout for Kiambu Philharmonic Orchestra.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Tickets,
});

type CheckoutStart = Awaited<ReturnType<typeof initializeCheckout>>;
type InlineCheckout = Extract<CheckoutStart, { ok: true; mode: "inline" }>;

function Tickets() {
  const { tier: preselectedTier } = Route.useSearch();
  const fetchCatalog = useServerFn(getPublicCatalog);
  const startCheckout = useServerFn(initializeCheckout);
  const startHosted = useServerFn(startHostedCheckout);
  // Reuse the same pending order if the buyer closes the pop-up and presses Pay again unchanged.
  const pendingRef = useRef<{ key: string; res: InlineCheckout } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["public-catalog"],
    queryFn: () => fetchCatalog(),
    staleTime: 15_000,
  });

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");

  useEffect(() => {
    if (!preselectedTier || !data?.tiers) return;
    const matched = data.tiers.find(
      (t) => t.id === preselectedTier && (t.remaining === null || t.remaining > 0),
    );
    if (!matched) return;
    setQuantities((prev) => (Object.keys(prev).length === 0 ? { [matched.id]: 1 } : prev));
  }, [preselectedTier, data?.tiers]);

  const tiers = useMemo(() => data?.tiers ?? [], [data?.tiers]);
  const activeEvent = data?.event ?? null;

  const { totalCount, totalKes, selectedLines } = useMemo(() => {
    let count = 0;
    let sum = 0;
    const lines: { tierId: string; name: string; priceKes: number; quantity: number }[] = [];
    for (const t of tiers) {
      const q = quantities[t.id] ?? 0;
      if (q > 0) {
        count += q;
        sum += q * t.price_kes;
        lines.push({ tierId: t.id, name: t.name, priceKes: t.price_kes, quantity: q });
      }
    }
    return { totalCount: count, totalKes: sum, selectedLines: lines };
  }, [tiers, quantities]);

  function adjustQty(tierId: string, delta: number, remaining: number | null) {
    setQuantities((prev) => {
      const current = prev[tierId] ?? 0;
      const next = current + delta;
      if (next < 0) return prev;
      if (delta > 0 && totalCount + delta > MAX_TICKETS_PER_ORDER) {
        toast.error(`Maximum ${MAX_TICKETS_PER_ORDER} tickets per order.`);
        return prev;
      }
      if (remaining !== null && next > remaining) {
        toast.error(`Only ${remaining} ticket(s) remaining in this tier.`);
        return prev;
      }
      return { ...prev, [tierId]: next };
    });
  }

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      if (!activeEvent) throw new Error("No active concert found.");
      if (selectedLines.length === 0) throw new Error("Please select at least one ticket.");
      const selections = selectedLines.map((l) => ({ tierId: l.tierId, quantity: l.quantity }));
      const key = JSON.stringify([activeEvent.id, buyerName.trim(), buyerEmail.trim(), buyerPhone.trim(), selections]);
      if (pendingRef.current?.key === key) return pendingRef.current.res;
      const res = await startCheckout({
        data: {
          eventId: activeEvent.id,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerPhone: buyerPhone.trim() || undefined,
          selections,
          origin: window.location.origin,
          mode: "inline",
        },
      });
      if (!res.ok) throw new Error(res.error);
      if (res.mode === "inline") pendingRef.current = { key, res };
      return res;
    },
    onSuccess: async (res) => {
      if (res.mode === "hosted") {
        window.location.href = res.authorizationUrl;
        return;
      }
      try {
        await openIntasendPopup({
          publishableKey: res.publishableKey,
          live: res.live,
          reference: res.reference,
          totalKes: res.totalKes,
          redirectUrl: res.redirectUrl,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerPhone: buyerPhone.trim() || undefined,
          onFailed: () => toast.error("The payment didn't go through. You can try again."),
        });
      } catch {
        // The pop-up could not load: continue on IntaSend's full-page checkout instead.
        const hosted = await startHosted({ data: { reference: res.reference, origin: window.location.origin } });
        if (hosted.ok) window.location.href = hosted.authorizationUrl;
        else toast.error(hosted.error);
      }
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Could not start checkout. Please try again.",
      );
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedLines.length === 0) {
      toast.error("Choose at least one ticket before proceeding.");
      return;
    }
    checkoutMutation.mutate();
  }

  return (
    <main className="min-h-screen bg-background px-6 py-12 text-foreground">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-sm text-muted-foreground transition-colors hover:text-gold">
            ← Back to concert
          </Link>
          <span className="font-display text-lg tracking-wide">
            Kiambu <span className="text-gold">Philharmonic</span>
          </span>
        </div>

        <header className="mt-8 border-b border-border pb-8">
          <p className="text-xs uppercase tracking-[0.25em] text-gold">Online Box Office</p>
          <h1 className="mt-2 font-display text-5xl">{activeEvent?.title ?? "Concert Tickets"}</h1>
          {activeEvent?.subtitle && (
            <p className="mt-2 text-muted-foreground">{activeEvent.subtitle}</p>
          )}
          {activeEvent && (
            <div className="mt-4 flex flex-wrap gap-5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-gold" /> {formatEventDate(activeEvent.event_date)}
              </span>
              {activeEvent.time_label && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-gold" /> {activeEvent.time_label}
                </span>
              )}
              {activeEvent.venue && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-gold" /> {activeEvent.venue}
                </span>
              )}
            </div>
          )}
        </header>

        {isLoading ? (
          <div className="py-16 text-center text-muted-foreground">Loading available tickets…</div>
        ) : isError || !activeEvent ? (
          <div className="mt-10 rounded-xl border border-border bg-card p-8 text-center">
            <p className="font-display text-2xl">No tickets currently on sale</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Please check back shortly or contact the orchestra team.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-10 grid gap-10 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-3">
              <h2 className="font-display text-3xl">1. Select tickets</h2>
              {tiers.length === 0 && (
                <p className="rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
                  No ticket tiers are active for this event yet.
                </p>
              )}
              <ul className="space-y-4">
                {tiers.map((t) => {
                  const qty = quantities[t.id] ?? 0;
                  const soldOut = t.remaining !== null && t.remaining <= 0;
                  return (
                    <li
                      key={t.id}
                      className={`flex flex-col justify-between gap-4 rounded-xl border p-6 transition-colors sm:flex-row sm:items-center ${
                        qty > 0 ? "border-gold bg-card" : "border-border bg-card/60"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-2xl">{t.name}</p>
                          {t.remaining !== null && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs ${
                                soldOut
                                  ? "bg-destructive/20 text-destructive"
                                  : "bg-gold/15 text-gold"
                              }`}
                            >
                              {soldOut ? "Sold out" : `${t.remaining} left`}
                            </span>
                          )}
                        </div>
                        <p className="text-lg font-semibold text-gold">{formatKes(t.price_kes)}</p>
                        {t.perks.length > 0 && (
                          <p className="text-sm text-muted-foreground">{t.perks.join(" · ")}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <button
                          type="button"
                          aria-label={`Remove ${t.name} ticket`}
                          disabled={qty <= 0}
                          onClick={() => adjustQty(t.id, -1, t.remaining)}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border text-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
                        <button
                          type="button"
                          aria-label={`Add ${t.name} ticket`}
                          disabled={soldOut || (t.remaining !== null && qty >= t.remaining)}
                          onClick={() => adjustQty(t.id, 1, t.remaining)}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border text-foreground transition-colors hover:border-gold hover:text-gold disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="lg:col-span-2">
              <div className="sticky top-6 rounded-xl border border-border bg-card p-6">
                <h2 className="font-display text-3xl">2. Your details</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Your QR ticket pass will be displayed immediately after payment and sent to your
                  email.
                </p>

                <div className="mt-6 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="buyerName">Full Name</Label>
                    <Input
                      id="buyerName"
                      required
                      minLength={2}
                      placeholder="e.g. Wanjiku Kamau"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="buyerEmail">Email Address</Label>
                    <Input
                      id="buyerEmail"
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="buyerPhone">Phone Number (M-Pesa / Airtel)</Label>
                    <Input
                      id="buyerPhone"
                      type="tel"
                      placeholder="e.g. 0712 345 678"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mt-6 border-t border-border pt-4">
                  {selectedLines.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No tickets selected yet.</p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {selectedLines.map((l) => (
                        <li key={l.tierId} className="flex justify-between">
                          <span className="text-muted-foreground">
                            {l.quantity} × {l.name}
                          </span>
                          <span className="tabular-nums">{formatKes(l.quantity * l.priceKes)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
                    <span className="text-sm uppercase tracking-wider text-muted-foreground">
                      Total
                    </span>
                    <span className="text-2xl font-semibold text-gold tabular-nums">
                      {formatKes(totalKes)}
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={selectedLines.length === 0 || checkoutMutation.isPending}
                  className="mt-6 h-12 w-full rounded-full bg-gold font-medium text-background hover:bg-gold/90"
                >
                  <Lock className="h-4 w-4" />
                  {checkoutMutation.isPending
                    ? "Connecting to IntaSend…"
                    : `Pay ${formatKes(totalKes)}`}
                </Button>

                <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-gold" />
                  M-Pesa, Airtel Money, PesaLink Bank &amp; Card via IntaSend
                </p>
              </div>
            </div>
          </form>
        )}
      </div>
      <PaymentWindowHint />
    </main>
  );
}
