"use client";

import React from 'react';
import { Product } from '../types';
import { useRouter } from 'next/navigation';
import { ShoppingBag, X, Truck } from 'lucide-react';
import ProductImage from './ProductImage';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: Product[];
  onRemoveItem: (index: number) => void;
  onAddItem: (product: Product) => void;
  onCheckout: () => void;
}

const CartDrawer: React.FC<CartDrawerProps> = ({ isOpen, onClose, items, onRemoveItem, onAddItem }) => {
  const router = useRouter();
  const total = items.reduce((sum, item) => sum + item.price, 0);
  const quantities = items.reduce<Record<string, number>>((counts, item) => {
    const key = `${item.id}:${item.selectedVariant?.id || 'base'}`; counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
  const groupedItems = items.reduce<Array<{ item: Product; quantity: number; firstIndex: number }>>((groups, item, index) => {
    const existing = groups.find((group) => `${group.item.id}:${group.item.selectedVariant?.id || 'base'}` === `${item.id}:${item.selectedVariant?.id || 'base'}`);
    if (existing) existing.quantity += 1;
    else groups.push({ item, quantity: 1, firstIndex: index });
    return groups;
  }, []);
  const stockIssues = items.filter(item => {
    const source = item.selectedVariant || item; const available = source.stock_quantity == null ? null : Math.max(0, source.stock_quantity - (source.reserved_quantity || 0));
    return available != null && (available <= 0 || (quantities[`${item.id}:${item.selectedVariant?.id || 'base'}`] || 0) > available);
  });

  const handleCheckout = () => {
    onClose();
    router.push('/checkout');
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-[60] transition-opacity duration-500 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`fixed inset-y-0 right-0 w-full md:w-[480px] bg-[#F5F2EB] z-[70] shadow-2xl transform transition-transform duration-500 ease-in-out border-l border-stone-200 flex flex-col ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-stone-200">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-5 h-5 text-stone-700" />
            <h2 id="cart-drawer-title" className="text-lg font-serif text-stone-950 tracking-wide">
              Your Selection
              <span className="ml-2 text-sm font-bold uppercase tracking-widest text-stone-700">
                ({items.length})
              </span>
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-stone-200 text-stone-700 hover:text-stone-950 transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-stone-900/25"
            aria-label="Close shopping cart"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-8">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50 py-20">
              <ShoppingBag className="w-12 h-12 text-stone-300" />
              <p className="font-light text-stone-500 italic text-sm">
                Your cart is empty.
              </p>
              <button
                onClick={onClose}
                className="text-[10px] font-bold uppercase tracking-widest text-stone-900 border-b border-stone-900 pb-0.5 hover:opacity-60 transition-opacity"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            groupedItems.map(({ item, quantity, firstIndex }) => (
              <div key={`${item.id}:${item.selectedVariant?.id || 'base'}`} className="flex gap-5 group">
                <div className="relative w-20 h-24 bg-stone-100 flex-shrink-0 overflow-hidden rounded-lg">
                  <ProductImage
                    src={item.image_url}
                    alt={item.name}
                    sizes="80px"
                  />
                </div>
                <div className="flex-1 flex flex-col justify-between py-1">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="font-serif text-stone-900 text-sm leading-tight">{item.name}</h3>
                      <span className="text-sm font-bold text-stone-900 flex-shrink-0">
                        KES {item.price.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-stone-700 uppercase tracking-[0.16em] font-bold mt-2">{item.category}{item.selectedVariant ? ` · ${item.selectedVariant.name}` : ''}</p>
                    {(() => {
                      const source = item.selectedVariant || item; const available = source.stock_quantity == null ? null : Math.max(0, source.stock_quantity - (source.reserved_quantity || 0));
                      const remainingAfterCart = available == null ? null : Math.max(0, available - (quantities[`${item.id}:${item.selectedVariant?.id || 'base'}`] || 0));
                      const isOut = available === 0;
                      const isLow = available != null && available > 0 && remainingAfterCart != null && remainingAfterCart <= 3;
                      return (
                        <p className={`text-sm mt-2 font-bold ${isOut ? 'text-red-700' : isLow ? 'text-amber-800' : 'text-emerald-800'}`} role="status">
                          {available == null ? 'Availability confirmed at checkout' : isOut ? 'Out of Stock' : isLow ? `Only ${remainingAfterCart} left after cart` : `${remainingAfterCart} available after cart`}
                        </p>
                      );
                    })()}
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => onRemoveItem(firstIndex)} className="w-11 h-11 rounded-full border-2 border-stone-500 bg-white text-stone-950 text-xl leading-none hover:bg-stone-900 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-stone-900/25" aria-label={`Decrease quantity of ${item.name}`}>−</button>
                    <span className="min-w-8 text-center text-base font-bold text-stone-950" aria-label={`${quantity} in cart`}>{quantity}</span>
                    <button onClick={() => onAddItem(item)} disabled={(item.selectedVariant || item).stock_quantity != null && (quantities[`${item.id}:${item.selectedVariant?.id || 'base'}`] || 0) >= Math.max(0, ((item.selectedVariant || item).stock_quantity || 0) - ((item.selectedVariant || item).reserved_quantity || 0))} className="w-11 h-11 rounded-full border-2 border-stone-500 bg-white text-stone-950 text-xl leading-none hover:bg-stone-900 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-stone-900/25" aria-label={`Increase quantity of ${item.name}`}>+</button>
                    <button onClick={() => onRemoveItem(firstIndex)} className="ml-auto min-h-11 px-3 text-sm font-bold uppercase tracking-widest text-stone-800 underline underline-offset-4 hover:text-red-700 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-700/25" aria-label={`Remove one ${item.name} from cart`}>Remove</button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-8 py-6 border-t border-stone-200 bg-white/60 backdrop-blur-sm space-y-4">
            {/* Subtotal row */}
            <div className="flex justify-between items-center">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-stone-400 block">
                  Subtotal
                </span>
                <div className="flex items-center gap-1 mt-0.5 text-[10px] text-stone-400">
                  <Truck className="w-3 h-3" />
                  <span className="italic">Delivery fee not included</span>
                </div>
              </div>
              <span className="text-2xl font-serif text-stone-900">
                KES {total.toLocaleString()}
              </span>
            </div>

            {/* Exclusive of delivery note */}
            <p className="text-[10px] text-center text-stone-400 italic border border-stone-200 rounded-xl py-2 px-4 bg-stone-50">
              💡 Prices shown are <strong>exclusive of delivery</strong>. Delivery fee confirmed at dispatch.
            </p>

            {stockIssues.length > 0 && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-xl py-3 px-4">
                Adjust your cart before checkout: one or more products are out of stock or exceed the latest available quantity.
              </p>
            )}

            <button
              onClick={handleCheckout}
              disabled={stockIssues.length > 0}
              className="w-full py-5 bg-stone-950 text-stone-50 uppercase tracking-[0.3em] text-[10px] font-bold hover:bg-stone-800 active:scale-[0.98] transition-all shadow-xl rounded-full disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Proceed to Checkout →
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default CartDrawer;
