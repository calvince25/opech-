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
PAYSTACK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_test_...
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

Still recommended before live activation, if the corresponding methods are enabled in the Paystack account: one successful mobile-money payment, one failed payment, one abandoned checkout, browser-close-after-payment, duplicate webhook delivery, incorrect amount, cancelled order, already-paid order, and a controlled verification-timeout test. These cases must not mark an order paid unless Paystack verification succeeds.

## Exact Test-to-Live switch

Do not switch while a payment is in progress.

1. In Paystack Dashboard, switch to **Live Mode** and copy the live public and secret keys.
2. In Vercel, update only Production variables:
   - `PAYSTACK_SECRET_KEY` → the live `sk_live_...` key.
   - `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` → the live `pk_live_...` key.
3. Keep the Supabase variables and `NEXT_PUBLIC_SITE_URL` unchanged.
4. In Paystack Live Mode, set the callback and webhook URLs listed above.
5. Redeploy Production in Vercel. Do not put live secrets in GitHub or frontend code.
6. Make one controlled low-value real transaction, confirm the Paystack dashboard status, confirm the order becomes paid, and confirm the webhook appears.
7. Refund or otherwise reconcile that controlled transaction according to the business process.

After validation, rotate the previously exposed Supabase service-role key and Paystack Test Mode secret key. Never paste replacement secrets into source files or public documentation.
