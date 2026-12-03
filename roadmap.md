# Roadmap
- [ ] Ticket email (send after payment, QR image via /api/public/qr/<token>, stamp email_sent_at) — waits on the email domain being set up in More → Emails. Hook: src/lib/ticket-email.server.ts.
- [ ] Register webhook URL in Paystack dashboard (user).
- [ ] Super admin screen to invite/remove ushers (server fns exist in src/lib/staff.functions.ts)
- [ ] Full UI: checkout form, /ticket/<code> page, admin and check-in screens.
