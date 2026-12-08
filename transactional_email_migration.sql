-- Idempotency records for Mel's Fashion transactional email delivery.
-- Apply once to the production Supabase project.
-- This does not change existing orders or customer data.

CREATE TABLE IF NOT EXISTS public.email_notifications (
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (order_id, notification_type)
);

CREATE INDEX IF NOT EXISTS email_notifications_order_idx
  ON public.email_notifications (order_id, created_at DESC);

ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;

-- Only the server-side service-role client sends these notifications.
-- No customer-facing policy is created.
