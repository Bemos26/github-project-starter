# Roadmap

Built and verified:
- [x] Landing + tickets pages with checkout form (name, email, phone, quantities)
- [x] Paystack test payments: M-Pesa, Airtel, card, bank; server-side pricing and capacity
- [x] New checkout requests include the supplied test-mode Paystack split code
- [x] Ticket confirmation email from notify.kiambuphilharmonic.co.ke (verified active, reaches inboxes)
- [x] /ticket/<code> page, QR images at /api/public/qr/<token>.png
- [x] Staff sign-in by emailed link only (/auth), no passwords
- [x] Admin screen: invite/remove ushers, resend ticket email, order + ticket list
- [x] Check-in screen (/verify) with already-checked-in handling

IntaSend migration preparation:
- [ ] Set up the IntaSend collection webhook and confirm configuration steps; receiver and verified-invoice inbox implemented, deployment and shared challenge pending; automatic transfers remain disabled
- [x] Record owner paybill and account, preserving the leading zero
- [x] Confirm automatic owner payouts after each confirmed sale, without manual approval
- [x] Confirm user wants small real-payment tests with live credentials; no real charge or transfer initiated
- [x] Check provider rules: built-in percentage splits apply after collection fees/reserves, so they cannot alone preserve Benson's 6% of gross with owner-paid fees
- [ ] Replace checkout and payment verification while preserving historical Paystack orders
- [ ] Add verified IntaSend payment notices and duplicate-safe automatic owner payouts after funds become available
- [ ] Account for Benson's 6% of gross and owner-paid fees; reconcile whole-shilling paybill payouts without silently losing fractional balances
- [ ] Configure payout access and payment notices in IntaSend; confirm available-balance and payout-fee requirements before enabling automatic transfers
- [x] Record Benson's bank and account number privately; do not put financial destination details in source code
- [x] Record the user-confirmed registered bank account-holder name privately; bank payouts are not yet configured
- [ ] Add an isolated low-value test option after checking provider minimums; do not reduce public concert ticket prices
- [ ] Complete one buyer-authorized real purchase and verify tickets, email, owner payout and retained commission

Optional hardening:
- [ ] Database-level capacity guard so two buyers hitting the last seats at the same
      instant cannot both get through (today the check happens in the server function)
- [ ] Refund handling: a refund made in the Paystack dashboard does not change the
      order status here
