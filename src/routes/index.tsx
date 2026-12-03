import { createFileRoute, Link } from "@tanstack/react-router";
import { concert, tiers, formatKes } from "../lib/concert";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kiambu Philharmonic Orchestra — Concert Tickets" },
      { name: "description", content: `${concert.title}: ${concert.date}. Get your tickets online.` },
      { property: "og:title", content: "Kiambu Philharmonic Orchestra — Concert Tickets" },
      { property: "og:description", content: `${concert.title}: ${concert.date}. Get your tickets online.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <p className="font-display text-xl tracking-wide">Kiambu <span className="text-gold">Philharmonic</span></p>
        <Link to="/tickets" className="rounded-full border border-gold px-5 py-2 text-sm text-gold transition-colors hover:bg-gold hover:text-background">
          Tickets
        </Link>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-(image:--gradient-stage)" />
        <div className="relative mx-auto max-w-6xl px-6 pb-28 pt-20 md:pt-32">
          <p className="text-sm uppercase tracking-[0.3em] text-gold">Kiambu Philharmonic Orchestra presents</p>
          <h1 className="mt-6 max-w-4xl font-display text-6xl leading-[0.95] md:text-8xl">{concert.title}</h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">{concert.subtitle}</p>
          <dl className="mt-10 grid max-w-2xl gap-6 border-t border-border pt-8 sm:grid-cols-3">
            {[["Date", concert.date], ["Time", concert.time], ["Venue", concert.venue]].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs uppercase tracking-widest text-muted-foreground">{k}</dt>
                <dd className="mt-1">{v}</dd>
              </div>
            ))}
          </dl>
          <Link to="/tickets" className="mt-12 inline-flex rounded-full bg-gold px-8 py-4 font-medium text-background shadow-(--shadow-gold) transition-transform hover:-translate-y-0.5">
            Get your tickets
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <h2 className="font-display text-4xl md:text-5xl">Choose your seat</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {tiers.map((t) => (
            <div key={t.id} className={`flex flex-col rounded-xl border p-8 ${t.id === "vip" ? "border-gold bg-card" : "border-border bg-card/50"}`}>
              <p className="font-display text-3xl">{t.name}</p>
              <p className="mt-2 text-2xl font-semibold text-gold">{formatKes(t.price)}</p>
              <ul className="mt-6 flex-1 space-y-2 text-sm text-muted-foreground">
                {t.perks.map((p) => <li key={p}>— {p}</li>)}
              </ul>
              <Link to="/tickets" className="mt-8 rounded-full border border-border py-3 text-center text-sm hover:border-gold hover:text-gold">
                Select {t.name}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-card/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-24 md:grid-cols-2">
          <h2 className="font-display text-4xl md:text-5xl">Music for Kiambu, made in Kiambu</h2>
          <p className="text-lg leading-relaxed text-muted-foreground">
            The Kiambu Philharmonic Orchestra brings together musicians from across the county to share
            great orchestral music with our community. Join us for an evening of beloved carols and
            festive music this Christmas season.
          </p>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-6 py-10 text-sm text-muted-foreground">
        © 2026 Kiambu Philharmonic Orchestra
      </footer>
    </div>
  );
}
