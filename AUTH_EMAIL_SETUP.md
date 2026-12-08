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

Supabase Auth supplies the secure verification and recovery links. Do not put the Resend API key in the Next.js repository or any `NEXT_PUBLIC_` variable.

## Existing customers

Existing passwords and records remain unchanged. Existing verified customers can sign in normally. Existing unverified customers must verify their email before dashboard, wishlist, persistent-cart, or order-history access is allowed.

Supabase Auth's built-in email rate limits remain active. The UI also applies a 60-second cooldown to resend-verification and password-reset requests.

## Current environment note

The connected Supabase project was inactive when this implementation was prepared, so SMTP settings and the SQL migration could not be applied remotely from the development environment. Reactivate the production project, then complete the settings above and run the migration before enabling customer signups in production.
