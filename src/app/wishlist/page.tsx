"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, Loader2, ShoppingBag, Trash2 } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';
import { useWishlist } from '@/providers/WishlistProvider';
import { useCart } from '@/providers/CartProvider';
import { supabase } from '@/lib/supabase';
import { Product } from '@/types';
import ProductCard from '@/components/ProductCard';

export default function WishlistPage() {
  const { user, loading: authLoading } = useAuth();
  const { wishlistIds, loading: wishlistLoading, removeFromWishlist } = useWishlist();
  const { addToCart } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) window.location.href = '/auth?redirect=/wishlist';
  }, [authLoading, user]);

  useEffect(() => {
    let cancelled = false;
    const loadProducts = async () => {
      if (!wishlistIds.length) {
        setProducts([]);
        setLoadingProducts(false);
        return;
      }
      setLoadingProducts(true);
      const { data } = await supabase.from('products').select('*').in('id', wishlistIds);
      if (!cancelled) {
        const byId = new Map((data || []).map((product) => [product.id, product as Product]));
        setProducts(wishlistIds.map((id) => byId.get(id)).filter(Boolean) as Product[]);
        setLoadingProducts(false);
      }
    };
    loadProducts();
    return () => { cancelled = true; };
  }, [wishlistIds]);

  if (authLoading || wishlistLoading || loadingProducts) {
    return <div className="min-h-screen bg-[#F5F2EB] pt-32 flex items-center justify-center"><Loader2 className="w-7 h-7 animate-spin text-stone-700" /></div>;
  }

  return (
    <div className="min-h-screen bg-[#F5F2EB] pt-32 pb-24 px-6 md:px-12">
      <div className="max-w-[1600px] mx-auto">
        <div className="flex items-end justify-between gap-6 mb-14 flex-wrap">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-stone-400">Your saved collection</span>
            <h1 className="text-5xl font-serif text-stone-900 mt-3">My Wishlist</h1>
            <p className="text-stone-500 font-light mt-3">{products.length} saved product{products.length === 1 ? '' : 's'}</p>
          </div>
          <Link href="/shop" className="text-[10px] font-bold uppercase tracking-widest border-b border-stone-900 pb-1 text-stone-900">Continue Shopping →</Link>
        </div>

        {products.length === 0 ? (
          <div className="bg-white rounded-3xl border border-stone-100 p-16 text-center max-w-xl mx-auto">
            <Heart className="w-10 h-10 text-stone-300 mx-auto mb-5" />
            <h2 className="font-serif text-2xl text-stone-900">Your wishlist is waiting.</h2>
            <p className="text-sm text-stone-500 font-light mt-3">Save pieces you love and return to them whenever you are ready.</p>
            <Link href="/shop" className="inline-flex items-center gap-2 mt-8 px-7 py-4 bg-stone-900 text-white rounded-full text-[10px] font-bold uppercase tracking-widest"><ShoppingBag className="w-4 h-4" /> Browse Collection</Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-14">
            {products.map((product) => {
              const available = product.stock_quantity == null ? null : Math.max(0, product.stock_quantity - (product.reserved_quantity || 0));
              return (
                <div key={product.id} className="relative">
                  <ProductCard product={product} />
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      disabled={available === 0}
                      className="flex-1 py-3 rounded-full bg-stone-900 text-white text-[10px] font-bold uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {available === 0 ? 'Out of Stock' : 'Add to Cart'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromWishlist(product.id)}
                      className="w-11 h-11 rounded-full border border-stone-200 bg-white flex items-center justify-center text-stone-500 hover:text-red-600 transition-colors"
                      aria-label={`Remove ${product.name} from wishlist`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
