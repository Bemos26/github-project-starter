import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), deliverTicketEmail: vi.fn() }));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: mocks.from },
}));
vi.mock("@/lib/ticket-email.server", () => ({
  deliverTicketEmail: mocks.deliverTicketEmail,
}));

import { verifyIntasendCheckout } from "@/lib/intasend.server";

function query(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "neq", "order", "limit", "update"]) {
    chain[method] = vi.fn(() => chain);
  }
  chain["maybeSingle"] = vi.fn(async () => result);
  chain["upsert"] = vi.fn(async () => ({ error: null }));
  chain["then"] = (resolve: (value: unknown) => unknown) =>
    Promise.resolve({ error: null }).then(resolve);
  return chain;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("IntaSend redirect verification", () => {
  it("rechecks a previously failed invoice and fulfills the order if IntaSend now confirms payment", async () => {
    vi.stubEnv("INTASEND_SECRET_KEY", "ISSecretKey_live_example");
    const orderReads = [
      query({ data: { id: "order-1", status: "failed", email_sent_at: null }, error: null }),
      query({
        data: { id: "order-1", status: "failed", total_amount_kes: 100, email_sent_at: null },
        error: null,
      }),
    ];
    const inboxRead = query({
      data: {
        invoice_id: "invoice-1",
        api_ref: "KPO-123",
        state: "FAILED",
        currency: "KES",
        value_minor: 10000,
        provider: "M-PESA",
      },
      error: null,
    });
    let orderCalls = 0;
    mocks.from.mockImplementation((table: string) => {
      if (table === "orders") {
        orderCalls += 1;
        return orderCalls <= 2 ? orderReads.shift() : query(null);
      }
      return inboxRead;
    });
    mocks.deliverTicketEmail.mockResolvedValue({ sent: true });

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        invoice_id: "invoice-1",
        api_ref: "KPO-123",
        state: "COMPLETE",
        currency: "KES",
        value: "100.00",
        charges: "3.00",
        net_amount: "97.00",
        provider: "M-PESA",
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await verifyIntasendCheckout({ reference: "KPO-123" });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.intasend.com/api/v1/payment/status/",
      expect.objectContaining({ body: JSON.stringify({ invoice_id: "invoice-1" }) }),
    );
    expect(result).toEqual({ paid: true, orderId: "order-1" });
    expect(mocks.deliverTicketEmail).toHaveBeenCalledWith("order-1");
  });

  it("does not throw or report paid when recording the payment fails; the page simply retries", async () => {
    vi.stubEnv("INTASEND_SECRET_KEY", "ISSecretKey_live_example");
    const failingWrite: Record<string, unknown> = {};
    for (const method of ["select", "eq", "neq", "update"]) failingWrite[method] = vi.fn(() => failingWrite);
    failingWrite["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ error: { message: "Unavailable" } }).then(resolve);
    mocks.from.mockImplementation((table: string) => {
      if (table === "orders") {
        const calls = (mocks.from.mock.calls as string[][]).filter((c) => c[0] === "orders").length;
        if (calls === 1) return query({ data: { id: "order-1", status: "pending", email_sent_at: null }, error: null });
        if (calls === 2) return query({ data: { id: "order-1", status: "pending", total_amount_kes: 100, email_sent_at: null }, error: null });
        return failingWrite;
      }
      return query({ data: null, error: null });
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true, status: 200,
      json: async () => ({ invoice: { invoice_id: "invoice-1", api_ref: "KPO-123", state: "COMPLETE", currency: "KES", value: "100.00", charges: "3.00", net_amount: "97.00", provider: "M-PESA" } }),
    })));
    const result = await verifyIntasendCheckout({ reference: "KPO-123", trackingId: "invoice-1" });
    expect(result).toEqual({ paid: false, orderId: "order-1" });
    expect(mocks.deliverTicketEmail).not.toHaveBeenCalled();
  });
});
