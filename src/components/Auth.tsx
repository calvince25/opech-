"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { motion } from 'motion/react';
import { Mail, Lock, Loader2, RefreshCw } from 'lucide-react';

interface AuthProps {
  onSuccess: () => void;
}

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  'guerrillamail.com',
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'yopmail.com',
]);

function isDisposableEmail(email: string) {
  const domain = email.trim().toLowerCase().split('@')[1];
  return Boolean(domain && DISPOSABLE_EMAIL_DOMAINS.has(domain));
}

export default function Auth({ onSuccess }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationPending, setVerificationPending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('verified') === '1') {
      setNotice('Your email has been verified. You can now sign in securely.');
    } else if (params.get('verification') === 'required') {
      setNotice('Please verify your email address before accessing account features.');
    }
  }, []);

  const startResendCooldown = () => {
    setResendCooldown(60);
    const timer = window.setInterval(() => {
      setResendCooldown((remaining) => {
        if (remaining <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);
  };

  const resendVerification = async () => {
    if (!email || resendCooldown > 0) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/auth?verified=1` },
      });
      if (resendError) throw resendError;
      setNotice('If this email can receive verification messages, a new link has been sent. Check your inbox and spam folder.');
      startResendCooldown();
    } catch (err: any) {
      setError(err.message || 'We could not resend the verification email. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!isLogin && isDisposableEmail(normalizedEmail)) {
        throw new Error('Please use a permanent email address so we can protect your account and orders.');
      }

      if (isLogin) {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (signInError) throw signInError;
        if (!data.user?.email_confirmed_at) {
          await supabase.auth.signOut();
          setVerificationPending(true);
          setNotice('Please verify your email address before signing in.');
          return;
        }
        onSuccess();
      } else {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth?verified=1`,
          },
        });
        if (signUpError) throw signUpError;

        // Profile creation is completed after the verified user signs in. This
        // works whether Supabase confirmation is enabled or not and preserves
        // existing profiles and roles.
        if (signUpData.user) {
          setEmail(normalizedEmail);
          setVerificationPending(true);
          setNotice('Your account was created. Check your email and click the verification link before signing in.');
        }
      }
    } catch (err: any) {
      console.error('Auth handler error:', err);
      if (isLogin && (err?.code === 'email_not_confirmed' || /email.*confirm|confirm.*email|not confirmed/i.test(err?.message || ''))) {
        setVerificationPending(true);
        setNotice('Please verify your email address before signing in.');
        return;
      }
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center px-6 relative"
      style={{
        backgroundImage: 'url("https://images.unsplash.com/photo-1548036328-c9fa89d128fa?q=80&w=2000&auto=format&fit=crop")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="max-w-md w-full p-10 rounded-sm relative z-10 bg-white/10 backdrop-blur-lg border border-white/20 shadow-2xl"
      >
        <div className="text-center mb-10">
          <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">
            {verificationPending ? 'Check Your Email.' : isLogin ? 'Welcome Back.' : 'Create Account.'}
          </h2>
          <p className="text-white/70 text-sm">
            {verificationPending
              ? 'Verify your email to continue securely.'
              : isLogin
                ? 'Sign in to access your Mel\'s Fashion dashboard'
                : 'Join our community of elegance'}
          </p>
        </div>

        {verificationPending ? (
          <div className="space-y-5 text-center">
            <div className="rounded-sm border border-white/20 bg-black/20 p-4 text-sm leading-relaxed text-white/85">
              {notice || 'A verification link has been sent to your email address.'}
            </div>
            {error && <p role="alert" className="text-red-200 text-xs bg-red-900/50 p-3 rounded-sm border border-red-500/30">{error}</p>}
            <button
              type="button"
              onClick={resendVerification}
              disabled={loading || resendCooldown > 0}
              className="w-full py-3 bg-white text-black rounded-sm font-semibold flex items-center justify-center gap-2 hover:bg-gray-100 transition-all disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              {resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : 'Resend Verification Email'}
            </button>
            <button
              type="button"
              onClick={() => { setVerificationPending(false); setNotice(null); setError(null); setIsLogin(true); }}
              className="text-sm text-white/70 hover:text-white transition-colors"
            >
              Return to login
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleAuth} className="space-y-6">
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="text-xs font-semibold text-white/80">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" aria-hidden="true" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-black/20 border border-white/10 rounded-sm text-white focus:ring-1 focus:ring-white/50 focus:border-white/50 transition-all outline-none"
                    placeholder="you@email.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="text-xs font-semibold text-white/80">Password</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/50" aria-hidden="true" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={isLogin ? undefined : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-black/20 border border-white/10 rounded-sm text-white focus:ring-1 focus:ring-white/50 focus:border-white/50 transition-all outline-none"
                    placeholder="At least 8 characters"
                  />
                </div>
                {isLogin && (
                  <div className="text-right pt-1">
                    <Link href="/auth/forgot-password" className="text-xs text-white/75 hover:text-white underline underline-offset-4">Forgot Password?</Link>
                  </div>
                )}
              </div>

              {notice && <p role="status" className="text-green-100 text-xs bg-green-950/40 p-3 rounded-sm border border-green-300/30">{notice}</p>}
              {error && <p role="alert" className="text-red-200 text-xs bg-red-900/50 p-3 rounded-sm border border-red-500/30">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 mt-4 bg-white text-black rounded-sm font-semibold flex items-center justify-center gap-2 hover:bg-gray-100 transition-all disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : isLogin ? 'Log In' : 'Register'}
              </button>
            </form>

            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => { setIsLogin(!isLogin); setError(null); setNotice(null); }}
                className="text-sm text-white/60 hover:text-white transition-colors"
              >
                {isLogin ? 'Need an account? Register' : 'Already have an account? Log In'}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
