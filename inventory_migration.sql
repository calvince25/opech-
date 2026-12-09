-- Real-time inventory and payment reservation migration for Mel's Fashion.
-- Apply once to the SAME Supabase project used by the production website.
-- Existing products keep NULL stock_quantity until an admin enters their stock;
-- this preserves existing catalog availability while enabling strict tracking per product.

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS stock_quantity INTEGER,
  ADD COLUMN IF NOT EXISTS reserved_quantity INTEGER NOT NULL DEFAULT 0;

ALTER TABLE products
  DROP CONSTRAINT IF EXISTS products_reserved_quantity_check;
ALTER TABLE products
  ADD CONSTRAINT products_reserved_quantity_check
  CHECK (reserved_quantity >= 0 AND (stock_quantity IS NULL OR reserved_quantity <= stock_quantity));

CREATE TABLE IF NOT EXISTS inventory_reservations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'committed', 'released', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  released_at TIMESTAMPTZ,
  UNIQUE (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS inventory_reservations_active_idx
  ON inventory_reservations (status, expires_at);
CREATE INDEX IF NOT EXISTS inventory_reservations_order_idx
  ON inventory_reservations (order_id, status);

ALTER TABLE inventory_reservations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins can manage inventory reservations" ON inventory_reservations;

-- Keep this migration independently runnable. The base schema normally creates
-- this helper, but production projects may apply feature migrations separately.
CREATE OR REPLACE FUNCTION public.check_is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$;

CREATE POLICY "Admins can manage inventory reservations"
  ON inventory_reservations FOR ALL USING (public.check_is_admin());

CREATE OR REPLACE FUNCTION public.reserve_order_inventory(
  p_order_id UUID,
  p_items JSONB,
  p_expires_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item JSONB;
  product_row RECORD;
  v_product_id UUID;
  requested_quantity INTEGER;
  available_quantity INTEGER;
BEGIN
  IF p_order_id IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Invalid inventory reservation request';
  END IF;

  -- Repeated calls for the same pending order are safe and do not reserve twice.
  IF EXISTS (
    SELECT 1 FROM inventory_reservations
    WHERE order_id = p_order_id AND status = 'reserved'
  ) THEN
    RETURN jsonb_build_object('reserved', true, 'already_reserved', true);
  END IF;

  -- Row locks serialize competing buyers for the same last unit.
  FOR item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := (item->>'id')::UUID;
    requested_quantity := (item->>'quantity')::INTEGER;
    IF v_product_id IS NULL OR requested_quantity IS NULL OR requested_quantity <= 0 THEN
      RAISE EXCEPTION 'Invalid inventory item';
    END IF;

      SELECT id, stock_quantity, reserved_quantity
      INTO product_row
      FROM products
      WHERE products.id = v_product_id
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product is no longer available';
    END IF;

    -- NULL means an existing legacy product has not yet been initialized by an admin.
    -- It remains sellable and is not reserved until stock is configured.
    IF product_row.stock_quantity IS NOT NULL THEN
      available_quantity := product_row.stock_quantity - product_row.reserved_quantity;
      IF available_quantity < requested_quantity THEN
        RAISE EXCEPTION 'OUT_OF_STOCK:%:%', v_product_id, available_quantity;
      END IF;

      UPDATE products
      SET reserved_quantity = reserved_quantity + requested_quantity
      WHERE products.id = v_product_id;

      INSERT INTO inventory_reservations (order_id, product_id, quantity, expires_at)
      VALUES (p_order_id, v_product_id, requested_quantity, p_expires_at)
      ON CONFLICT (order_id, product_id) DO NOTHING;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('reserved', true, 'already_reserved', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.commit_order_inventory(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reservation RECORD;
BEGIN
  FOR reservation IN
    SELECT r.id, r.product_id, r.quantity
    FROM inventory_reservations r
    WHERE r.order_id = p_order_id AND r.status = 'reserved'
    FOR UPDATE
  LOOP
    UPDATE products
    SET stock_quantity = stock_quantity - reservation.quantity,
        reserved_quantity = reserved_quantity - reservation.quantity
    WHERE id = reservation.product_id;

    UPDATE inventory_reservations
    SET status = 'committed', released_at = timezone('utc'::text, now())
    WHERE id = reservation.id;
  END LOOP;

  RETURN jsonb_build_object('committed', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_order_inventory(p_order_id UUID, p_expired BOOLEAN DEFAULT FALSE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reservation RECORD;
BEGIN
  FOR reservation IN
    SELECT r.id, r.product_id, r.quantity
    FROM inventory_reservations r
    WHERE r.order_id = p_order_id AND r.status = 'reserved'
    FOR UPDATE
  LOOP
    UPDATE products
    SET reserved_quantity = reserved_quantity - reservation.quantity
    WHERE id = reservation.product_id;

    UPDATE inventory_reservations
    SET status = CASE WHEN p_expired THEN 'expired' ELSE 'released' END,
        released_at = timezone('utc'::text, now())
    WHERE id = reservation.id;
  END LOOP;

  RETURN jsonb_build_object('released', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_expired_inventory()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reservation_order UUID;
  released_count INTEGER := 0;
BEGIN
  FOR reservation_order IN
    SELECT DISTINCT order_id
    FROM inventory_reservations
    WHERE status = 'reserved' AND expires_at <= timezone('utc'::text, now())
  LOOP
    PERFORM public.release_order_inventory(reservation_order, true);
    released_count := released_count + 1;
    UPDATE orders SET status = 'failed'
    WHERE id = reservation_order AND status = 'pending';
  END LOOP;
  RETURN released_count;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_order_inventory(UUID, JSONB, TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.commit_order_inventory(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_order_inventory(UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_expired_inventory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_order_inventory(UUID, JSONB, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_order_inventory(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_order_inventory(UUID, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_expired_inventory() TO service_role;
