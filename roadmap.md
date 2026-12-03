# Roadmap

Built and verified:
- [x] Landing + tickets pages with checkout form (name, email, phone, quantities)
- [x] Paystack test payments: M-Pesa, Airtel, card, bank; server-side pricing and capacity
- [x] Ticket confirmation email from notify.kiambuphilharmonic.co.ke (verified active, reaches inboxes)
- [x] /ticket/<code> page, QR images at /api/public/qr/<token>.png
- [x] Staff sign-in by emailed link only (/auth), no passwords
- [x] Admin screen: invite/remove ushers, resend ticket email, order + ticket list
- [x] Check-in screen (/verify) with already-checked-in handling

Waiting on the user:
- [ ] Paystack account verification — blocks live money; until then only test keys work
- [ ] Paste the payment-notice address in the Paystack dashboard:
      https://kiambuphilharmonic.co.ke/api/public/paystack-webhook
- [ ] When live: swap PAYSTACK_SECRET_KEY for the live key, then one small real purchase

Optional hardening:
- [ ] Database-level capacity guard so two buyers hitting the last seats at the same
      instant cannot both get through (today the check happens in the server function)
- [ ] Refund handling: a refund made in the Paystack dashboard does not change the
      order status here
