-- Mells Fashion order references and timeline. Apply once after review.
-- Internal orders.id UUID remains unchanged. Customer reference is MF-YYYY-NNNNNN.
CREATE TABLE IF NOT EXISTS public.order_number_sequences (
  year INTEGER PRIMARY KEY,
  last_value BIGINT NOT NULL DEFAULT 0 CHECK (last_value >= 0)
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_number TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_number_unique ON public.orders(order_number) WHERE order_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.order_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('created','payment_verified','status_changed')),
  from_status TEXT,
  to_status TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE(order_id, event_type, occurred_at)
);
CREATE INDEX IF NOT EXISTS order_events_order_idx ON public.order_events(order_id, occurred_at);
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can view order events" ON public.order_events;
CREATE POLICY "Admins can view order events" ON public.order_events FOR SELECT USING (public.check_is_admin());

CREATE OR REPLACE FUNCTION public.next_order_number(p_year INTEGER)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_value BIGINT;
BEGIN
  INSERT INTO public.order_number_sequences(year, last_value) VALUES (p_year, 1)
  ON CONFLICT (year) DO UPDATE SET last_value = order_number_sequences.last_value + 1
  RETURNING last_value INTO next_value;
  RETURN 'MF-' || p_year::TEXT || '-' || lpad(next_value::TEXT, 6, '0');
END; $$;

-- Backfill historical orders in creation order, preserving existing references.
WITH numbered AS (
  SELECT id, EXTRACT(YEAR FROM created_at AT TIME ZONE 'Africa/Nairobi')::INTEGER AS order_year,
    row_number() OVER (PARTITION BY EXTRACT(YEAR FROM created_at AT TIME ZONE 'Africa/Nairobi') ORDER BY created_at, id) AS sequence_value
  FROM public.orders WHERE order_number IS NULL
)
UPDATE public.orders o SET order_number = 'MF-' || numbered.order_year::TEXT || '-' || lpad(numbered.sequence_value::TEXT, 6, '0')
FROM numbered WHERE o.id = numbered.id;

INSERT INTO public.order_number_sequences(year, last_value)
SELECT EXTRACT(YEAR FROM created_at AT TIME ZONE 'Africa/Nairobi')::INTEGER, MAX(SUBSTRING(order_number FROM '[0-9]+$')::BIGINT)
FROM public.orders WHERE order_number IS NOT NULL GROUP BY 1
ON CONFLICT (year) DO UPDATE SET last_value = GREATEST(order_number_sequences.last_value, EXCLUDED.last_value);

CREATE OR REPLACE FUNCTION public.assign_order_number()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    NEW.order_number := public.next_order_number(EXTRACT(YEAR FROM COALESCE(NEW.created_at, timezone('utc', now())) AT TIME ZONE 'Africa/Nairobi')::INTEGER);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS orders_assign_order_number ON public.orders;
CREATE TRIGGER orders_assign_order_number BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.assign_order_number();

CREATE OR REPLACE FUNCTION public.record_order_event()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.order_events(order_id,event_type,to_status,occurred_at) VALUES (NEW.id,'created',NEW.status,COALESCE(NEW.created_at,timezone('utc',now())));
  ELSIF NEW.payment_verified_at IS DISTINCT FROM OLD.payment_verified_at AND NEW.payment_verified_at IS NOT NULL THEN
    INSERT INTO public.order_events(order_id,event_type,to_status,occurred_at) VALUES (NEW.id,'payment_verified',NEW.status,NEW.payment_verified_at);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.order_events(order_id,event_type,from_status,to_status,occurred_at) VALUES (NEW.id,'status_changed',OLD.status,NEW.status,timezone('utc',now()));
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS orders_record_event ON public.orders;
CREATE TRIGGER orders_record_event AFTER INSERT OR UPDATE OF status, payment_verified_at ON public.orders FOR EACH ROW EXECUTE FUNCTION public.record_order_event();

INSERT INTO public.order_events(order_id,event_type,to_status,occurred_at)
SELECT id,'created',status,created_at FROM public.orders o
WHERE NOT EXISTS (SELECT 1 FROM public.order_events e WHERE e.order_id=o.id AND e.event_type='created');
INSERT INTO public.order_events(order_id,event_type,to_status,occurred_at)
SELECT id,'payment_verified',status,payment_verified_at FROM public.orders o
WHERE payment_verified_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.order_events e WHERE e.order_id=o.id AND e.event_type='payment_verified');
