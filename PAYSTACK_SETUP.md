# Paystack setup for Mel’s Fashion

## Production integration

- Framework: Next.js 16 App Router with React 19 and TypeScript.
- Backend: Vercel serverless route handlers backed by Supabase Postgres.
- Payment provider: Paystack, using KES and the smallest currency unit.
- Production site: `https://www.mellsfashion.co.ke`
- Latest payment hardening commits: `e8195a2`, followed by `bf1508b`.

The server creates the order from authoritative product prices in Supabase, initializes Paystack, verifies the transaction with Paystack, checks status/currency/reference/amount, and only then marks the order paid. Callback and webhook settlement are idempotent.

## Required environment variables

Set these only in Vercel’s encrypted environment settings and, if needed, in a local untracked `.env.local` file:

```text
NEXT_PUBLIC_SUPABASE_URL=https://<the-correct-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<Supabase publishable/anon key>
SUPABASE_SERVICE_ROLE_KEY=<Supabase service-role key>
PAYSTACK_SECRET_KEY=sk_live_... (Production; keep server-only)
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_live_... (Production browser key)
NEXT_PUBLIC_SITE_URL=https://www.mellsfashion.co.ke
```

Never put `PAYSTACK_SECRET_KEY` in browser code, a `NEXT_PUBLIC_*` variable, GitHub, or an API response. The service-role key is server-only as well.

## Supabase migration

Run `paystack_migration.sql` once in the same Supabase project used by the deployed site. It adds:

- `payment_provider`
- `payment_reference`
- `payment_channel`
- `payment_transaction_id`
- `payment_verified_at`
- unique payment-reference and transaction indexes
- a status/reference lookup index

The settlement code intentionally writes only fields present in the production `orders` schema; it does not require optional `notes` or `payment_date` columns.

## Paystack Dashboard configuration

Configure these URLs in Paystack Test Mode and Live Mode separately:

- Webhook: `https://www.mellsfashion.co.ke/api/webhooks/paystack`
- Callback: `https://www.mellsfashion.co.ke/payment/callback`

The callback page alone never confirms payment. The backend verifies with Paystack first.

## Verified tests

Completed successfully in Paystack Test Mode:

1. Successful card payment for the Brown Coach wallet, KES 700.
2. Server-side Paystack verification and order settlement.
3. Duplicate callback/reload: the same reference returned the success page without creating a second order or changing the payment twice.
4. Canonical-domain callback: the same idempotent success was confirmed through `www.mellsfashion.co.ke`.
5. Invalid reference: HTTP 400 with a generic verification failure.
6. Invalid webhook signature: HTTP 401 with `Invalid signature.`
7. Webhook GET method: HTTP 405.
8. Customer receipt fix: the success page now preserves the paid cart snapshot instead of displaying KES 0 after clearing the cart.

Additional Test Mode validation completed: successful card, declined card, successful M-PESA/mobile money, abandoned checkout, callback recovery after browser interruption, duplicate callback, duplicate webhook resend, invalid amount/reference protection, invalid webhook signature, webhook method protection, and already-settled/idempotent settlement behavior. No duplicate order, charge, inventory reduction, or payment-state transition was created by duplicate delivery. The browser-close case where the Paystack transaction had already succeeded was recovered by the stored reference and server-side verification.

Verification-timeout/Paystack API failure handling remains fail-closed: an order is not marked paid unless Paystack verification succeeds. A real Live payment is intentionally still pending user approval.

## Live activation status

As of 2026-12-03, the Production Vercel variables contain the Paystack Live public and secret keys, and the Production redeployment is **Ready**. The public checkout initialized successfully against Paystack Live for a KES 2,200 order and displayed these available Live methods: **M-PESA, M-PESA Till, Airtel Money, Card, and Pesalink**.

Controlled Live validation was completed with explicit approval using M-PESA for **KES 1** on **Glittering Cherry Charm**. Supabase order `773346f8-cc1a-4302-b4df-2edd9e1f60ec` is `paid`, with `payment_provider=paystack`, `payment_channel=mobile_money`, a recorded Paystack transaction ID, and a verification timestamp. Repeating the production verification request returned success with `alreadyPaid=true`, confirming idempotent settlement without a second charge or order update. No additional payment was made.

The first Live receipt exposed a frontend-only regression where clearing the cart caused the displayed subtotal to become KES 0 even though the backend order was paid correctly. This was fixed in commit `9cf6d8f` by guarding the success snapshot effect, built successfully, and deployed to a Ready Production deployment. The remaining business action is to reconcile the controlled KES 1 transaction according to the merchant’s process.

## Exact Test-to-Live switch

Do not switch while a payment is in progress.

1. In Paystack Dashboard, switch to **Live Mode** and copy the live public and secret keys.
2. In Vercel, update only Production variables:
   - `PAYSTACK_SECRET_KEY` → the live `sk_live_...` key.
   - `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` → the live `pk_live_...` key.
3. Keep the Supabase variables and `NEXT_PUBLIC_SITE_URL` unchanged.
4. In Paystack Live Mode, set the callback and webhook URLs listed above.
5. Redeploy Production in Vercel. Do not put live secrets in GitHub or frontend code.
6. Make one controlled low-value real transaction only after explicit approval, confirm the Paystack dashboard status, confirm the order becomes paid, and confirm the webhook appears.
7. Refund or otherwise reconcile that controlled transaction according to the business process.

After validation, rotate the previously exposed Supabase service-role key and Paystack Test Mode secret key. Both rotations have been completed. Never paste replacement secrets into source files or public documentation.
