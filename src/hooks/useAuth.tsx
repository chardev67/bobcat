import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getUserPrefs, saveUserPrefs } from '../lib/preferences';
import type { TipoDolarPreferido } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  defaultTipoDolar: TipoDolarPreferido;
  setDefaultTipoDolar: (tipo: TipoDolarPreferido) => void;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [defaultTipoDolar, setDefaultTipoDolarState] = useState<TipoDolarPreferido>('blue');

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        const prefs = getUserPrefs(data.session?.user?.id);
        setDefaultTipoDolarState(prefs.defaultTipoDolar);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      const prefs = getUserPrefs(nextSession?.user?.id);
      setDefaultTipoDolarState(prefs.defaultTipoDolar);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const setDefaultTipoDolar = useCallback(
    (tipo: TipoDolarPreferido) => {
      setDefaultTipoDolarState(tipo);
      saveUserPrefs({ defaultTipoDolar: tipo }, session?.user?.id);
    },
    [session?.user?.id]
  );

  const signInWithGoogle = useCallback(async (): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured) {
      return {
        error: 'Falta configurar VITE_SUPABASE_ANON_KEY en .env.local.',
      };
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        defaultTipoDolar,
        setDefaultTipoDolar,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
