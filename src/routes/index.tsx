import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Calendar, Clock, MapPin, Ticket } from "lucide-react";
import { concert, tiers as fallbackTiers, formatKes, formatEventDate } from "../lib/concert";
import { getPublicCatalog } from "../lib/events.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kiambu Philharmonic Orchestra — Concert Tickets" },
      {
        name: "description",
        content: `${concert.title}: ${concert.date}. Get your tickets online.`,
      },
      { property: "og:title", content: "Kiambu Philharmonic Orchestra — Concert Tickets" },
      {
        property: "og:description",
        content: `${concert.title}: ${concert.date}. Get your tickets online.`,
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const fetchCatalog = useServerFn(getPublicCatalog);
  const { data } = useQuery({
    queryKey: ["public-catalog"],
    queryFn: () => fetchCatalog(),
    staleTime: 30_000,
  });

  const activeEvent = data?.event ?? null;
  const displayTitle = activeEvent?.title ?? concert.title;
  const displaySubtitle = activeEvent?.subtitle ?? concert.subtitle;
  const displayDate = activeEvent ? formatEventDate(activeEvent.event_date) : concert.date;
  const displayTime = activeEvent?.time_label ?? concert.time;
  const displayVenue = activeEvent?.venue ?? concert.venue;

  const displayTiers =
    data?.tiers && data.tiers.length > 0
      ? data.tiers.map((t) => ({
          id: t.id,
          name: t.name,
          price: t.price_kes,
          perks: t.perks,
          remaining: t.remaining,
        }))
      : fallbackTiers.map((t) => ({
          id: t.id,
          name: t.name,
          price: t.price,
          perks: t.perks,
          remaining: null as number | null,
        }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="font-display text-xl tracking-wide">
          Kiambu <span className="text-gold">Philharmonic</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            to="/auth"
            className="text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:text-gold"
          >
            Staff
          </Link>
          <Link
            to="/tickets"
            className="inline-flex items-center gap-2 rounded-full border border-gold px-5 py-2 text-sm text-gold transition-colors hover:bg-gold hover:text-background"
          >
            <Ticket className="h-4 w-4" />
            Tickets
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-(image:--gradient-stage)" />
        <div className="relative mx-auto max-w-6xl px-6 pb-28 pt-20 md:pt-32">
          <p className="text-sm uppercase tracking-[0.3em] text-gold">
            Kiambu Philharmonic Orchestra presents
          </p>
          <h1 className="mt-6 max-w-4xl font-display text-6xl leading-[0.95] md:text-8xl">
            {displayTitle}
          </h1>
          {displaySubtitle && (
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">{displaySubtitle}</p>
          )}
          <dl className="mt-10 grid max-w-2xl gap-6 border-t border-border pt-8 sm:grid-cols-3">
            <div>
              <dt className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 text-gold" /> Date
              </dt>
              <dd className="mt-1">{displayDate}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-gold" /> Time
              </dt>
              <dd className="mt-1">{displayTime}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-xs uppercase tracking-widest text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 text-gold" /> Venue
              </dt>
              <dd className="mt-1">{displayVenue}</dd>
            </div>
          </dl>
          <Link
            to="/tickets"
            className="mt-12 inline-flex rounded-full bg-gold px-8 py-4 font-medium text-background shadow-(--shadow-gold) transition-transform hover:-translate-y-0.5"
          >
            Get your tickets
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-4xl md:text-5xl">Choose your seat</h2>
          <p className="text-sm text-muted-foreground">
            Pay with M-Pesa, Airtel Money, PesaLink Bank Transfer, or Card
          </p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {displayTiers.map((t) => {
            const soldOut = t.remaining !== null && t.remaining <= 0;
            const isHighlighted = t.name.toLowerCase().includes("vip");
            return (
              <div
                key={t.id}
                className={`flex flex-col rounded-xl border p-8 ${isHighlighted ? "border-gold bg-card" : "border-border bg-card/50"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-3xl">{t.name}</p>
                  {t.remaining !== null && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs ${soldOut ? "bg-destructive/20 text-destructive" : "bg-gold/15 text-gold"}`}
                    >
                      {soldOut ? "Sold out" : `${t.remaining} left`}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-2xl font-semibold text-gold">{formatKes(t.price)}</p>
                <ul className="mt-6 flex-1 space-y-2 text-sm text-muted-foreground">
                  {t.perks.map((p) => (
                    <li key={p}>— {p}</li>
                  ))}
                </ul>
                {soldOut ? (
                  <span className="mt-8 rounded-full border border-border py-3 text-center text-sm text-muted-foreground opacity-60">
                    Sold out
                  </span>
                ) : (
                  <Link
                    to="/tickets"
                    search={{ tier: t.id }}
                    className="mt-8 rounded-full border border-border py-3 text-center text-sm transition-colors hover:border-gold hover:text-gold"
                  >
                    Select {t.name}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-y border-border bg-card/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-24 md:grid-cols-2">
          <h2 className="font-display text-4xl md:text-5xl">Music for Kiambu, made in Kiambu</h2>
          <p className="text-lg leading-relaxed text-muted-foreground">
            The Kiambu Philharmonic Orchestra brings together musicians from across the county to
            share great orchestral music with our community. Reserve your seat online and receive
            your unique QR concert pass immediately after checkout.
          </p>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-muted-foreground">
        <span>© {new Date().getFullYear()} Kiambu Philharmonic Orchestra</span>
        <Link to="/auth" className="hover:text-gold">
          Staff portal
        </Link>
      </footer>
    </div>
  );
}
