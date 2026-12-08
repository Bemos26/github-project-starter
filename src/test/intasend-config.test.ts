import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: vi.fn() } }));
vi.mock("@/lib/ticket-email.server", () => ({ deliverTicketEmail: vi.fn() }));
import { intasendPublicConfig } from "@/lib/intasend.server";

afterEach(() => vi.unstubAllEnvs());

describe("intasendPublicConfig", () => {
  it("exposes only the publishable key and detects live keys", () => {
    vi.stubEnv("INTASEND_PUBLIC_KEY", "ISPubKey_live_abc");
    vi.stubEnv("INTASEND_SECRET_KEY", "ISSecretKey_live_SHOULD_NOT_LEAK");
    const cfg = intasendPublicConfig();
    expect(cfg).toEqual({ publishableKey: "ISPubKey_live_abc", live: true });
    expect(JSON.stringify(cfg)).not.toContain("Secret");
  });
  it("treats test keys as sandbox", () => {
    vi.stubEnv("INTASEND_PUBLIC_KEY", "ISPubKey_test_abc");
    expect(intasendPublicConfig().live).toBe(false);
  });
  it("throws when no key is configured so the caller falls back to hosted checkout", () => {
    vi.stubEnv("INTASEND_PUBLIC_KEY", "");
    vi.stubEnv("VITE_INTASEND_PUBLIC_KEY", "");
    expect(() => intasendPublicConfig()).toThrow();
  });
});
