// Client-safe helpers for the floating WhatsApp help widget.

export const HELP_TOPICS = [
  { id: "paid-no-ticket", label: "I paid but didn't get my ticket", message: "I paid for tickets but haven't received them." },
  { id: "payment-failed", label: "My payment failed or was charged twice", message: "I had a problem with my payment (failed or charged twice)." },
  { id: "email", label: "I can't find my ticket email", message: "I can't find my ticket confirmation email." },
  { id: "other", label: "Something else", message: "I need help with my tickets." },
] as const;

/** Builds a wa.me link. Strips non-digits from the number and caps the message length. */
export function whatsappLink(number: string, message: string): string {
  const digits = number.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message.slice(0, 500))}`;
}

/** Appends the order reference (if the buyer is on the confirmation page) so support can find the order fast. */
export function helpMessage(base: string, reference: string | null | undefined): string {
  const ref = reference?.trim();
  const valid = ref && /^KPO-[0-9a-f-]{36}$/i.test(ref);
  return valid ? `${base} Order reference: ${ref}` : `${base} (Kiambu Philharmonic tickets)`;
}

/** Staff tools (scanner, admin, sign-in) must stay uncluttered. */
export function showsHelpWidget(pathname: string): boolean {
  return !/^\/(verify|admin|auth)(\/|$)/.test(pathname);
}
