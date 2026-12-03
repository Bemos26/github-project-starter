import { describe, it, expect } from "vitest";
import { priceOrder, generateTicketCode, paymentMethodFrom, isValidPayment } from "@/lib/ticketing";

const tiers = [
  { id: "s", name: "Student", price_kes: 800, capacity: null, is_active: true },
  { id: "v", name: "VIP", price_kes: 3500, capacity: 10, is_active: true },
  { id: "x", name: "Old", price_kes: 100, capacity: null, is_active: false },
];

describe("priceOrder", () => {
  it("totals from database prices", () => {
    const r = priceOrder(tiers, [{ tierId: "s", quantity: 2 }, { tierId: "v", quantity: 1 }], {});
    expect(r.ok && r.totalKes).toBe(5100);
  });
  it("rejects over capacity", () => expect(priceOrder(tiers, [{ tierId: "v", quantity: 3 }], { v: 8 }).ok).toBe(false));
  it("rejects inactive tier", () => expect(priceOrder(tiers, [{ tierId: "x", quantity: 1 }], {}).ok).toBe(false));
  it("rejects empty order", () => expect(priceOrder(tiers, [{ tierId: "s", quantity: 0 }], {}).ok).toBe(false));
});

describe("ticket codes and payments", () => {
  it("codes look like KPO-XXXXXX", () => expect(generateTicketCode()).toMatch(/^KPO-[A-Z2-9]{6}$/));
  it("maps channels", () => {
    expect(paymentMethodFrom("mobile_money", "M-PESA")).toBe("mpesa");
    expect(paymentMethodFrom("mobile_money", "Airtel Money")).toBe("airtel");
    expect(paymentMethodFrom("bank_transfer", null)).toBe("bank");
  });
  it("requires exact amount in KES cents", () => {
    expect(isValidPayment({ status: "success", amount: 150000, currency: "KES" }, 1500)).toBe(true);
    expect(isValidPayment({ status: "success", amount: 1500, currency: "KES" }, 1500)).toBe(false);
  });
});
