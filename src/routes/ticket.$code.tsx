import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { getPublicTicketByCode } from "@/lib/events.functions";
import { TicketPassCard } from "@/components/TicketPassCard";

export const Route = createFileRoute("/ticket/$code")({
  head: () => ({
    meta: [
      { title: "Concert Pass — Kiambu Philharmonic Orchestra" },
      { name: "description", content: "View your digital concert pass for Kiambu Philharmonic Orchestra." },
      { property: "og:title", content: "Concert Pass — Kiambu Philharmonic Orchestra" },
      { property: "og:description", content: "View your digital concert pass for Kiambu Philharmonic Orchestra." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TicketByCodePage,
});

function TicketByCodePage() {
  const { code } = Route.useParams();
  const fetchTicket = useServerFn(getPublicTicketByCode);

  const q = useQuery({
    queryKey: ["public-ticket", code],
    queryFn: () => fetchTicket({ data: { ticketCode: code } }),
    retry: false,
    refetchInterval: (query) => {
      const ticket = query.state.data;
      return ticket?.found && ticket.orderStatus === "pending" ? 3500 : false;
    },
  });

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

        <h1 className="mt-8 font-display text-4xl">Digital Concert Pass</h1>

        {q.isLoading && (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            <RefreshCw className="h-5 w-5 animate-spin text-gold" />
            <span>Loading ticket pass…</span>
          </div>
        )}

        {(q.isError || (q.data && !q.data.found)) && (
          <div className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
            No ticket found with code{" "}
            <span className="font-mono text-foreground">{code.toUpperCase()}</span>.
          </div>
        )}

        {q.data?.found && (
          <div className="mt-6 space-y-4">
            {q.data.orderStatus !== "paid" && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
                This ticket&apos;s order status is currently <strong>{q.data.orderStatus}</strong>.
                Entry is granted only after payment is confirmed.
              </div>
            )}
            <TicketPassCard
              ticketCode={q.data.ticketCode}
              qrToken={q.data.qrToken}
              tierName={q.data.tierName}
              priceKes={q.data.priceKes}
              buyerName={q.data.buyerName}
              checkedInAt={q.data.checkedInAt}
              event={q.data.event}
            />
          </div>
        )}
      </div>
    </main>
  );
}
