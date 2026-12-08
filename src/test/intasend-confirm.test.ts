import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), deliverTicketEmail: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/lib/ticket-email.server", () => ({ deliverTicketEmail: mocks.deliverTicketEmail }));

import { confirmIntasendOrder } from "@/lib/intasend.server";

function query(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "neq", "update"]) chain[method] = vi.fn(() => chain);
  chain["maybeSingle"] = vi.fn(async () => result);
  chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return chain;
}

const invoice = { api_ref: "KPO-test", state: "COMPLETE" as const, currency: "KES", value: 1000, provider: "M-PESA" };
function order(status = "pending") {
  return query({ data: { id: "order-1", status, total_amount_kes: 10, email_sent_at: null }, error: null });
}
afterEach(() => vi.clearAllMocks());

describe("IntaSend payment confirmation", () => {
  it("does not report paid or send tickets when recording payment fails", async () => {
    mocks.from.mockReturnValueOnce(order()).mockReturnValueOnce(query({ error: { message: "Unavailable" } }));
    await expect(confirmIntasendOrder(invoice)).rejects.toThrow("Could not record the confirmed IntaSend payment");
    expect(mocks.deliverTicketEmail).not.toHaveBeenCalled();
  });
  it("asks for retry when recording a failed payment fails", async () => {
    mocks.from.mockReturnValueOnce(order()).mockReturnValueOnce(query({ error: { message: "Unavailable" } }));
    await expect(confirmIntasendOrder({ ...invoice, state: "FAILED" })).rejects.toThrow("Could not record the IntaSend payment status");
  });
  it("rejects a payment below the exact KES 10 order total", async () => {
    mocks.from.mockReturnValueOnce(order());
    expect(await confirmIntasendOrder({ ...invoice, value: 999 })).toEqual({ paid: false, orderId: "order-1" });
    expect(mocks.from).toHaveBeenCalledTimes(1);
    expect(mocks.deliverTicketEmail).not.toHaveBeenCalled();
  });
  it("rejects a non-KES payment even when the numeric total matches", async () => {
    mocks.from.mockReturnValueOnce(order());
    expect(await confirmIntasendOrder({ ...invoice, currency: "USD" })).toEqual({ paid: false, orderId: "order-1" });
    expect(mocks.deliverTicketEmail).not.toHaveBeenCalled();
  });
  it("keeps a paid order paid when a later attempt fails", async () => {
    mocks.from.mockReturnValueOnce(order("paid"));
    expect(await confirmIntasendOrder({ ...invoice, state: "FAILED" })).toEqual({ paid: true, orderId: "order-1" });
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });
});