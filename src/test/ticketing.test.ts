import { describe, it, expect } from "vitest";
import {
  priceOrder,
  generateTicketCode,
  paymentMethodFrom,
  isValidPayment,
  extractScanToken,
  splitFullName,
  normalizePhoneForIntasend,
} from "@/lib/ticketing";
import { calculateSettlement } from "@/lib/payout-math";

const tiers = [
  { id: "s", name: "Student", price_kes: 800, capacity: null, is_active: true },
  { id: "v", name: "VIP", price_kes: 3500, capacity: 10, is_active: true },
  { id: "x", name: "Old", price_kes: 100, capacity: null, is_active: false },
];

describe("priceOrder", () => {
  it("totals from database prices", () => {
    const r = priceOrder(
      tiers,
      [
        { tierId: "s", quantity: 2 },
        { tierId: "v", quantity: 1 },
      ],
      {},
    );
    expect(r.ok && r.totalKes).toBe(5100);
  });
  it("rejects over capacity", () =>
    expect(priceOrder(tiers, [{ tierId: "v", quantity: 3 }], { v: 8 }).ok).toBe(false));
  it("rejects inactive tier", () =>
    expect(priceOrder(tiers, [{ tierId: "x", quantity: 1 }], {}).ok).toBe(false));
  it("rejects empty order", () =>
    expect(priceOrder(tiers, [{ tierId: "s", quantity: 0 }], {}).ok).toBe(false));
});

describe("ticket codes and payments", () => {
  it("codes look like KPO-XXXXXX", () => expect(generateTicketCode()).toMatch(/^KPO-[A-Z2-9]{6}$/));
  it("maps channels and IntaSend providers", () => {
    expect(paymentMethodFrom("mobile_money", "M-PESA")).toBe("mpesa");
    expect(paymentMethodFrom("M-PESA", null)).toBe("mpesa");
    expect(paymentMethodFrom("AIRTEL", null)).toBe("airtel");
    expect(paymentMethodFrom("PESALINK", null)).toBe("bank");
    expect(paymentMethodFrom("CARD-PAYMENT", null)).toBe("card");
  });
  it("splits full names safely", () => {
    expect(splitFullName("Jane Wanjiku Kamau")).toEqual({
      firstName: "Jane",
      lastName: "Wanjiku Kamau",
    });
    expect(splitFullName("Benson")).toEqual({ firstName: "Benson", lastName: "Benson" });
  });
  it("normalizes Kenyan phone numbers for IntaSend", () => {
    expect(normalizePhoneForIntasend("0712 345 678")).toBe("254712345678");
    expect(normalizePhoneForIntasend("+254 712-345-678")).toBe("254712345678");
    expect(normalizePhoneForIntasend("0110 123 456")).toBe("254110123456");
    expect(normalizePhoneForIntasend("")).toBeUndefined();
  });
  it("requires exact amount in KES cents", () => {
    expect(isValidPayment({ status: "COMPLETE", amount: 150000, currency: "KES" }, 1500)).toBe(
      true,
    );
    expect(isValidPayment({ status: "success", amount: 1500, currency: "KES" }, 1500)).toBe(false);
  });
});

describe("calculateSettlement", () => {
  it("splits the after-fees settlement 6% to Benson and the remaining 94% to the owner", () => {
    const first = calculateSettlement(100000, 3055, 0); // KES 1000 gross, KES 30.55 fee
    expect(first.commissionMinor).toBe(5817);
    expect(first.ownerNetMinor).toBe(91128);
    expect(first.commissionMinor + first.ownerNetMinor).toBe(96945);
  });
  it("carries fractional owner balances for whole-shilling paybill payouts", () => {
    const first = calculateSettlement(100000, 3055);
    expect(first.paybillWholeShillings).toBe(911);
    expect(first.paybillPayoutMinor).toBe(91100);
    expect(first.nextRemainderMinor).toBe(28);
    const second = calculateSettlement(100000, 3055, 72);
    expect(second.paybillWholeShillings).toBe(912);
    expect(second.nextRemainderMinor).toBe(0);
  });
  it("rejects collection fees larger than the collected amount", () => {
    expect(() => calculateSettlement(1000, 1001)).toThrow("Charges exceed gross amount");
  });
});

describe("extractScanToken", () => {
  const hex48 = "0123456789abcdef".repeat(3);
  it("extracts KPO:<token> QR payloads", () => {
    expect(extractScanToken(`KPO:${hex48}`)).toEqual({ kind: "qr", value: hex48 });
    expect(extractScanToken(hex48.toUpperCase())).toEqual({ kind: "qr", value: hex48 });
  });
  it("extracts ticket codes from manual input or URLs", () => {
    expect(extractScanToken("kpo-7a4b9c")).toEqual({ kind: "code", value: "KPO-7A4B9C" });
    expect(extractScanToken("https://kiambuphilharmonic.co.ke/ticket/KPO-7A4B9C")).toEqual({
      kind: "code",
      value: "KPO-7A4B9C",
    });
  });
  it("rejects garbage input", () => {
    expect(extractScanToken("not-a-ticket")).toBeNull();
  });
});
