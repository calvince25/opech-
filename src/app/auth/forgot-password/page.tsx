"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const startCooldown = () => {
    setCooldown(60);
    const timer = window.setInterval(() => {
      setCooldown((remaining) => {
        if (remaining <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
      if (resetError) throw resetError;
      // Keep this message identical for registered and unregistered addresses.
      setSent(true);
      startCooldown();
    } catch (err: any) {
      // Avoid exposing account existence through UI differences.
      console.error('Password reset request failed:', err);
      setSent(true);
      startCooldown();
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-6 bg-[#F5F2EB]">
      <section className="w-full max-w-md bg-white rounded-3xl border border-stone-100 shadow-sm p-8 md:p-10">
        <Link href="/auth" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-stone-500 hover:text-stone-900">
          <ArrowLeft className="w-4 h-4" /> Back to login
        </Link>
        <h1 className="text-4xl font-serif text-stone-950 mt-10">Reset your password</h1>
        <p className="text-stone-600 leading-relaxed mt-3">
          Enter your email and we will send instructions to reset your password. For your privacy, the same message appears whether or not an account exists.
        </p>

        {sent ? (
          <div className="mt-8 space-y-4">
            <p role="status" className="rounded-xl border-2 border-emerald-700 bg-emerald-50 px-4 py-4 text-sm font-semibold text-emerald-900">
              If an account matches that email, a secure reset link has been sent. Check your inbox and spam folder.
            </p>
            <button type="button" onClick={() => setSent(false)} disabled={cooldown > 0} className="w-full py-4 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50">
              {cooldown > 0 ? `Request another email in ${cooldown}s` : 'Request another email'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <label htmlFor="recovery-email" className="block text-sm font-bold text-stone-800">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" aria-hidden="true" />
              <input id="recovery-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" className="w-full h-14 pl-12 pr-4 rounded-xl border-2 border-stone-400 bg-white text-base text-stone-950 placeholder-stone-600 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20" />
            </div>
            {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
            <button type="submit" disabled={loading} className="w-full py-4 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Send Reset Link'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
