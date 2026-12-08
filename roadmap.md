# Roadmap

Built and verified:
- [x] Landing + tickets pages with checkout form (name, email, phone, quantities)
- [x] IntaSend live checkout (`POST /api/v1/checkout/`), redirect verification, and challenge-verified webhook fulfillment (`/api/public/intasend-webhook`) while preserving historical Paystack order rows
- [x] Paystack runtime code, webhook, and test split removed
- [x] Ticket confirmation email from notify.kiambuphilharmonic.co.ke (verified active, reaches inboxes)
- [x] /ticket/<code> page, QR images at /api/public/qr/<token>.png
- [x] Staff sign-in by emailed link only (/auth), no passwords
- [x] Admin screen: invite/remove ushers, resend ticket email, event/tier editor, order + ticket list
- [x] Check-in screen (/verify) with camera QR scanner and already-checked-in handling
- [x] Commission (6% gross, owner-paid fees) & whole-shilling paybill remainder math (`src/lib/payout-math.ts`)

Remaining before automatic payouts & live verification:
- [x] Configure `INTASEND_WEBHOOK_CHALLENGE`; live webhook rejects invalid challenges; verified COMPLETE invoices and two paid KES 10 orders exist
- [ ] Independently confirm webhook registration in IntaSend (stored verified invoices alone do not prove a notice arrived rather than redirect verification)
- [ ] Add payout ledger table (in Lovable) + destination Secrets (`INTASEND_OWNER_PAYBILL`, `INTASEND_OWNER_ACCOUNT`, `INTASEND_COMMISSION_BANK_CODE`, `INTASEND_COMMISSION_ACCOUNT`, `INTASEND_COMMISSION_NAME`) and wire `POST /api/v1/send-money/initiate/` once cleared balance and `requires_approval` permissions are confirmed in IntaSend
- [ ] Complete one buyer-authorized real purchase and verify tickets, email, owner payout and retained commission

Payment health check (2026-12-08):
- [x] Verify existing paid order and direct ticket on preview and published site, email-send records, and payment tests; no new charge or transfer initiated
- [x] Stop confirmation from returning success when the order payment-status write fails; regression tests cover retry behavior
- [ ] Confirm whether the publicly active Student tier should remain KES 10 for testing or return to its concert price; requires owner's decision

Optional hardening:
- [ ] Database-level capacity guard so two buyers hitting the last seats at the same instant cannot both get through (today the check happens in the server function)
