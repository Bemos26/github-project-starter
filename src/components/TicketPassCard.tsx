import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Printer,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { formatEventDate, formatKes } from "@/lib/concert";

export type TicketPassProps = {
  ticketCode: string;
  qrToken: string | null;
  tierName: string;
  priceKes?: number | undefined;
  buyerName: string;
  checkedInAt?: string | null | undefined;
  event: {
    title: string;
    subtitle?: string | null | undefined;
    event_date?: string | null | undefined;
    time_label?: string | null | undefined;
    venue?: string | null | undefined;
  } | null;
  showDirectLink?: boolean | undefined;
};

export function TicketPassCard({
  ticketCode,
  qrToken,
  tierName,
  priceKes,
  buyerName,
  checkedInAt,
  event,
  showDirectLink = false,
}: TicketPassProps) {
  const qrSrc = qrToken ? `/api/public/qr/${qrToken}` : null;

  function copyShareLink() {
    const url = `${window.location.origin}/ticket/${ticketCode}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Ticket link copied"))
      .catch(() => toast.error("Could not copy link"));
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-gold/40 bg-card text-card-foreground shadow-lg print:border-black print:bg-white print:text-black">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-6 py-4 print:border-neutral-300 print:bg-neutral-100">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-gold print:text-black">
            Kiambu Philharmonic Orchestra
          </p>
          <h2 className="mt-0.5 font-display text-2xl">{event?.title ?? "Concert Pass"}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-gold/50 bg-gold/10 px-3 py-1 text-xs font-medium text-gold print:border-black print:text-black">
            {tierName}
          </span>
          {checkedInAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-400 print:text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Checked in
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-4">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Ticket Code</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-gold print:text-black">
                {ticketCode}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Guest</p>
              <p className="mt-0.5 font-medium">{buyerName}</p>
            </div>
            {priceKes !== undefined && (
              <div>
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Admission</p>
                <p className="mt-0.5 font-medium">{formatKes(priceKes)}</p>
              </div>
            )}
            {checkedInAt && (
              <div>
                <p className="text-xs uppercase tracking-widest text-muted-foreground">
                  Admitted At
                </p>
                <p className="mt-0.5 text-xs">{new Date(checkedInAt).toLocaleString("en-KE")}</p>
              </div>
            )}
          </div>

          {event && (
            <div className="space-y-1.5 border-t border-border pt-4 text-sm text-muted-foreground print:border-neutral-300 print:text-neutral-700">
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-gold print:text-black" />
                <span>{formatEventDate(event.event_date)}</span>
              </p>
              {event.time_label && (
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-gold print:text-black" />
                  <span>{event.time_label}</span>
                </p>
              )}
              {event.venue && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-gold print:text-black" />
                  <span>{event.venue}</span>
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 print:hidden">
            {qrSrc && (
              <a
                href={qrSrc}
                download={`${ticketCode}-qr.png`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs transition-colors hover:border-gold hover:text-gold"
              >
                <Download className="h-3.5 w-3.5" /> Save QR
              </a>
            )}
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs transition-colors hover:border-gold hover:text-gold"
            >
              <Copy className="h-3.5 w-3.5" /> Copy link
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs transition-colors hover:border-gold hover:text-gold"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            {showDirectLink && (
              <Link
                to="/ticket/$code"
                params={{ code: ticketCode }}
                className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-3.5 py-1.5 text-xs text-gold transition-colors hover:bg-gold hover:text-background"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open pass
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          {qrSrc ? (
            <div className="rounded-xl bg-white p-3 shadow-sm">
              <img
                src={qrSrc}
                alt={`QR code for ticket ${ticketCode}`}
                className="h-44 w-44 object-contain"
              />
            </div>
          ) : (
            <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
              QR available once paid
            </div>
          )}
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Present at the entrance
          </p>
        </div>
      </div>
    </article>
  );
}
