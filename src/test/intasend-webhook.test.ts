import { describe, expect, it, vi } from "vitest";
import { decimalToMinor, receiveIntasendWebhook, verifiedInvoiceSchema } from "@/lib/intasend-webhook";

const verifiedInvoice = verifiedInvoiceSchema.parse({
  invoice_id: "INVOICE1", api_ref: "order-123", state: "COMPLETE", currency: "KES",
  value: "100.00", charges: "3.00", net_amount: "97.00", clearing_status: "CLEARING", provider: "M-PESA",
});

function notice(extra: Record<string, unknown> = {}) {
  return new Request("https://example.com/api/public/intasend-webhook", {
    method: "POST", body: JSON.stringify({ topic: "collection_event", invoice_id: "INVOICE1", challenge: "test-only-challenge", ...extra }),
  });
}

function dependencies() {
  return { challenge: "test-only-challenge", verifyInvoice: vi.fn(async () => verifiedInvoice), saveInvoice: vi.fn(async () => {}) };
}

describe("IntaSend payment notices", () => {
  it("rejects invalid challenges before verification or writes", async () => {
    const deps = dependencies();
    expect((await receiveIntasendWebhook(notice({ challenge: "wrong" }), deps)).status).toBe(401);
    expect(deps.verifyInvoice).not.toHaveBeenCalled();
    expect(deps.saveInvoice).not.toHaveBeenCalled();
  });
  it("fails closed until the challenge is configured", async () => {
    const deps = { ...dependencies(), challenge: undefined };
    expect((await receiveIntasendWebhook(notice(), deps)).status).toBe(503);
    expect(deps.saveInvoice).not.toHaveBeenCalled();
  });
  it("records only provider-verified amounts and state, not caller claims", async () => {
    const deps = dependencies();
    expect((await receiveIntasendWebhook(notice({ value: "100000", state: "COMPLETE" }), deps)).status).toBe(200);
    expect(deps.verifyInvoice).toHaveBeenCalledWith("INVOICE1");
    expect(deps.saveInvoice).toHaveBeenCalledWith(expect.objectContaining({ value: 10000, charges: 300, net_amount: 9700, clearing_status: "CLEARING" }));
  });
  it("does not turn a pending provider invoice into a completed payment", async () => {
    const deps = dependencies();
    deps.verifyInvoice.mockResolvedValue({ ...verifiedInvoice, state: "PENDING" });
    await receiveIntasendWebhook(notice({ state: "COMPLETE" }), deps);
    expect(deps.saveInvoice).toHaveBeenCalledWith(expect.objectContaining({ state: "PENDING" }));
  });
  it("asks the provider to retry when verification fails", async () => {
    const deps = dependencies();
    deps.verifyInvoice.mockRejectedValue(new Error("Unavailable"));
    expect((await receiveIntasendWebhook(notice(), deps)).status).toBe(503);
    expect(deps.saveInvoice).not.toHaveBeenCalled();
  });
  it("rejects a different invoice returned by the provider", async () => {
    const deps = dependencies();
    deps.verifyInvoice.mockResolvedValue({ ...verifiedInvoice, invoice_id: "OTHER" });
    expect((await receiveIntasendWebhook(notice(), deps)).status).toBe(503);
    expect(deps.saveInvoice).not.toHaveBeenCalled();
  });
  it("rejects oversized notices without calling the provider", async () => {
    const deps = dependencies();
    expect((await receiveIntasendWebhook(notice({ extra: "x".repeat(65536) }), deps)).status).toBe(413);
    expect(deps.verifyInvoice).not.toHaveBeenCalled();
  });
  it("acknowledges other authenticated topics without making payouts", async () => {
    const deps = dependencies();
    expect((await receiveIntasendWebhook(notice({ topic: "send_money_event" }), deps)).status).toBe(200);
    expect(deps.verifyInvoice).not.toHaveBeenCalled();
    expect(deps.saveInvoice).not.toHaveBeenCalled();
  });
});

describe("IntaSend decimal amounts", () => {
  it("preserves fractions of a shilling", () => expect(decimalToMinor("0.29")).toBe(29));
  it("rejects fractions smaller than a cent", () => expect(() => decimalToMinor("0.001")).toThrow());
  it("rejects unreconciled fees", () => {
    expect(verifiedInvoiceSchema.safeParse({ ...verifiedInvoice, value: "100.00", charges: "3.00", net_amount: "96.00" }).success).toBe(false);
  });
});