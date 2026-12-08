import { splitFullName, normalizePhoneForIntasend } from "./ticketing";
import { stashCheckoutHints } from "./checkout-search";

export type InlineCheckoutInput = {
  publishableKey: string;
  live: boolean;
  reference: string;
  totalKes: number;
  redirectUrl: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string | undefined;
  onFailed?: () => void;
};

/**
 * Opens IntaSend's pop-up checkout over our page. Browser only.
 * Resolves once the pop-up has been started; rejects if the SDK cannot load so the caller can
 * fall back to the hosted checkout.
 */
export async function openIntasendPopup(input: InlineCheckoutInput): Promise<void> {
  const { default: IntaSend } = await import("intasend-inlinejs-sdk");
  const sdk = new IntaSend({ publicAPIKey: input.publishableKey, redirectURL: input.redirectUrl, live: input.live });

  const remember = () => {
    const id = sdk._checkoutID;
    const sig = sdk._signature;
    stashCheckoutHints(input.reference, {
      checkoutId: typeof id === "string" ? id : undefined,
      signature: typeof sig === "string" ? sig : undefined,
    });
  };
  // Runs before/after the SDK's own redirect in the same event, and again on progress, so the
  // hints are saved before the page navigates to the confirmation screen.
  sdk.on("IN-PROGRESS", remember).on("COMPLETE", remember).on("FAILED", () => input.onFailed?.());

  const { firstName, lastName } = splitFullName(input.buyerName);
  const phone = normalizePhoneForIntasend(input.buyerPhone);
  sdk.run({
    amount: input.totalKes,
    currency: "KES",
    api_ref: input.reference,
    email: input.buyerEmail.toLowerCase(),
    first_name: firstName,
    last_name: lastName,
    ...(phone ? { phone_number: phone } : {}),
  });
}
