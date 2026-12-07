import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), createIntasendCheckout: vi.fn() }));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler:
        (handler: (input: { data: unknown }) => unknown) =>
        ({ data }: { data: unknown }) =>
          handler({ data: validate(data) }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: mocks.from },
}));
vi.mock("@/lib/intasend.server", () => ({
  createIntasendCheckout: mocks.createIntasendCheckout,
  verifyIntasendCheckout: vi.fn(),
}));

import { initializeCheckout } from "@/lib/checkout.functions";

const eventId = "00000000-0000-0000-0000-000000000001";
const tierId = "00000000-0000-0000-0000-000000000002";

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
    .mockReturnValueOnce(
      query({
        data: [{ id: tierId, name: "Student", price_kes: 800, capacity: null, is_active: true }],
      }),
    )
    .mockReturnValueOnce(query({ data: [] }))
    .mockReturnValueOnce(query({ data: { id: "test-order" }, error: null }))
    .mockReturnValueOnce(query({ error: null }));
  mocks.createIntasendCheckout.mockResolvedValue({
    url: "https://payment.intasend.com/pay/test-checkout/",
    checkoutId: "checkout-123",
  });
});

describe("IntaSend checkout initialization", () => {
  it("computes total server-side and creates an IntaSend checkout session", async () => {
    const result = await initializeCheckout({
      data: {
        eventId,
        buyerName: "Jane Wanjiku",
        buyerEmail: "jane@example.com",
        buyerPhone: "0712345678",
        selections: [{ tierId, quantity: 2 }],
        origin: "https://kiambuphilharmonic.co.ke",
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.authorizationUrl).toBe("https://payment.intasend.com/pay/test-checkout/");
      expect(result.reference).toMatch(/^KPO-[0-9a-f-]{36}$/);
    }
    expect(mocks.createIntasendCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        amountKes: 1600,
        email: "jane@example.com",
        firstName: "Jane",
        lastName: "Wanjiku",
        phoneNumber: "0712345678",
        host: "https://kiambuphilharmonic.co.ke",
      }),
    );
  });
});
