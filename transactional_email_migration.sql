-- Transactional email delivery state for verified Paystack orders.
-- Apply once to the production Supabase project.
-- This does not change existing orders, payments, accounts, carts, or wishlists.

CREATE TABLE IF NOT EXISTS public.email_notifications (
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  recipient TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (order_id, notification_type)
);

ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS recipient TEXT;
ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS status TEXT;
ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS attempts INTEGER;
ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ;
ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS last_error TEXT;
ALTER TABLE public.email_notifications ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ;

UPDATE public.email_notifications
SET status = CASE WHEN sent_at IS NOT NULL THEN 'sent' ELSE 'failed' END,
    attempts = GREATEST(COALESCE(attempts, 0), 1)
WHERE status IS NULL;

ALTER TABLE public.email_notifications ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE public.email_notifications ALTER COLUMN status SET NOT NULL;
ALTER TABLE public.email_notifications ALTER COLUMN attempts SET DEFAULT 0;
ALTER TABLE public.email_notifications ALTER COLUMN attempts SET NOT NULL;

CREATE INDEX IF NOT EXISTS email_notifications_retry_idx
  ON public.email_notifications (status, next_retry_at);

CREATE INDEX IF NOT EXISTS email_notifications_order_idx
  ON public.email_notifications (order_id, created_at DESC);

ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

-- Only the server-side service-role client sends and retries these notifications.
-- No customer-facing policy is created.
