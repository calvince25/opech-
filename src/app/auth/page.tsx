"use client";

import React from 'react';
import Auth from '@/components/Auth';
import { useRouter } from 'next/navigation';

export default function AuthPage() {
  const router = useRouter();

  const handleSuccess = () => {
    const redirect = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('redirect')
      : null;
    router.push(redirect || '/');
  };

  return <Auth onSuccess={handleSuccess} />;
}
