"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Loader2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [validRecovery, setValidRecovery] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const hasRecoveryToken = () => {
      const hash = window.location.hash;
      const query = new URLSearchParams(window.location.search);
      return hash.includes('type=recovery') || query.has('code');
    };

    const checkRecoverySession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (active && session && hasRecoveryToken()) setValidRecovery(true);
      if (active) setChecking(false);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session && active) {
        setValidRecovery(true);
        setChecking(false);
      }
    });
    void checkRecoverySession();
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await supabase.auth.signOut();
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'This reset link is invalid or has expired. Request a new link and try again.');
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

        {checking ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-7 h-7 animate-spin text-stone-700" /></div>
        ) : success ? (
          <div className="mt-10 space-y-5 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
            <h1 className="text-3xl font-serif text-stone-950">Password updated</h1>
            <p className="text-stone-600 leading-relaxed">Your password was changed securely. Sign in with your new password.</p>
            <Link href="/auth" className="block w-full py-4 rounded-xl bg-stone-900 text-white text-sm font-bold">Return to login</Link>
          </div>
        ) : !validRecovery ? (
          <div className="mt-10 space-y-5">
            <h1 className="text-3xl font-serif text-stone-950">Reset link unavailable</h1>
            <p className="text-stone-600 leading-relaxed">This link may have expired, already been used, or is invalid. Request another secure reset link to continue.</p>
            <Link href="/auth/forgot-password" className="block text-center w-full py-4 rounded-xl bg-stone-900 text-white text-sm font-bold">Request a new reset link</Link>
          </div>
        ) : (
          <>
            <h1 className="text-4xl font-serif text-stone-950 mt-10">Choose a new password</h1>
            <p className="text-stone-600 leading-relaxed mt-3">Use at least 8 characters, then confirm the password below.</p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <label htmlFor="new-password" className="block text-sm font-bold text-stone-800">New Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" aria-hidden="true" />
                <input id="new-password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full h-14 pl-12 pr-4 rounded-xl border-2 border-stone-400 bg-white text-base text-stone-950 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20" />
              </div>
              <label htmlFor="confirm-password" className="block text-sm font-bold text-stone-800">Confirm New Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-500" aria-hidden="true" />
                <input id="confirm-password" type="password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="w-full h-14 pl-12 pr-4 rounded-xl border-2 border-stone-400 bg-white text-base text-stone-950 outline-none focus:border-stone-950 focus:ring-4 focus:ring-stone-900/20" />
              </div>
              {error && <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900">{error}</p>}
              <button type="submit" disabled={loading} className="w-full py-4 rounded-xl bg-stone-900 text-white text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Update Password'}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
