# Mel's Fashion authentication email setup

The application now uses Supabase Auth for registration, email verification, password recovery, and secure password changes. Supabase remains the source of truth for customer sessions and passwords.

## Supabase Auth settings

In the production Supabase project:

1. Enable **Email confirmations** under Authentication → Providers → Email.
2. Set the Site URL to `https://www.mellsfashion.co.ke`.
3. Add these redirect URLs:
   - `https://www.mellsfashion.co.ke/auth?verified=1`
   - `https://www.mellsfashion.co.ke/auth/reset-password`
4. Apply [`auth_verification_migration.sql`](./auth_verification_migration.sql) in the SQL editor.
5. Apply [`transactional_email_migration.sql`](./transactional_email_migration.sql) in the SQL editor.

The migration does not delete or recreate accounts, profiles, orders, carts, or wishlists. It restricts wishlist, persistent-cart, and customer-order reads/writes to verified sessions at the database policy layer.

## Resend SMTP

Use the Resend free plan only. In Resend:

1. Create or use a free account.
2. Verify the sending domain, ideally `mellsfashion.co.ke`, by adding the DNS records Resend provides.
3. Create an API key with the minimum email-sending permission.

In Supabase Authentication → SMTP Settings, use:

- Host: `smtp.resend.com`
- Port: `465` (or `587` with TLS)
- Username: `resend`
- Password: the Resend API key
- Sender email: a verified address such as `hello@mellsfashion.co.ke`
- Sender name: `Mel's Fashion`

For application-generated transactional emails, the repository sends through the Resend API using:

- From: `Mells Fashion <no-reply@mellsfashion.co.ke>`
- Reply-To: `javelinemaureen@gmail.com`

The Reply-To is sent as Resend's actual `reply_to` API field, not as template text. It applies to verified paid-order customer confirmations, administrator payment notifications, and admin-triggered delivery-status emails. The `RESEND_API_KEY` is server-only and must be configured as a private deployment environment variable.

Paid-order emails are dispatched only after the server independently verifies the Paystack transaction and settles the order as `paid`. The customer email contains the order number, item names, quantities, unit prices, totals, payment status, delivery details, and an account link for registered customers. The administrator notification uses the existing `site_settings.email` value as the recipient and contains the same order and delivery details; no new recipient is invented.

The `email_notifications` table records `pending`, `sent`, and `failed` states, attempt counts, error text, and the next retry time. Failed sends are not marked as sent and can be retried from the paid order row in the Admin Orders dashboard. The protected `/api/orders/email-retry` endpoint only accepts an authenticated admin session and only dispatches emails for orders with a server-side payment verification timestamp.

Supabase Auth supplies the secure verification and recovery links. Do not put the Resend API key in the Next.js repository or any `NEXT_PUBLIC_` variable.

Supabase Auth emails use Supabase's configured SMTP transport. Supabase's SMTP settings expose the sender identity but do not provide a per-message Reply-To field in the standard dashboard configuration. Keep the sender name and verified sender address above in Supabase SMTP; verification and password-reset links remain Supabase-managed. The application Reply-To applies wherever Resend API sends are supported.

## Existing customers

Existing passwords and records remain unchanged. Existing verified customers can sign in normally. Existing unverified customers must verify their email before dashboard, wishlist, persistent-cart, or order-history access is allowed.

Supabase Auth's built-in email rate limits remain active. The UI also applies a 60-second cooldown to resend-verification and password-reset requests.

## Current environment note

The connected Supabase project was inactive when this implementation was prepared, so SMTP settings and the SQL migration could not be applied remotely from the development environment. Reactivate the production project, then complete the settings above and run the migration before enabling customer signups in production.
