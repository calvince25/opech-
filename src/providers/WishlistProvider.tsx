"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Product } from '@/types';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthProvider';

const PENDING_WISHLIST_KEY = 'mels_pending_wishlist_product_id';
const PENDING_WISHLIST_REDIRECT_KEY = 'mels_pending_wishlist_redirect';

type WishlistContextValue = {
  wishlistIds: string[];
  wishlistCount: number;
  loading: boolean;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => Promise<boolean>;
  removeFromWishlist: (productId: string) => Promise<void>;
};

const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { user, isEmailVerified } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWishlist = async (userId: string) => {
    const { data, error } = await supabase
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (!error && data) setWishlistIds(data.map((row) => row.product_id));
    return !error;
  };

  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      if (!user?.id || !isEmailVerified) {
        setWishlistIds([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      await loadWishlist(user.id);
      const pendingProductId = window.localStorage.getItem(PENDING_WISHLIST_KEY);
      if (pendingProductId) {
        const { error } = await supabase.from('wishlist_items').upsert(
          { user_id: user.id, product_id: pendingProductId },
          { onConflict: 'user_id,product_id', ignoreDuplicates: true },
        );
        if (!error) window.localStorage.removeItem(PENDING_WISHLIST_KEY);
        await loadWishlist(user.id);
      }
      if (!cancelled) setLoading(false);
    };
    sync();
    return () => { cancelled = true; };
  }, [user?.id, isEmailVerified]);

  const toggleWishlist = async (product: Product) => {
    if (!user?.id || !isEmailVerified) {
      window.localStorage.setItem(PENDING_WISHLIST_KEY, product.id);
      window.localStorage.setItem(PENDING_WISHLIST_REDIRECT_KEY, pathname || '/shop');
      router.push(`/auth?redirect=${encodeURIComponent(pathname || '/shop')}`);
      return false;
    }

    const saved = wishlistIds.includes(product.id);
    if (saved) {
      await removeFromWishlist(product.id);
      return false;
    }

    const { error } = await supabase.from('wishlist_items').upsert(
      { user_id: user.id, product_id: product.id },
      { onConflict: 'user_id,product_id', ignoreDuplicates: true },
    );
    if (error) throw error;
    setWishlistIds((current) => current.includes(product.id) ? current : [product.id, ...current]);
    return true;
  };

  const removeFromWishlist = async (productId: string) => {
    if (!user?.id) return;
    const { error } = await supabase
      .from('wishlist_items')
      .delete()
      .eq('user_id', user.id)
      .eq('product_id', productId);
    if (error) throw error;
    setWishlistIds((current) => current.filter((id) => id !== productId));
  };

  const value = useMemo(() => ({
    wishlistIds,
    wishlistCount: wishlistIds.length,
    loading,
    isWishlisted: (productId: string) => wishlistIds.includes(productId),
    toggleWishlist,
    removeFromWishlist,
  }), [wishlistIds, loading, user?.id, isEmailVerified]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) throw new Error('useWishlist must be used within a WishlistProvider');
  return context;
}
