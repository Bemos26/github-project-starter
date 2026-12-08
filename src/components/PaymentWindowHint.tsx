import { useEffect, useState } from "react";

// The IntaSend pop-up sets an id like "INTASEND-WEBSDK-MODAL-4" on its window. Match the prefix so
// a future SDK version doesn't silently break this.
const POPUP_SELECTOR = '[id^="INTASEND-WEBSDK-MODAL"]';

/**
 * Shows a short instruction while IntaSend's payment pop-up is open, and only then.
 * The pop-up covers the screen (z-index 1200), so this sits above it (z-index 1300):
 * beside the window on large screens (where there is room), and as a brief bottom note on tablets and phones.
 */
export function PaymentWindowHint() {
  const [open, setOpen] = useState(false);
  const [mobileNoteVisible, setMobileNoteVisible] = useState(true);

  useEffect(() => {
    const sync = () => setOpen(document.querySelector(POPUP_SELECTOR) !== null);
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true });
    return () => observer.disconnect();
  }, []);

  // On phones the note overlaps the pop-up, so show it briefly each time the window opens.
  useEffect(() => {
    if (!open) return;
    setMobileNoteVisible(true);
    const t = setTimeout(() => setMobileNoteVisible(false), 12_000);
    return () => clearTimeout(t);
  }, [open]);

  if (!open) return null;

  return (
    <>
      <div
        role="status"
        data-testid="payment-hint-desktop"
        className="pointer-events-none fixed top-36 z-[1300] hidden w-60 rounded-xl border border-gold/40 bg-card p-4 text-sm text-card-foreground shadow-2xl lg:block"
        style={{ right: "calc(50% + 190px + 1.25rem)" }}
      >
        <p className="font-semibold text-gold">In the payment window</p>
        <p className="mt-1 text-muted-foreground">
          Enter your M-Pesa number and pay. Leave <strong>Amount</strong> and <strong>Reference</strong> as
          they are.
        </p>
      </div>
      {mobileNoteVisible && (
        <div
          role="status"
          data-testid="payment-hint-mobile"
          className="pointer-events-none fixed inset-x-3 bottom-3 z-[1300] rounded-xl border border-gold/40 bg-card px-3 py-2 text-center text-xs text-card-foreground shadow-2xl lg:hidden"
          style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          Enter your M-Pesa number and pay. Leave Amount and Reference as they are.
        </div>
      )}
    </>
  );
}
