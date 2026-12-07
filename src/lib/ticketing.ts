// Client-safe ticketing rules (pricing, capacity, codes, payment method mapping).

export type TierRow = {
  id: string;
  name: string;
  price_kes: number;
  capacity: number | null;
  is_active: boolean;
};
export type Selection = { tierId: string; quantity: number };

export const MAX_TICKETS_PER_ORDER = 20;

/** Computes the order total from database prices, rejecting inactive tiers and sold-out capacity. */
export function priceOrder(
  tiers: TierRow[],
  selections: Selection[],
  soldByTier: Record<string, number>,
):
  | { ok: true; totalKes: number; lines: { tier: TierRow; quantity: number }[] }
  | { ok: false; error: string } {
  const merged = new Map<string, number>();
  for (const s of selections) {
    if (!Number.isInteger(s.quantity) || s.quantity < 0)
      return { ok: false, error: "Invalid quantity" };
    merged.set(s.tierId, (merged.get(s.tierId) ?? 0) + s.quantity);
  }
  const lines: { tier: TierRow; quantity: number }[] = [];
  let count = 0;
  let totalKes = 0;
  for (const [tierId, quantity] of merged) {
    if (quantity === 0) continue;
    const tier = tiers.find((t) => t.id === tierId);
    if (!tier || !tier.is_active) return { ok: false, error: "That ticket type is not available" };
    const sold = soldByTier[tierId] ?? 0;
    if (tier.capacity !== null && sold + quantity > tier.capacity) {
      return {
        ok: false,
        error: `Only ${Math.max(tier.capacity - sold, 0)} ${tier.name} tickets left`,
      };
    }
    count += quantity;
    totalKes += tier.price_kes * quantity;
    lines.push({ tier, quantity });
  }
  if (count === 0) return { ok: false, error: "Choose at least one ticket" };
  if (count > MAX_TICKETS_PER_ORDER)
    return { ok: false, error: `At most ${MAX_TICKETS_PER_ORDER} tickets per order` };
  return { ok: true, totalKes, lines };
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** KPO-XXXXXX using unambiguous characters. */
export function generateTicketCode(
  randomBytes: Uint8Array = crypto.getRandomValues(new Uint8Array(6)),
): string {
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[(randomBytes[i] ?? 0) % CODE_ALPHABET.length];
  return `KPO-${out}`;
}

/** Maps a payment provider or channel string to our normalized payment_method. */
export function paymentMethodFrom(
  channel: string | undefined,
  bank: string | undefined | null,
): string {
  const c = (channel ?? "").toLowerCase();
  const b = (bank ?? "").toLowerCase();
  if (c.includes("mpesa") || c.includes("m-pesa") || b.includes("mpesa") || b.includes("m-pesa")) {
    return "mpesa";
  }
  if (c.includes("airtel") || b.includes("airtel")) return "airtel";
  if (c === "mobile_money") return /airtel/i.test(bank ?? "") ? "airtel" : "mpesa";
  if (c.includes("pesalink") || c === "bank" || c === "bank_transfer" || c === "dedicated_nuban") {
    return "bank";
  }
  if (c.includes("card")) return "card";
  return c || "unknown";
}

/** Splits a buyer full name into first and last names for checkout forms. */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? "Guest";
  const lastName = parts.slice(1).join(" ") || firstName;
  return { firstName, lastName };
}

/** Normalizes Kenyan/international phone numbers into IntaSend digits-only format (e.g. 254712345678). */
export function normalizePhoneForIntasend(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  if (digits.length >= 8 && digits.length <= 15) return digits;
  return undefined;
}

/** Paid only when verified payment state is complete/success and minor amount/currency match the order exactly. */
export function isValidPayment(
  tx: { status?: string; amount?: number; currency?: string },
  totalKes: number,
): boolean {
  const status = (tx.status ?? "").toLowerCase();
  return (
    (status === "success" || status === "complete") &&
    tx.amount === totalKes * 100 &&
    tx.currency === "KES"
  );
}

export type ParsedScan = { kind: "qr"; value: string } | { kind: "code"; value: string } | null;

/** Extracts either a 48-hex QR token or a KPO-XXXXXX ticket code from a scanned QR payload, URL, or manual input. */
export function extractScanToken(raw: string): ParsedScan {
  const text = raw.trim();
  if (!text) return null;

  if (/^KPO:[0-9a-f]{48}$/i.test(text)) {
    return { kind: "qr", value: text.slice(4).toLowerCase() };
  }
  if (/^[0-9a-f]{48}$/i.test(text)) {
    return { kind: "qr", value: text.toLowerCase() };
  }

  try {
    if (/^https?:\/\//i.test(text)) {
      const url = new URL(text);
      const tokenParam = url.searchParams.get("token");
      if (tokenParam && /^[0-9a-f]{48}$/i.test(tokenParam.trim())) {
        return { kind: "qr", value: tokenParam.trim().toLowerCase() };
      }
      const codeParam = url.searchParams.get("ticketCode") || url.searchParams.get("code");
      if (codeParam && /^KPO-[A-Z2-9]{6}$/i.test(codeParam.trim())) {
        return { kind: "code", value: codeParam.trim().toUpperCase() };
      }
      const last = url.pathname.split("/").filter(Boolean).pop();
      if (last && /^KPO-[A-Z2-9]{6}$/i.test(last.trim())) {
        return { kind: "code", value: last.trim().toUpperCase() };
      }
    }
  } catch {
    // Fall through to manual ticket code check
  }

  const upper = text.toUpperCase();
  if (/^KPO-[A-Z2-9]{6}$/.test(upper)) {
    return { kind: "code", value: upper };
  }
  return null;
}
