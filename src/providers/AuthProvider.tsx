"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { Profile } from '../types';

interface AuthContextType {
  user: any;
  profile: Profile | null;
  loading: boolean;
  isAdmin: boolean;
  isEmailVerified: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef<any>(null);
  const profileRef = useRef<Profile | null>(null);

  const ensureProfile = useCallback(async (authUser: any) => {
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingProfile) {
      profileRef.current = existingProfile;
      setProfile(existingProfile);
      return;
    }

    // Only verified users reach this path. Preserve the existing first-user
    // admin behavior for installations that already use it.
    const { count } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });
    const isFirstUser = count === 0;
    const { data: createdProfile } = await supabase
      .from('profiles')
      .insert({
        id: authUser.id,
        email: authUser.email,
        role: isFirstUser ? 'admin' : 'client',
        is_approved: isFirstUser,
      })
      .select('*')
      .single();

    if (createdProfile) {
      profileRef.current = createdProfile;
      setProfile(createdProfile);
    }
  }, []);

  const handleSession = useCallback(async (session: any) => {
    const nextUser = session?.user ?? null;
    const sameUser = userRef.current?.id === nextUser?.id;
    userRef.current = nextUser;
    setUser(nextUser);
    if (!nextUser) {
      profileRef.current = null;
      setProfile(null);
    }

    if (nextUser?.email_confirmed_at && (!sameUser || !profileRef.current)) {
      await ensureProfile(nextUser);
    }
    setLoading(false);
  }, [ensureProfile]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) void handleSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) void handleSession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [handleSession]);

  const isEmailVerified = Boolean(user?.email_confirmed_at);
  const isAdmin = isEmailVerified && profile?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin, isEmailVerified }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
