import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PaymentWindowHint } from "@/components/PaymentWindowHint";

function addPopup(id = "INTASEND-WEBSDK-MODAL-4") {
  const el = document.createElement("modal");
  el.id = id;
  document.body.appendChild(el);
  return el;
}

afterEach(() => {
  document.querySelectorAll('[id^="INTASEND-WEBSDK-MODAL"]').forEach((n) => n.remove());
});

describe("PaymentWindowHint", () => {
  it("shows nothing while the payment pop-up is closed", () => {
    render(<PaymentWindowHint />);
    expect(screen.queryByTestId("payment-hint-desktop")).toBeNull();
    expect(screen.queryByTestId("payment-hint-mobile")).toBeNull();
  });

  it("appears when the pop-up opens and disappears when it closes", async () => {
    render(<PaymentWindowHint />);
    let popup!: HTMLElement;
    await act(async () => { popup = addPopup(); });
    await waitFor(() => expect(screen.getByTestId("payment-hint-desktop")).toBeTruthy());
    expect(screen.getByTestId("payment-hint-desktop").textContent).toContain("Leave Amount and Reference as they are");
    await act(async () => { popup.remove(); });
    await waitFor(() => expect(screen.queryByTestId("payment-hint-desktop")).toBeNull());
  });

  it("recognises the pop-up even if a future SDK version changes the id suffix", async () => {
    render(<PaymentWindowHint />);
    await act(async () => { addPopup("INTASEND-WEBSDK-MODAL-5"); });
    await waitFor(() => expect(screen.getByTestId("payment-hint-mobile")).toBeTruthy());
  });

  it("is already visible if the pop-up is open when the page mounts", () => {
    addPopup();
    render(<PaymentWindowHint />);
    expect(screen.getByTestId("payment-hint-desktop")).toBeTruthy();
  });
});
