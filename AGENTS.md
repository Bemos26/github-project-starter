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
- Payments: IntaSend called directly with INTASEND_SECRET_KEY and INTASEND_PUBLIC_KEY from server code only; confirmIntasendOrder() in src/lib/intasend.server.ts is the single place an order becomes paid (re-verifies via /api/v1/payment/status/ or verified intasend_collection_inbox and checks value = total*100 KES). Why: webhook and redirect paths must agree and stay idempotent while preserving historical Paystack order records.
- "Edge functions" are TanStack server functions (src/lib/*.functions.ts) plus the challenge-verified webhook at /api/public/intasend-webhook. Why: this stack deploys server code with the app.
- Public sign-up is disabled; staff accounts are created only by super_admin via createUsher. Why: roles must never be self-assigned.
- Pricing/capacity rules live in src/lib/ticketing.ts with tests in src/test/ticketing.test.ts; commission & whole-shilling paybill math lives in src/lib/payout-math.ts. Why: totals and settlements are computed server-side.
- Super admins sign in with email/password; invited ushers use signInWithOtp shouldCreateUser:false at /auth and never need passwords. An usher's email address alone is not proof of identity: the secure emailed link is required on a new device. Why: simpler admin access without exposing usher dashboards to anyone who knows an email address.
- Temporary super-admin passwords are generated server-side only for existing super-admin accounts and shown once to an authenticated super admin; never post them in chat or email. Why: credential resets need authorization and private delivery.
- IntaSend collection notices enter intasend_collection_inbox after challenge validation and an independent invoice-status API read, then idempotently fulfill matching orders. Keep settlement calculations separate from collection fulfillment; no transfer side effects run on payment confirmation. Why: manual settlement must not trigger unintended payouts.
