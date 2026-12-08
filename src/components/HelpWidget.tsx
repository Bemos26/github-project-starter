import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { MessageCircle, X } from "lucide-react";
import { supportWhatsApp } from "@/lib/concert";
import { HELP_TOPICS, helpMessage, showsHelpWidget, whatsappLink } from "@/lib/help";

/** Floating "Need help?" button that opens a WhatsApp chat with prefilled context. */
export function HelpWidget() {
  const [open, setOpen] = useState(false);
  const { pathname, search } = useRouterState({
    select: (s) => ({ pathname: s.location.pathname, search: s.location.search as Record<string, unknown> }),
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!showsHelpWidget(pathname)) return null;
  const reference = typeof search["reference"] === "string" ? search["reference"] : null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-3 print:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      {open && (
        <div
          role="dialog"
          aria-label="Help with your tickets"
          className="w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl"
        >
          <p className="font-display text-xl">Need help?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick what&apos;s wrong and chat with us on WhatsApp. We&apos;ll sort it out.
          </p>
          <ul className="mt-3 space-y-2">
            {HELP_TOPICS.map((t) => (
              <li key={t.id}>
                <a
                  href={whatsappLink(supportWhatsApp, helpMessage(t.message, reference))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:border-gold hover:text-gold"
                >
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close help" : "Need help? Chat with us on WhatsApp"}
        className="flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-black shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
        <span>{open ? "Close" : "Need help?"}</span>
      </button>
    </div>
  );
}
