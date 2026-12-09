"use client";
import React from 'react';
import { Product } from '../types';
import Link from 'next/link';
import { ArrowUpRight, Heart } from 'lucide-react';
import { useWishlist } from '@/providers/WishlistProvider';
import ProductImage from './ProductImage';

export default function ProductCard({ product }: { product: Product }) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const available = product.stock_quantity == null ? null : Math.max(0, product.stock_quantity - (product.reserved_quantity || 0));
  const outOfStock = available === 0;
  const lowStock = available != null && available > 0 && available <= 3;
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const stockLabel = outOfStock ? 'Out of stock' : lowStock ? `Only ${available} left` : available == null ? 'Available to order' : `In stock — ${available} available`;
  return <article className="group">
    <Link href={`/product/${product.id}`} className="block cursor-pointer">
      <div className="relative aspect-[3/4] overflow-hidden bg-[#eee9e1]">
        <ProductImage src={product.image_url} alt={`${product.name} - Handcrafted leather handbag in Nairobi`} sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw" foregroundClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#231f1b]/30 via-transparent to-transparent opacity-0 group-hover:opacity-100" />
        <button type="button" onClick={async (event) => { event.preventDefault(); event.stopPropagation(); await toggleWishlist(product); }} className={`absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center border backdrop-blur-sm ${isWishlisted(product.id) ? 'border-[#231f1b] bg-[#231f1b] text-white' : 'border-white/70 bg-[#fcfaf6]/85 text-[#231f1b]'}`} aria-label={isWishlisted(product.id) ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}><Heart className="h-4 w-4" fill={isWishlisted(product.id) ? 'currentColor' : 'none'} /></button>
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between opacity-0 group-hover:opacity-100"><span className="bg-[#fcfaf6] px-4 py-3 text-[9px] font-semibold uppercase tracking-[.22em] text-[#231f1b]">View piece</span><ArrowUpRight className="h-5 w-5 text-white" /></div>
      </div>
    </Link>
    <div className="flex min-h-[126px] items-start justify-between gap-4 border-b border-[#ded8cf] px-4 py-5 md:px-5">
      <div className="min-w-0"><Link href={`/product/${product.id}`} className="block truncate font-serif text-xl leading-tight text-[#231f1b] hover:text-[#a8644e]">{product.name}</Link><p className="mt-2 text-[10px] uppercase tracking-[.2em] text-[#817970]">{product.category}</p><p className={`mt-3 text-[10px] font-semibold uppercase tracking-[.12em] ${outOfStock ? 'text-[#a34f4f]' : lowStock ? 'text-[#a8644e]' : 'text-[#69766c]'}`} role="status">{stockLabel}</p>{variants.length > 1 && <div className="mt-3 flex items-center gap-1.5" aria-label={`${variants.length} colours available`}>{variants.map((variant) => <span key={variant.id} title={variant.name} className="h-3 w-3 border border-stone-400" style={{ backgroundColor: variant.color || '#b7aa9a' }} />)}<span className="ml-1 text-[9px] uppercase tracking-widest text-stone-500">{variants.length} colours</span></div>}</div>
      <span className="shrink-0 pt-1 text-sm font-semibold text-[#231f1b]">KES {Number(product.price).toLocaleString()}</span>
    </div>
  </article>;
}
