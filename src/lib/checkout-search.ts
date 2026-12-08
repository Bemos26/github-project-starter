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
