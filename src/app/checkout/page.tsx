"use client";

import React, { useEffect, useRef, useState } from 'react';
import { useCart } from '@/providers/CartProvider';
import { useAuth } from '@/providers/AuthProvider';
import { Loader2, CheckCircle2, ShieldCheck, Truck, ChevronLeft, Package } from 'lucide-react';
import GoogleReviewCTA from '@/components/GoogleReviewCTA';
import ProductImage from '@/components/ProductImage';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function CheckoutPage() {
  const { cartItems, clearCart, refreshCartPrices } = useCart();
  const { user } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [successItems, setSuccessItems] = useState<typeof cartItems>([]);
  const [successSubtotal, setSuccessSubtotal] = useState(0);
  const processedPaymentRef = useRef(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: user?.email || '',
    phone: '',
    address: '',
    city: 'Nairobi',
  });

  useEffect(() => {
    void refreshCartPrices();
  }, [refreshCartPrices]);

  const subtotal = cartItems.reduce((sum, item) => sum + item.price, 0);
  const quantities = cartItems.reduce<Record<string, number>>((counts, item) => {
    const key = `${item.id}:${item.selectedVariant?.id || 'base'}`; counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const payment = searchParams.get('payment');
    if (payment === 'success') {
      if (processedPaymentRef.current) return;
      processedPaymentRef.current = true;
      setOrderId(searchParams.get('order') || '');
      setSuccessItems(cartItems);
      setSuccessSubtotal(subtotal);
      setOrderSuccess(true);
      clearCart();
      router.replace('/checkout');
    } else if (payment === 'failed') {
      alert('Payment was not completed. Your order was not confirmed. Please try again.');
      router.replace('/checkout');
    }
  }, [cartItems, clearCart, router, subtotal]);

  const setField = (key: keyof typeof form, val: string) => {
    setFormError('');
    setForm(prev => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.phone || form.phone.trim().length < 9) {
      setFormError('Please enter a valid phone number with at least 9 digits.');
      return;
    }

    setLoading(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/payments/paystack/initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          customer: form,
          items: Object.entries(quantities).map(([key, quantity]) => { const [id, variant_id] = key.split(':'); return { id, variant_id: variant_id === 'base' ? undefined : variant_id, quantity }; }),
        }),
      });
      const paymentData = await res.json();
      if (!res.ok || !paymentData.authorization_url) {
        throw new Error(paymentData.message || 'Unable to start Paystack payment.');
      }

      window.localStorage.setItem('mels_pending_paystack_reference', paymentData.reference);
      window.location.assign(paymentData.authorization_url);
    } catch (err: any) {
      console.error('Checkout Error:', err);
      setFormError('Something went wrong: ' + (err.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  /* ─── Empty Cart ─── */
  if (cartItems.length === 0 && !orderSuccess) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F2EB] px-6 text-center gap-8">
        <div className="w-20 h-20 rounded-full bg-stone-100 flex items-center justify-center">
          <Package className="w-10 h-10 text-stone-300" />
        </div>
        <h1 className="text-3xl font-serif text-stone-900">Your cart is empty.</h1>
        <p className="text-stone-500 font-light max-w-xs">
          Browse our handcrafted collection and add pieces you love.
        </p>
        <button
          onClick={() => router.push('/shop')}
          className="px-12 py-5 bg-stone-900 text-white text-[10px] font-bold uppercase tracking-[0.3em] hover:bg-stone-800 transition-all shadow-xl rounded-full"
        >
          Shop the Collection
        </button>
      </div>
    );
  }

  /* ─── Success Screen ─── */
  if (orderSuccess) {
    return (
      <div className="min-h-screen bg-[#F5F2EB] px-6 pt-32 pb-24">
        <div className="max-w-xl mx-auto space-y-10">
          <div className="text-center space-y-6">
            <div className="flex justify-center">
              <div className="w-28 h-28 bg-green-50 rounded-full flex items-center justify-center shadow-lg">
                <CheckCircle2 className="w-14 h-14 text-green-500" />
              </div>
            </div>
            <div className="space-y-4">
              <h1 className="text-5xl font-serif text-stone-900">Order Placed!</h1>
              <p className="text-stone-500 font-light leading-relaxed">
                Thank you, <strong>{form.firstName}</strong>! Your order has been received. We'll reach out to{' '}
                <strong>{form.phone}</strong> shortly to confirm delivery details.
              </p>
              {form.email && (
                <p className="text-stone-400 text-sm italic">
                  A confirmation will also be sent to {form.email}.
                </p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-stone-100 text-left space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-3">Order Summary</p>
            {orderId && <p className="text-sm font-semibold text-stone-900 mb-3">Order number: {orderId}</p>}
            {successItems.map((item, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-stone-700">{item.name}</span>
                <span className="font-bold text-stone-900">KES {item.price.toLocaleString()}</span>
              </div>
            ))}
            <div className="border-t border-stone-100 pt-3 mt-3 flex justify-between font-serif text-base">
              <span>Subtotal</span>
              <span>KES {successSubtotal.toLocaleString()}</span>
            </div>
            <p className="text-[10px] text-stone-400 italic text-center pt-1">
              Delivery fee to be confirmed at dispatch
            </p>
          </div>

          {/* Google Review CTA — shown after every successful order */}
          <GoogleReviewCTA />

          <button
            onClick={() => router.push('/')}
            className="w-full py-5 bg-stone-900 text-white rounded-full text-[10px] font-bold uppercase tracking-[0.3em] hover:bg-stone-800 transition-all shadow-xl"
          >
            Continue Shopping →
          </button>
        </div>
      </div>
    );
  }

  /* ─── Main Checkout ─── */
  return (
    <div className="min-h-screen pt-28 pb-24 px-6 md:px-12 bg-[#F5F2EB]">
      <div className="max-w-[1400px] mx-auto">
        {/* Back link */}
        <button
          onClick={() => router.back()}
          className="group flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-stone-400 hover:text-stone-900 transition-colors mb-12"
        >
          <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back to Cart
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 xl:gap-20">

          {/* ─── Left: Delivery Form ─── */}
          <div className="lg:col-span-7">
            <div className="mb-10">
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-stone-400 mb-2">Step 1 of 1</p>
              <h1 className="text-4xl font-serif text-stone-900">Delivery Details</h1>
            </div>

            <form onSubmit={handleSubmit} className="space-y-10" aria-labelledby="delivery-details-heading">
              {/* Contact */}
              <div className="space-y-6">
                <h2 id="delivery-details-heading" className="text-base font-bold uppercase tracking-widest text-stone-800 pb-3 border-b-2 border-stone-300">
                  Contact Information
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label htmlFor="checkout-first-name" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                      First Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-first-name"
                      required
                      aria-required="true"
                      type="text"
                      value={form.firstName}
                      onChange={e => setField('firstName', e.target.value)}
                      placeholder="e.g. Amina"
                      className="w-full h-14 px-4 bg-white/80 border-2 border-stone-400 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="checkout-last-name" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                      Last Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-last-name"
                      required
                      aria-required="true"
                      type="text"
                      value={form.lastName}
                      onChange={e => setField('lastName', e.target.value)}
                      placeholder="e.g. Wanjiku"
                      className="w-full h-14 px-4 bg-white/80 border-2 border-stone-400 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="checkout-email" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                    Email Address <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="checkout-email"
                    required
                    aria-required="true"
                    type="email"
                    value={form.email}
                    onChange={e => setField('email', e.target.value)}
                    placeholder="amina@example.com"
                    className="w-full h-14 px-4 bg-white/80 border-2 border-stone-400 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="checkout-phone" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                      Phone Number <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="checkout-phone"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(formError)}
                    aria-describedby="checkout-phone-help checkout-form-error"
                    type="tel"
                    value={form.phone}
                    onChange={e => setField('phone', e.target.value)}
                    placeholder="07XX XXX XXX"
                    className={`w-full h-14 px-4 bg-white/80 border-2 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors font-bold tracking-widest ${formError ? 'border-red-700 ring-2 ring-red-700/20' : 'border-stone-400'}`}
                  />
                  <p id="checkout-phone-help" className="text-sm text-stone-700 leading-relaxed">
                    You will complete payment securely on Paystack using the payment methods available for your account.
                  </p>
                </div>
              </div>

              {/* Delivery Address */}
              <div className="space-y-6">
                <h2 className="text-base font-bold uppercase tracking-widest text-stone-800 pb-3 border-b-2 border-stone-300">
                  Delivery Address
                </h2>
                <div className="space-y-2">
                  <label htmlFor="checkout-address" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                    Street / Estate / Building <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="checkout-address"
                    required
                    aria-required="true"
                    type="text"
                    value={form.address}
                    onChange={e => setField('address', e.target.value)}
                    placeholder="e.g. Westlands, Mpaka Road, ABC Apartments"
                    className="w-full h-14 px-4 bg-white/80 border-2 border-stone-400 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="checkout-city" className="text-sm font-bold uppercase tracking-widest text-stone-800">
                    City <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="checkout-city"
                    required
                    aria-required="true"
                    type="text"
                    value={form.city}
                    onChange={e => setField('city', e.target.value)}
                    placeholder="Nairobi"
                    className="w-full h-14 px-4 bg-white/80 border-2 border-stone-400 rounded-lg py-3 text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20 transition-colors"
                  />
                </div>
              </div>

              {/* Delivery note */}
              <div className="flex items-start gap-4 bg-amber-50 border border-amber-200 rounded-2xl px-6 py-5">
                <Truck className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-amber-700 mb-1">
                    Delivery Fee Not Included
                  </p>
                  <p className="text-xs text-amber-600 font-light leading-relaxed">
                    The prices shown are <strong>exclusive of delivery</strong>. Our team will contact you with the delivery fee before dispatch.
                  </p>
                </div>
              </div>

              {formError && (
                <p id="checkout-form-error" role="alert" className="rounded-lg border-2 border-red-700 bg-red-50 px-4 py-3 text-base font-semibold text-red-900">
                  {formError}
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-6 bg-stone-950 text-white rounded-2xl text-[10px] font-bold uppercase tracking-[0.3em] hover:bg-stone-800 active:scale-[0.98] transition-all shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-4"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Placing Order...
                  </>
                ) : (
                  <>
                    Continue to Secure Payment
                    <span className="opacity-50 w-4 h-px bg-white" />
                    KES {subtotal.toLocaleString()}
                  </>
                )}
              </button>
            </form>
          </div>

          {/* ─── Right: Order Summary ─── */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl p-8 md:p-10 sticky top-28 border border-stone-100 shadow-sm">
              <h2 className="text-xl font-serif text-stone-900 mb-8">
                Order Preview
              </h2>

              {/* Items */}
              <div className="space-y-6 mb-8">
                {cartItems.map((item, i) => (
                  <div key={i} className="flex gap-5">
                    <div className="w-18 h-20 flex-shrink-0 rounded-xl overflow-hidden bg-stone-50 border border-stone-100 relative"
                         style={{ width: '72px', height: '80px' }}>
                      <ProductImage
                        src={item.image_url}
                        alt={item.name}
                      />
                      <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-stone-900 text-white text-[9px] font-bold flex items-center justify-center rounded-full border-2 border-white">
                        {quantities[`${item.id}:${item.selectedVariant?.id || 'base'}`] || 1}
                      </span>
                    </div>
                    <div className="flex-1 flex flex-col justify-center">
                      <h3 className="text-sm font-bold text-stone-900 mb-0.5 leading-tight">{item.name}{item.selectedVariant ? ` · ${item.selectedVariant.name}` : ''}</h3>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-stone-400">{item.category}</p>
                    </div>
                    <div className="flex flex-col justify-center items-end">
                      <span className="text-sm font-bold text-stone-900">
                        KES {(item.price * (quantities[`${item.id}:${item.selectedVariant?.id || 'base'}`] || 1)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="border-t border-stone-100 pt-6 space-y-3">
                <div className="flex justify-between items-center text-sm text-stone-500">
                  <span>Subtotal ({cartItems.length} item{cartItems.length !== 1 ? 's' : ''})</span>
                  <span className="font-bold text-stone-900">KES {subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center text-sm text-stone-500">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-stone-300" />
                    <span>Delivery</span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest bg-amber-50 text-amber-700 px-3 py-1 rounded-full">
                    Exclusive
                  </span>
                </div>
                <div className="flex justify-between items-center pt-4 mt-2 border-t border-stone-100">
                  <span className="text-lg font-serif text-stone-900">Total Due</span>
                  <div className="text-right">
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-bold text-stone-400">KES</span>
                      <span className="text-3xl font-serif text-stone-900">{subtotal.toLocaleString()}</span>
                    </div>
                    <p className="text-[9px] text-stone-400 italic">+ delivery (confirmed later)</p>
                  </div>
                </div>
              </div>

              {/* Security badge */}
              <div className="mt-8 flex items-start gap-4 bg-stone-50 rounded-2xl p-5">
                <ShieldCheck className="w-5 h-5 text-stone-700 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-stone-700">Secure Checkout</p>
                  <p className="text-[10px] text-stone-400 font-light mt-0.5 leading-relaxed">
                    Your data is encrypted. We never store your payment details.
                  </p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
