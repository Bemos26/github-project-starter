import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => {
  const handlers: Record<string, (m?: Record<string, unknown>) => void> = {};
  const run = vi.fn();
  const ctor = vi.fn();
  class FakeIntaSend {
    _checkoutID: unknown = "chk-123";
    _signature: unknown = "sig-456";
    constructor(opts: unknown) { ctor(opts); }
    on(event: string, cb: (m?: Record<string, unknown>) => void) { handlers[event] = cb; return this; }
    run(payload: unknown) { run(payload); return this; }
  }
  return { handlers, run, ctor, FakeIntaSend };
});
vi.mock("intasend-inlinejs-sdk", () => ({ default: sdk.FakeIntaSend }));

import { openIntasendPopup } from "@/lib/intasend-inline";
import { readCheckoutHints, stashCheckoutHints } from "@/lib/checkout-search";

const reference = "KPO-123e4567-e89b-12d3-a456-426614174000";
const input = {
  publishableKey: "ISPubKey_live_abc", live: true, reference, totalKes: 500,
  redirectUrl: `https://x.test/checkout/complete?reference=${reference}`,
  buyerName: "Jane Wanjiru Doe", buyerEmail: "Jane@Example.com", buyerPhone: "0712345678",
};

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.clearAllMocks());

describe("checkout hints storage", () => {
  it("round-trips valid hints and ignores bad references", () => {
    stashCheckoutHints(reference, { checkoutId: "c1", signature: "s1" });
    expect(readCheckoutHints(reference)).toEqual({ checkoutId: "c1", signature: "s1" });
    stashCheckoutHints("junk", { checkoutId: "c1" });
    expect(readCheckoutHints("junk")).toEqual({});
  });
  it("drops oversized or non-string values and survives corrupt data", () => {
    sessionStorage.setItem(`kpo-checkout:${reference}`, JSON.stringify({ checkoutId: "x".repeat(500), signature: 42 }));
    expect(readCheckoutHints(reference)).toEqual({ checkoutId: undefined, signature: undefined });
    sessionStorage.setItem(`kpo-checkout:${reference}`, "{not json");
    expect(readCheckoutHints(reference)).toEqual({});
  });
});

describe("IntaSend pop-up launcher", () => {
  it("starts the SDK with the order reference, exact total and buyer details", async () => {
    await openIntasendPopup(input);
    expect(sdk.ctor).toHaveBeenCalledWith({ publicAPIKey: "ISPubKey_live_abc", redirectURL: input.redirectUrl, live: true });
    const payload = sdk.run.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      amount: 500, currency: "KES", api_ref: reference, email: "jane@example.com",
      first_name: "Jane", last_name: "Wanjiru Doe",
    });
    expect(typeof payload["phone_number"]).toBe("string");
  });
  it("saves the SDK's checkout id and signature when payment completes", async () => {
    await openIntasendPopup(input);
    sdk.handlers["COMPLETE"]?.({});
    expect(readCheckoutHints(reference)).toEqual({ checkoutId: "chk-123", signature: "sig-456" });
  });
  it("reports a failed payment to the caller", async () => {
    const onFailed = vi.fn();
    await openIntasendPopup({ ...input, onFailed });
    sdk.handlers["FAILED"]?.({});
    expect(onFailed).toHaveBeenCalledOnce();
  });
});
