-- Mel's Fashion email-verification enforcement.
-- Apply once to the production Supabase project after enabling email confirmations.
-- This does not delete accounts, orders, carts, wishlists, or customer data.

CREATE OR REPLACE FUNCTION public.is_verified_customer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT auth.uid() IS NOT NULL
    AND COALESCE(NULLIF(auth.jwt() ->> 'email_confirmed_at', ''), NULL) IS NOT NULL;
$$;

ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own wishlist" ON public.wishlist_items;
CREATE POLICY "Users can view their own wishlist"
  ON public.wishlist_items FOR SELECT
  USING (public.is_verified_customer() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add to their own wishlist" ON public.wishlist_items;
CREATE POLICY "Users can add to their own wishlist"
  ON public.wishlist_items FOR INSERT
  WITH CHECK (public.is_verified_customer() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can remove from their own wishlist" ON public.wishlist_items;
CREATE POLICY "Users can remove from their own wishlist"
  ON public.wishlist_items FOR DELETE
  USING (public.is_verified_customer() AND auth.uid() = user_id);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own cart" ON public.cart_items;
CREATE POLICY "Users can view their own cart"
  ON public.cart_items FOR SELECT
  USING (public.is_verified_customer() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can add to their own cart" ON public.cart_items;
CREATE POLICY "Users can add to their own cart"
  ON public.cart_items FOR INSERT
  WITH CHECK (public.is_verified_customer() AND auth.uid() = user_id AND quantity > 0);

DROP POLICY IF EXISTS "Users can update their own cart" ON public.cart_items;
CREATE POLICY "Users can update their own cart"
  ON public.cart_items FOR UPDATE
  USING (public.is_verified_customer() AND auth.uid() = user_id)
  WITH CHECK (public.is_verified_customer() AND auth.uid() = user_id AND quantity > 0);

DROP POLICY IF EXISTS "Users can remove from their own cart" ON public.cart_items;
CREATE POLICY "Users can remove from their own cart"
  ON public.cart_items FOR DELETE
  USING (public.is_verified_customer() AND auth.uid() = user_id);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own orders" ON public.orders;
CREATE POLICY "Users can view their own orders"
  ON public.orders FOR SELECT
  USING (public.is_verified_customer() AND auth.uid() = customer_id);
