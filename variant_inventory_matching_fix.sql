-- Additive repair for colour-variant inventory reservations.
-- Apply after product_variants_migration.sql in the same production Supabase project.
-- No rows, IDs, relationships or reservation records are deleted.

CREATE OR REPLACE FUNCTION public.reserve_order_inventory(p_order_id UUID, p_items JSONB, p_expires_at TIMESTAMPTZ)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  item JSONB;
  product_row RECORD;
  v_product_id UUID;
  v_variant_id UUID;
  requested_quantity INTEGER;
  available_quantity INTEGER;
  v_variants JSONB;
  v_index INTEGER;
  v_variant JSONB;
  candidate_index INTEGER;
BEGIN
  IF p_order_id IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Invalid inventory reservation request';
  END IF;
  IF EXISTS (SELECT 1 FROM inventory_reservations WHERE order_id = p_order_id AND status = 'reserved') THEN
    RETURN jsonb_build_object('reserved', true, 'already_reserved', true);
  END IF;

  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_product_id := (item->>'id')::UUID;
    v_variant_id := NULLIF(item->>'variant_id', '')::UUID;
    requested_quantity := (item->>'quantity')::INTEGER;
    IF v_product_id IS NULL OR requested_quantity IS NULL OR requested_quantity <= 0 THEN
      RAISE EXCEPTION 'Invalid inventory item';
    END IF;

    SELECT id, stock_quantity, reserved_quantity, variants INTO product_row
      FROM products WHERE id = v_product_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product is no longer available'; END IF;

    IF v_variant_id IS NULL THEN
      IF product_row.stock_quantity IS NOT NULL THEN
        available_quantity := product_row.stock_quantity - product_row.reserved_quantity;
        IF available_quantity < requested_quantity THEN
          RAISE EXCEPTION 'OUT_OF_STOCK:%:%', v_product_id, available_quantity;
        END IF;
        UPDATE products SET reserved_quantity = reserved_quantity + requested_quantity WHERE id = v_product_id;
      END IF;
    ELSE
      v_variants := COALESCE(product_row.variants, '[]'::jsonb);
      v_index := NULL;
      FOR candidate_index IN 0..GREATEST(jsonb_array_length(v_variants) - 1, 0) LOOP
        IF lower(v_variants->candidate_index->>'id') = lower(v_variant_id::text) THEN
          v_index := candidate_index;
          EXIT;
        END IF;
      END LOOP;
      IF v_index IS NULL THEN RAISE EXCEPTION 'Variant is no longer available'; END IF;
      v_variant := v_variants->v_index;
      available_quantity := COALESCE((v_variant->>'stock_quantity')::INTEGER, 0) - COALESCE((v_variant->>'reserved_quantity')::INTEGER, 0);
      IF available_quantity < requested_quantity THEN
        RAISE EXCEPTION 'OUT_OF_STOCK:%:%', v_variant_id, available_quantity;
      END IF;
      v_variant := jsonb_set(v_variant, '{reserved_quantity}', to_jsonb(COALESCE((v_variant->>'reserved_quantity')::INTEGER, 0) + requested_quantity), true);
      UPDATE products SET variants = jsonb_set(v_variants, ARRAY[v_index::text], v_variant, false) WHERE id = v_product_id;
    END IF;
    INSERT INTO inventory_reservations(order_id, product_id, variant_id, quantity, expires_at)
      VALUES (p_order_id, v_product_id, v_variant_id, requested_quantity, p_expires_at) ON CONFLICT DO NOTHING;
  END LOOP;
  RETURN jsonb_build_object('reserved', true, 'already_reserved', false);
END; $$;

-- The following replacements preserve existing settlement semantics while using the same
-- case-insensitive JSONB-to-UUID comparison for already-created reservations.
CREATE OR REPLACE FUNCTION public.commit_order_inventory(p_order_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE reservation RECORD; v_variants JSONB; v_index INTEGER; v_variant JSONB; candidate_index INTEGER;
BEGIN
  FOR reservation IN SELECT * FROM inventory_reservations WHERE order_id = p_order_id AND status = 'reserved' FOR UPDATE LOOP
    IF reservation.variant_id IS NULL THEN
      UPDATE products SET stock_quantity = stock_quantity - reservation.quantity, reserved_quantity = reserved_quantity - reservation.quantity WHERE id = reservation.product_id;
    ELSE
      SELECT variants INTO v_variants FROM products WHERE id = reservation.product_id FOR UPDATE;
      v_index := NULL;
      FOR candidate_index IN 0..GREATEST(jsonb_array_length(COALESCE(v_variants, '[]'::jsonb)) - 1, 0) LOOP
        IF lower(v_variants->candidate_index->>'id') = lower(reservation.variant_id::text) THEN v_index := candidate_index; EXIT; END IF;
      END LOOP;
      IF v_index IS NULL THEN RAISE EXCEPTION 'Variant is no longer available'; END IF;
      v_variant := v_variants->v_index;
      v_variant := jsonb_set(v_variant, '{stock_quantity}', to_jsonb((v_variant->>'stock_quantity')::INTEGER - reservation.quantity), true);
      v_variant := jsonb_set(v_variant, '{reserved_quantity}', to_jsonb(GREATEST(0, COALESCE((v_variant->>'reserved_quantity')::INTEGER, 0) - reservation.quantity)), true);
      UPDATE products SET variants = jsonb_set(v_variants, ARRAY[v_index::text], v_variant, false) WHERE id = reservation.product_id;
    END IF;
    UPDATE inventory_reservations SET status = 'committed', released_at = timezone('utc', now()) WHERE id = reservation.id;
  END LOOP;
  RETURN jsonb_build_object('committed', true);
END; $$;

CREATE OR REPLACE FUNCTION public.release_order_inventory(p_order_id UUID, p_expired BOOLEAN DEFAULT FALSE)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE reservation RECORD; v_variants JSONB; v_index INTEGER; v_variant JSONB; candidate_index INTEGER;
BEGIN
  FOR reservation IN SELECT * FROM inventory_reservations WHERE order_id = p_order_id AND status = 'reserved' FOR UPDATE LOOP
    IF reservation.variant_id IS NULL THEN
      UPDATE products SET reserved_quantity = reserved_quantity - reservation.quantity WHERE id = reservation.product_id;
    ELSE
      SELECT variants INTO v_variants FROM products WHERE id = reservation.product_id FOR UPDATE;
      v_index := NULL;
      FOR candidate_index IN 0..GREATEST(jsonb_array_length(COALESCE(v_variants, '[]'::jsonb)) - 1, 0) LOOP
        IF lower(v_variants->candidate_index->>'id') = lower(reservation.variant_id::text) THEN v_index := candidate_index; EXIT; END IF;
      END LOOP;
      IF v_index IS NULL THEN RAISE EXCEPTION 'Variant is no longer available'; END IF;
      v_variant := v_variants->v_index;
      v_variant := jsonb_set(v_variant, '{reserved_quantity}', to_jsonb(GREATEST(0, COALESCE((v_variant->>'reserved_quantity')::INTEGER, 0) - reservation.quantity)), true);
      UPDATE products SET variants = jsonb_set(v_variants, ARRAY[v_index::text], v_variant, false) WHERE id = reservation.product_id;
    END IF;
    UPDATE inventory_reservations SET status = CASE WHEN p_expired THEN 'expired' ELSE 'released' END, released_at = timezone('utc', now()) WHERE id = reservation.id;
  END LOOP;
  RETURN jsonb_build_object('released', true);
END; $$;
