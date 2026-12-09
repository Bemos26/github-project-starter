# Roadmap

Built and verified:
- [x] Landing + tickets pages with checkout form (name, email, phone, quantities)
- [x] IntaSend live checkout (`POST /api/v1/checkout/`), redirect verification, and challenge-verified webhook fulfillment (`/api/public/intasend-webhook`) while preserving historical Paystack order rows
- [x] Paystack runtime code, webhook, and test split removed
- [x] Ticket confirmation email from notify.kiambuphilharmonic.co.ke (verified active, reaches inboxes)
- [x] /ticket/<code> page, QR images at /api/public/qr/<token>.png
- [x] Role-based staff sign-in (/auth): super admins use email/password with a /reset-password setup flow; invited ushers use secure emailed links with no password
- [x] Staff Access dashboard lists super admins and generates temporary passwords for them; verified end to end with a temporary admin account, including password sign-in and sign-out
- [x] Admin screen: invite/remove ushers, resend ticket email, event/tier editor, order + ticket list
- [x] Check-in screen (/verify) with camera QR scanner and already-checked-in handling
- [x] Commission (6% of net settled amount after collection fees, owner receives remaining 94%) & whole-shilling paybill remainder math (`src/lib/payout-math.ts`)
- [x] Invite kiambuphilharmonic@gmail.com and grant super_admin access
- [x] Floating "Need help?" WhatsApp widget (bottom-right, public pages only) opening chat with +254704329054 with prefilled topic and order reference (`src/components/HelpWidget.tsx`, number in `src/lib/concert.ts`)

Remaining payment verification (payouts are manual by owner's choice):
- [x] Configure `INTASEND_WEBHOOK_CHALLENGE`; live webhook rejects invalid challenges; verified COMPLETE invoices and two paid KES 10 orders exist
- [ ] Independently confirm webhook registration in IntaSend (stored verified invoices alone do not prove a notice arrived rather than redirect verification)
- [x] Automatic payout work superseded by manual distribution of net settled funds; no transfers enabled
- [ ] Verify a manual owner payout and retained commission after settlement; requires Benson's action in IntaSend

Payment health check (2026-12-08):
- [x] Verify existing paid order and direct ticket on preview and published site, email-send records, and payment tests; no new charge or transfer initiated
- [x] Stop confirmation from returning success when the order payment-status write fails; regression tests cover retry behavior
- [x] Owner confirmed Student tier remains KES 10 for testing until launch

- [x] Fix "We couldn't verify this payment" shown after a successful payment: verification no longer throws to the buyer on transient failures (falls back to stored order state and keeps polling), IntaSend return-URL parameters are parsed tolerantly (including glued `?tracking_id=` values), and the page keeps showing already-loaded tickets

- [x] IntaSend pop-up checkout (intasend-inlinejs-sdk 4.0.0, bundled): opens over our page instead of redirecting to IntaSend's two-panel page; falls back to the hosted checkout if the pop-up cannot load; reuses the same pending order if the buyer closes and retries. Confirm on the live site that the pop-up does not show the merchant name.

- [x] Payment pop-up hint: while IntaSend's pop-up is open, a note says to enter the M-Pesa number and leave Amount and Reference as they are (side note on large screens, brief bottom note on phones/tablets); hidden when the pop-up is closed. Still ask IntaSend support to hide Reference / lock Amount, and to prefill the phone number.

Optional hardening:
- [ ] Database-level capacity guard so two buyers hitting the last seats at the same instant cannot both get through (today the check happens in the server function)
