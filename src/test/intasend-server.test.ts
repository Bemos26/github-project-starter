import { afterEach, describe, expect, it, vi } from "vitest";
import { createIntasendCheckout } from "@/lib/intasend.server";

const fetchMock = vi.fn();

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("IntaSend checkout errors", () => {
  it("preserves structured provider errors instead of rendering [object Object]", async () => {
    vi.stubEnv("INTASEND_PUBLIC_KEY", "ISPubKey_test_example");
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        type: "client_error",
        errors: [{ code: "authentication_failed", message: "Invalid API keys" }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createIntasendCheckout({
        amountKes: 800,
        email: "jane@example.com",
        firstName: "Jane",
        lastName: "Wanjiku",
        host: "https://kiambuphilharmonic.co.ke",
        redirectUrl: "https://kiambuphilharmonic.co.ke/checkout/complete",
        apiRef: "KPO-test",
      }),
    ).rejects.toThrow(
      'IntaSend checkout failed (401): type: client_error; errors: {"code":"authentication_failed","message":"Invalid API keys"}',
    );
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.intasend.com/api/v1/checkout/");
    expect(request.headers).toEqual({
      "X-IntaSend-Public-API-Key": "ISPubKey_test_example",
      "Content-Type": "application/json",
    });
  });
});
