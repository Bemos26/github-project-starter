<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Concert details and ticket tiers live in src/lib/concert.ts as the single source; pages import from it so details change in one place.
- Visual direction: dark oxblood concert-hall palette with gold accent, Cormorant Garamond display + Inter body, all as tokens in src/styles.css.
- Ticketing data lives in Lovable Cloud (events, ticket_tiers, orders, tickets); roles super_admin/usher in user_roles checked via has_role(). Why: RLS keeps orders/tickets staff-only while active events/tiers stay public.
- Ushers may update only check-in fields on tickets (enforced by a trigger). Why: check-in staff must not alter ticket ownership.
- Payments: Paystack called directly with PAYSTACK_SECRET_KEY from server code only; confirmPayment() in src/lib/paystack.server.ts is the single place an order becomes paid (re-verifies with Paystack and checks amount = total*100 KES). Why: webhook, redirect and resend paths must agree and stay idempotent.
- Checkout sends the configured Paystack split_code from the server, never from buyer input; percentage shares and fee bearer remain Paystack split settings. Why: buyers must not control settlement, and live mode requires its own split configuration.
- "Edge functions" are TanStack server functions (src/lib/*.functions.ts) plus the signed webhook at /api/public/paystack-webhook. Why: this stack deploys server code with the app.
- Public sign-up is disabled; staff accounts are created only by super_admin via createUsher. Why: roles must never be self-assigned.
- Pricing/capacity rules live in src/lib/ticketing.ts with tests in src/test/ticketing.test.ts. Why: totals are computed server-side from DB prices.
- Staff sign in only by emailed link (invite on creation, then signInWithOtp shouldCreateUser:false at /auth); no passwords. Why: ushers should never create or manage passwords.
- IntaSend collection notices enter a server-only inbox after challenge validation and an independent invoice-status API read; this intake does not fulfill orders or send payouts until the migration is enabled. Why: payment setup must not activate real sales or transfers before settlement access is confirmed.
