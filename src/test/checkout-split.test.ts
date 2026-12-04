import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), paystack: vi.fn() }));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (input: { data: unknown }) => unknown) =>
        ({ data }: { data: unknown }) => handler({ data: validate(data) }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: mocks.from },
}));
vi.mock("@/lib/paystack.server", () => ({ paystack: mocks.paystack }));

import { initializeCheckout } from "@/lib/checkout.functions";

const eventId = "00000000-0000-4000-8000-000000000001";
const tierId = "00000000-0000-4000-8000-000000000002";

function query(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq", "or", "insert"]) {
    chain[method] = vi.fn(() => chain);
  }
  chain["maybeSingle"] = vi.fn(async () => result);
  chain["single"] = vi.fn(async () => result);
  chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from
    .mockReturnValueOnce(query({ data: { id: eventId, is_active: true } }))
    .mockReturnValueOnce(query({ data: [
      { id: tierId, name: "Student", price_kes: 800, capacity: null, is_active: true },
    ] }))
    .mockReturnValueOnce(query({ data: [] }))
    .mockReturnValueOnce(query({ data: { id: "test-order" }, error: null }))
    .mockReturnValueOnce(query({ error: null }));
  mocks.paystack.mockResolvedValue({ authorization_url: "https://checkout.paystack.com/test", reference: "test-ref" });
});

describe("Paystack split checkout", () => {
  it("sends the supplied split code even if a buyer supplies a different one", async () => {
    const input = {
      eventId,
      buyerName: "Split Test",
      buyerEmail: "split-test@example.com",
      selections: [{ tierId, quantity: 1 }],
      origin: "https://kiambuphilharmonic.co.ke",
      split_code: "SPL_buyer_override",
    };
    const result = await initializeCheckout({ data: input });
    expect(result.ok).toBe(true);
    expect(mocks.paystack).toHaveBeenCalledWith("transaction/initialize", {
      method: "POST",
      body: expect.objectContaining({ split_code: "SPL_bLkUT3fibf", amount: 80000, currency: "KES" }),
    });
  });
});