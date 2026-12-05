"use client";

import React from 'react';
import Image from 'next/image';
import { Product } from '../types';
import { useCart } from '@/providers/CartProvider';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { useWishlist } from '@/providers/WishlistProvider';

interface ProductCardProps {
  product: Product;
}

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

  return (
    <div onClick={handleCardClick} className="group flex flex-col gap-4 cursor-pointer no-underline">
      <div className="relative w-full aspect-square overflow-hidden bg-[#EBE7DE]">
        <Image 
          src={product.image_url} 
          alt={`${product.name} - Handcrafted Leather Handbag in Nairobi`} 
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover transition-transform duration-1000 ease-in-out group-hover:scale-110 sepia-[0.1]"
          loading="lazy"
        />

        <button
          type="button"
          onClick={async (event) => {
            event.preventDefault();
            event.stopPropagation();
            try { await toggleWishlist(product); }
            catch (error) { console.error('Wishlist update failed:', error); }
          }}
          className={`absolute top-4 right-4 z-20 w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-sm transition-all shadow-sm ${isWishlisted(product.id) ? 'bg-stone-900 text-white' : 'bg-white/85 text-stone-700 hover:bg-white'}`}
          aria-label={isWishlisted(product.id) ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        >
          <Heart className="w-4 h-4" fill={isWishlisted(product.id) ? 'currentColor' : 'none'} />
        </button>
        
        {/* Hover overlay with Add To Cart */}
        <div className="absolute inset-0 bg-[#2C2A26]/0 group-hover:bg-[#2C2A26]/10 transition-colors duration-500 flex items-center justify-center">
            <div className="opacity-0 group-hover:opacity-100 transition-all duration-500 translate-y-4 group-hover:translate-y-0">
                <span className="bg-stone-900 text-white shadow-2xl px-8 py-4 rounded-full text-xs uppercase tracking-widest font-bold">
                    {outOfStock ? 'Out of Stock' : 'Add to Cart'}
                </span>
            </div>
        </div>
      </div>
      
      <div className="text-center">
        <Link
          href={`/product/${product.id}`}
          onClick={(e) => e.stopPropagation()}
          className="text-2xl font-serif font-medium text-stone-900 mb-1 hover:text-stone-500 transition-colors cursor-pointer inline-block"
        >
          {product.name}
        </Link>
        <p className="text-sm font-light text-stone-500 mb-3 tracking-wide">{product.category}</p>
        <span className="text-sm font-medium text-stone-900 block">KES {product.price.toLocaleString()}</span>
        {availableStock != null && (
          <span className={`inline-flex items-center justify-center min-h-8 px-3 rounded-full text-xs font-bold uppercase tracking-widest block mt-3 ${outOfStock ? 'bg-red-100 text-red-800' : lowStock ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`} role="status">
            {outOfStock ? 'Out of Stock' : lowStock ? `Only ${availableStock} Left` : 'In Stock'}
          </span>
        )}
      </div>
    </div>
  );
};

export default ProductCard;
