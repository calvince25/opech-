-- Product admin safety migration for Mel's Fashion.
-- Requires inventory_migration.sql to have already been applied to the SAME
-- Supabase project used by production. Apply this before deploying the matching
-- application changes. It does not modify Paystack or Resend payment/email flows.

-- Atomically update product metadata and stock while reconciling the cached
-- reserved_quantity counter from active reservations. The product row lock
-- serializes this operation with the existing inventory reservation function.
CREATE OR REPLACE FUNCTION public.admin_update_product(
  p_product_id UUID,
  p_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_product public.products%ROWTYPE;
  updated_product public.products%ROWTYPE;
  active_reserved_quantity INTEGER;
  requested_stock_quantity INTEGER;
BEGIN
  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' THEN
    RAISE EXCEPTION 'Invalid product update.' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO existing_product
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(SUM(quantity), 0)::INTEGER
  INTO active_reserved_quantity
  FROM public.inventory_reservations
  WHERE product_id = p_product_id
    AND status = 'reserved';

  IF p_updates ? 'stock_quantity' THEN
    IF p_updates->'stock_quantity' = 'null'::JSONB THEN
      requested_stock_quantity := NULL;
    ELSE
      requested_stock_quantity := (p_updates->>'stock_quantity')::INTEGER;
    END IF;
  ELSE
    requested_stock_quantity := existing_product.stock_quantity;
  END IF;

  IF requested_stock_quantity IS NOT NULL
     AND requested_stock_quantity < active_reserved_quantity THEN
    RAISE EXCEPTION 'Stock cannot be lower than the % units currently reserved.', active_reserved_quantity
      USING ERRCODE = '23514';
  END IF;

  UPDATE public.products AS p
  SET name = CASE WHEN p_updates ? 'name' THEN p_updates->>'name' ELSE p.name END,
      tagline = CASE WHEN p_updates ? 'tagline' THEN p_updates->>'tagline' ELSE p.tagline END,
      description = CASE WHEN p_updates ? 'description' THEN p_updates->>'description' ELSE p.description END,
      long_description = CASE WHEN p_updates ? 'long_description' THEN p_updates->>'long_description' ELSE p.long_description END,
      price = CASE WHEN p_updates ? 'price' THEN (p_updates->>'price')::NUMERIC ELSE p.price END,
      category = CASE WHEN p_updates ? 'category' THEN p_updates->>'category' ELSE p.category END,
      image_url = CASE WHEN p_updates ? 'image_url' THEN p_updates->>'image_url' ELSE p.image_url END,
      gallery = CASE WHEN p_updates ? 'gallery'
        THEN ARRAY(SELECT jsonb_array_elements_text(p_updates->'gallery'))
        ELSE p.gallery END,
      features = CASE WHEN p_updates ? 'features'
        THEN ARRAY(SELECT jsonb_array_elements_text(p_updates->'features'))
        ELSE p.features END,
      stock_quantity = requested_stock_quantity,
      reserved_quantity = active_reserved_quantity
  WHERE p.id = p_product_id
  RETURNING p.* INTO updated_product;

  RETURN to_jsonb(updated_product);
END;
$$;

-- Hard-delete only when there are no active inventory holds. Closed reservation
-- ledger rows for this product are removed so the existing RESTRICT foreign key
-- does not block deletion. Orders and their JSON item/payment snapshots remain.
CREATE OR REPLACE FUNCTION public.admin_delete_product(p_product_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_reserved_quantity INTEGER;
BEGIN
  PERFORM id
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  SELECT COALESCE(SUM(quantity), 0)::INTEGER
  INTO active_reserved_quantity
  FROM public.inventory_reservations
  WHERE product_id = p_product_id
    AND status = 'reserved';

  IF active_reserved_quantity > 0 THEN
    RAISE EXCEPTION 'Cannot delete this product while % units are reserved in pending checkouts.', active_reserved_quantity
      USING ERRCODE = '23503';
  END IF;

  DELETE FROM public.inventory_reservations
  WHERE product_id = p_product_id;

  DELETE FROM public.products
  WHERE id = p_product_id;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_product(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_update_product(UUID, JSONB) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_product(UUID, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.admin_delete_product(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_product(UUID) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_product(UUID) TO service_role;
