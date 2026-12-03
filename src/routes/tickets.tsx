import { createFileRoute, Link } from "@tanstack/react-router";
import { concert, tiers, formatKes } from "../lib/concert";

export const Route = createFileRoute("/tickets")({
  head: () => ({
    meta: [
      { title: "Tickets — Kiambu Philharmonic Orchestra" },
      { name: "description", content: `Choose your ticket for ${concert.title}.` },
      { property: "og:title", content: "Tickets — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: `Choose your ticket for ${concert.title}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Tickets,
});

function Tickets() {
  return (
    <main className="min-h-screen bg-background px-6 py-16 text-foreground">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="text-sm text-muted-foreground hover:text-gold">← Back</Link>
        <h1 className="mt-6 font-display text-5xl">Tickets</h1>
        <p className="mt-2 text-muted-foreground">{concert.title} · {concert.date}</p>
        <ul className="mt-10 space-y-4">
          {tiers.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-6">
              <div className="min-w-0">
                <p className="font-display text-2xl">{t.name}</p>
                <p className="text-sm text-muted-foreground">{t.perks.join(" · ")}</p>
              </div>
              <p className="shrink-0 font-semibold text-gold">{formatKes(t.price)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-10 rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          Online checkout is coming soon.
        </p>
      </div>
    </main>
  );
}
