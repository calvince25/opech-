"use client";

import React from 'react';
import { Product } from '../types';
import { useCart } from '@/providers/CartProvider';
import Link from 'next/link';
import { ArrowUpRight, Heart } from 'lucide-react';
import { useWishlist } from '@/providers/WishlistProvider';
import ProductImage from './ProductImage';

interface ProductCardProps { product: Product; }

const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { addToCart, setIsCartOpen } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const availableStock = product.stock_quantity == null ? null : Math.max(0, product.stock_quantity - (product.reserved_quantity || 0));
  const outOfStock = availableStock === 0;
  const lowStock = availableStock != null && availableStock > 0 && availableStock <= 3;

  const handleCardClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!outOfStock) addToCart(product);
    setIsCartOpen(true);
  };

  const stockLabel = outOfStock ? 'Out of stock' : lowStock ? `Only ${availableStock} left` : availableStock == null ? 'Available to order' : `In stock — ${availableStock} available`;

  return (
    <article onClick={handleCardClick} className="group cursor-pointer">
      <div className="relative aspect-[3/4] overflow-hidden bg-[#eee9e1]">
        <ProductImage src={product.image_url} alt={`${product.name} - Handcrafted leather handbag in Nairobi`} sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw" foregroundClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#231f1b]/30 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <button type="button" onClick={async (event) => { event.preventDefault(); event.stopPropagation(); try { await toggleWishlist(product); } catch (error) { console.error('Wishlist update failed:', error); } }} className={`absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-sm transition-all ${isWishlisted(product.id) ? 'border-[#231f1b] bg-[#231f1b] text-white' : 'border-white/70 bg-[#fcfaf6]/85 text-[#231f1b] hover:bg-white'}`} aria-label={isWishlisted(product.id) ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}>
          <Heart className="h-4 w-4" fill={isWishlisted(product.id) ? 'currentColor' : 'none'} />
        </button>
        <div className="absolute bottom-4 left-4 right-4 flex translate-y-3 items-center justify-between opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">
          <span className="bg-[#fcfaf6] px-4 py-3 text-[9px] font-semibold uppercase tracking-[.22em] text-[#231f1b]">{outOfStock ? 'Unavailable' : 'Add to cart'}</span>
          <ArrowUpRight className="h-5 w-5 text-white" />
        </div>
      </div>
      <div className="flex min-h-[126px] items-start justify-between gap-4 border-b border-[#ded8cf] px-4 py-5 md:px-5">
        <div className="min-w-0">
          <Link href={`/product/${product.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-serif text-xl leading-tight text-[#231f1b] transition-colors hover:text-[#a8644e]">{product.name}</Link>
          <p className="mt-2 text-[10px] uppercase tracking-[.2em] text-[#817970]">{product.category}</p>
          <p className={`mt-3 text-[10px] font-semibold uppercase tracking-[.12em] ${outOfStock ? 'text-[#a34f4f]' : lowStock ? 'text-[#a8644e]' : 'text-[#69766c]'}`} role="status">{stockLabel}</p>
        </div>
        <span className="shrink-0 pt-1 text-sm font-semibold text-[#231f1b]">KES {product.price.toLocaleString()}</span>
      </div>
    </article>
  );
};

export default ProductCard;
