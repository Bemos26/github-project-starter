import { describe, expect, it } from "vitest";
import { helpMessage, showsHelpWidget, whatsappLink } from "@/lib/help";
import { supportWhatsApp } from "@/lib/concert";

describe("help widget", () => {
  it("links to the support WhatsApp number with an encoded message", () => {
    expect(supportWhatsApp).toBe("254704329054");
    const url = whatsappLink(supportWhatsApp, "I paid & got nothing");
    expect(url).toBe("https://wa.me/254704329054?text=I%20paid%20%26%20got%20nothing");
  });
  it("sanitises the number", () => {
    expect(whatsappLink("+254 704-329-054", "hi")).toContain("wa.me/254704329054?");
  });
  it("adds a valid order reference only", () => {
    const ref = "KPO-123e4567-e89b-12d3-a456-426614174000";
    expect(helpMessage("Help.", ref)).toBe(`Help. Order reference: ${ref}`);
    expect(helpMessage("Help.", "KPO-<script>")).toBe("Help. (Kiambu Philharmonic tickets)");
    expect(helpMessage("Help.", null)).toBe("Help. (Kiambu Philharmonic tickets)");
  });
  it("stays off staff screens but shows on public pages", () => {
    for (const p of ["/", "/tickets", "/checkout/complete", "/ticket/KPO-ABC234"]) expect(showsHelpWidget(p)).toBe(true);
    for (const p of ["/verify", "/admin", "/admin/staff", "/auth"]) expect(showsHelpWidget(p)).toBe(false);
  });
});
