export const REFERENCE_PATTERN = /^KPO-[0-9a-f-]{36}$/;

const asString = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : typeof v === "number" ? String(v) : undefined;

/**
 * Reads the return-from-payment URL. IntaSend appends its own parameters to our redirect URL, and
 * when our URL already has a "?" they can end up glued onto `reference` ("KPO-…?tracking_id=…").
 * We recover the clean reference and any glued tracking details instead of losing them.
 */
export function parseCompleteSearch(s: Record<string, unknown>) {
  const rawRef = asString(s["reference"]) ?? "";
  const reference = /^(KPO-[0-9a-f-]{36})/.exec(rawRef)?.[1] ?? rawRef;
  const glued = new URLSearchParams(rawRef.slice(reference.length).replace(/^[?&]/, ""));
  return {
    reference,
    tracking_id: asString(s["tracking_id"]) ?? glued.get("tracking_id") ?? undefined,
    checkout_id: asString(s["checkout_id"]) ?? glued.get("checkout_id") ?? undefined,
    signature: asString(s["signature"]) ?? glued.get("signature") ?? undefined,
  };
}

// The pop-up SDK doesn't hand tracking details back on success, so we keep its checkout id and
// signature in this tab and use them for the same server-side payment check as a hosted redirect.
const HINT_KEY = (reference: string) => `kpo-checkout:${reference}`;

export type CheckoutHints = { checkoutId?: string | undefined; signature?: string | undefined };

export function stashCheckoutHints(reference: string, hints: CheckoutHints): void {
  try {
    if (!REFERENCE_PATTERN.test(reference) || (!hints.checkoutId && !hints.signature)) return;
    sessionStorage.setItem(HINT_KEY(reference), JSON.stringify(hints));
  } catch {
    /* storage unavailable: verification falls back to the webhook */
  }
}

export function readCheckoutHints(reference: string): CheckoutHints {
  try {
    const raw = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(HINT_KEY(reference));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ok = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : undefined);
    return { checkoutId: ok(parsed["checkoutId"], 120), signature: ok(parsed["signature"], 2048) };
  } catch {
    return {};
  }
}
