import { describe, expect, it } from "vitest";
import { REFERENCE_PATTERN, parseCompleteSearch } from "@/lib/checkout-search";

const ref = "KPO-123e4567-e89b-12d3-a456-426614174000";

describe("payment return URL parsing", () => {
  it("reads normal separate parameters", () => {
    expect(parseCompleteSearch({ reference: ref, tracking_id: "INV1", checkout_id: "c1", signature: "sig" })).toEqual({
      reference: ref, tracking_id: "INV1", checkout_id: "c1", signature: "sig",
    });
  });
  it("recovers tracking details glued onto the reference by a second '?'", () => {
    const out = parseCompleteSearch({ reference: `${ref}?tracking_id=INV9&checkout_id=c9&signature=abc` });
    expect(out).toEqual({ reference: ref, tracking_id: "INV9", checkout_id: "c9", signature: "abc" });
  });
  it("copes with numeric params the router may have parsed into numbers", () => {
    expect(parseCompleteSearch({ reference: ref, tracking_id: 12345 }).tracking_id).toBe("12345");
  });
  it("flags missing or malformed references", () => {
    expect(REFERENCE_PATTERN.test(parseCompleteSearch({}).reference)).toBe(false);
    expect(REFERENCE_PATTERN.test(parseCompleteSearch({ reference: "junk" }).reference)).toBe(false);
    expect(REFERENCE_PATTERN.test(parseCompleteSearch({ reference: ref }).reference)).toBe(true);
  });
});
