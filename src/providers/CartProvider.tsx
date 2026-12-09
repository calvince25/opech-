"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Product } from '../types';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthProvider';

type CartContextType = {
  cartItems: Product[];
  addToCart: (product: Product) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  refreshCartPrices: () => Promise<void>;
  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);
const LOCAL_GUEST_CART_KEY = 'mel_fashion_guest_cart';
const LEGACY_CART_KEY = 'mel_fashion_cart';

function availableStock(product: Product) {
  return product.stock_quantity == null
    ? null
    : Math.max(0, product.stock_quantity - (product.reserved_quantity || 0));
}

function quantitiesOf(items: Product[]) {
  return items.reduce<Record<string, number>>((counts, item) => {
    counts[item.id] = (counts[item.id] || 0) + 1;
    return counts;
  }, {});
}

function capItems(items: Product[]) {
  const output: Product[] = [];
  for (const item of items) {
    const limit = availableStock(item);
    const alreadyAdded = output.filter((candidate) => candidate.id === item.id).length;
    if (limit == null || alreadyAdded < limit) output.push(item);
  }
  return output;
}

function productsDiffer(current: Product[], latest: Product[]) {
  return current.length !== latest.length || current.some((item, index) => {
    const next = latest[index];
    return !next || item.id !== next.id || item.price !== next.price || item.name !== next.name ||
      item.image_url !== next.image_url || item.stock_quantity !== next.stock_quantity ||
      item.reserved_quantity !== next.reserved_quantity;
  });
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cartItems, setCartItems] = useState<Product[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const previousUserIdRef = useRef<string | null>(null);
  const cartItemsRef = useRef<Product[]>([]);

  useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);

  const refreshCartPrices = useCallback(async () => {
    const currentItems = cartItemsRef.current;
    const ids = [...new Set(currentItems.map((item) => item.id))];
    if (!ids.length) return;
    const { data, error } = await supabase.from('products').select('*').in('id', ids);
    if (error || !data) return;
    const byId = new Map(data.map((product) => [product.id, product as Product]));
    const latest = capItems(currentItems.map((item) => byId.get(item.id)).filter(Boolean) as Product[]);
    if (productsDiffer(currentItems, latest)) setCartItems(latest);
  }, []);

  useEffect(() => {
    const savedCart = window.localStorage.getItem(LOCAL_GUEST_CART_KEY) || window.localStorage.getItem(LEGACY_CART_KEY);
    if (savedCart) {
      try {
        const items = capItems(JSON.parse(savedCart));
        setCartItems(items);
        if (items.length) {
          const ids = [...new Set(items.map((item) => item.id))];
          supabase.from('products').select('*').in('id', ids).then(({ data }) => {
            if (!data) return;
            const byId = new Map(data.map((product) => [product.id, product as Product]));
            setCartItems((current) => capItems(current.map((item) => byId.get(item.id)).filter(Boolean) as Product[]));
          });
        }
      }
      catch {
        window.localStorage.removeItem(LOCAL_GUEST_CART_KEY);
        window.localStorage.removeItem(LEGACY_CART_KEY);
      }
    }
  }, []);

  useEffect(() => {
    const handleFocus = () => { void refreshCartPrices(); };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [refreshCartPrices]);

  useEffect(() => {
    if (!user?.id) {
      if (previousUserIdRef.current) setCartItems([]);
      previousUserIdRef.current = null;
      setHydratedUserId(null);
      return;
    }
    previousUserIdRef.current = user.id;

    let cancelled = false;
    const hydrateAccountCart = async () => {
      syncingRef.current = true;
      const localItems = (() => {
        try { return JSON.parse(window.localStorage.getItem(LOCAL_GUEST_CART_KEY) || window.localStorage.getItem(LEGACY_CART_KEY) || '[]') as Product[]; }
        catch { return []; }
      })();

      const { data: rows } = await supabase
        .from('cart_items')
        .select('product_id, quantity')
        .eq('user_id', user.id);
      const remoteQuantities = (rows || []).reduce<Record<string, number>>((counts, row) => {
        counts[row.product_id] = Number(row.quantity) || 0;
        return counts;
      }, {});
      const localQuantities = quantitiesOf(localItems);
      const ids = [...new Set([...Object.keys(remoteQuantities), ...Object.keys(localQuantities)])];

      if (ids.length === 0) {
        if (!cancelled) { setCartItems([]); setHydratedUserId(user.id); }
        syncingRef.current = false;
        return;
      }

      const { data: products } = await supabase.from('products').select('*').in('id', ids);
      const productMap = new Map((products || []).map((product) => [product.id, product as Product]));
      const merged: Product[] = [];
      for (const id of ids) {
        const product = productMap.get(id);
        if (!product) continue;
        const totalQuantity = (remoteQuantities[id] || 0) + (localQuantities[id] || 0);
        const limit = availableStock(product);
        const quantity = limit == null ? totalQuantity : Math.min(totalQuantity, limit);
        for (let index = 0; index < quantity; index += 1) merged.push(product);
      }

      if (!cancelled) {
        setCartItems(merged);
        setHydratedUserId(user.id);
        window.localStorage.removeItem(LOCAL_GUEST_CART_KEY);
        window.localStorage.removeItem(LEGACY_CART_KEY);
      }
      syncingRef.current = false;
    };
    hydrateAccountCart();
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) window.localStorage.setItem(LOCAL_GUEST_CART_KEY, JSON.stringify(cartItems));
    if (!user?.id || hydratedUserId !== user.id || syncingRef.current) return;
    const quantities = quantitiesOf(cartItems);
    const syncAccountCart = async () => {
      const rows = Object.entries(quantities).map(([product_id, quantity]) => ({ user_id: user.id, product_id, quantity }));
      if (rows.length) await supabase.from('cart_items').upsert(rows, { onConflict: 'user_id,product_id' });
      const existing = await supabase.from('cart_items').select('product_id').eq('user_id', user.id);
      const keep = new Set(Object.keys(quantities));
      const stale = (existing.data || []).map((row) => row.product_id).filter((id) => !keep.has(id));
      if (stale.length) await supabase.from('cart_items').delete().eq('user_id', user.id).in('product_id', stale);
    };
    syncAccountCart().catch((error) => console.error('Cart sync error:', error));
  }, [cartItems, user?.id, hydratedUserId]);

  const addToCart = (product: Product) => {
    const currentQuantity = cartItems.filter((item) => item.id === product.id).length;
    const limit = availableStock(product);
    if (limit != null && currentQuantity >= limit) {
      window.alert(limit === 0 ? 'This product is out of stock.' : `Only ${limit} unit${limit === 1 ? '' : 's'} available.`);
      return;
    }
    setCartItems((current) => [...current, product]);
    setIsCartOpen(true);
  };

  const removeFromCart = (index: number) => {
    setCartItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const clearCart = () => setCartItems([]);

  return (
    <CartContext.Provider value={{ cartItems, addToCart, removeFromCart, clearCart, refreshCartPrices, isCartOpen, setIsCartOpen }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
}
