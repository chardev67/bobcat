import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { CotizacionDolar, TipoDolar } from '../types/database';
import { useAuth } from './useAuth';

interface DolarContextValue {
  latestByTipo: Partial<Record<TipoDolar, CotizacionDolar>>;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  refreshLatest: () => Promise<void>;
  syncFromApi: () => Promise<{ ok: boolean; message: string }>;
  getRateForDate: (fechaISO: string, tipo: TipoDolar) => Promise<CotizacionDolar | null>;
}

const DolarContext = createContext<DolarContextValue | null>(null);

export function DolarProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [latestByTipo, setLatestByTipo] = useState<Partial<Record<TipoDolar, CotizacionDolar>>>({});
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLatest = useCallback(async () => {
    if (!isSupabaseConfigured || !user) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: dbErr } = await supabase
        .from('cotizaciones_dolar')
        .select('*')
        .order('fecha', { ascending: false })
        .limit(60);

      if (dbErr) throw dbErr;

      const map: Partial<Record<TipoDolar, CotizacionDolar>> = {};
      for (const row of (data ?? []) as CotizacionDolar[]) {
        if (!map[row.tipo_dolar]) {
          map[row.tipo_dolar] = row;
        }
      }
      setLatestByTipo(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la cotización del dólar.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLatestByTipo({});
      return;
    }
    void refreshLatest();
  }, [authLoading, user, refreshLatest]);

  const syncFromApi = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!isSupabaseConfigured) {
      return { ok: false, message: 'Supabase no está configurado.' };
    }
    setSyncing(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('sync-dolar', {
        body: {},
      });
      if (fnErr) {
        throw new Error(fnErr.message || 'No se pudo invocar sync-dolar.');
      }
      await refreshLatest();
      const count = (data as { actualizadas?: number } | null)?.actualizadas ?? 0;
      return {
        ok: true,
        message: count > 0 ? `Cotizaciones actualizadas (${count}).` : 'Cotizaciones actualizadas.',
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Error al actualizar desde la Edge Function sync-dolar.';
      return { ok: false, message: msg };
    } finally {
      setSyncing(false);
    }
  }, [refreshLatest]);

  const getRateForDate = useCallback(
    async (fechaISO: string, tipo: TipoDolar): Promise<CotizacionDolar | null> => {
      if (!isSupabaseConfigured || !user || tipo === 'manual') return null;

      try {
        // 1. Buscar fecha exacta
        const { data: exact } = await supabase
          .from('cotizaciones_dolar')
          .select('*')
          .eq('fecha', fechaISO)
          .eq('tipo_dolar', tipo)
          .maybeSingle();

        if (exact) return exact as CotizacionDolar;

        // 2. Buscar la más reciente anterior o igual a esa fecha
        const { data: prev } = await supabase
          .from('cotizaciones_dolar')
          .select('*')
          .eq('tipo_dolar', tipo)
          .lte('fecha', fechaISO)
          .order('fecha', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (prev) return prev as CotizacionDolar;

        // 3. Si no hay anterior, usar la más reciente disponible en cache o DB
        if (latestByTipo[tipo]) return latestByTipo[tipo] ?? null;

        const { data: anyLatest } = await supabase
          .from('cotizaciones_dolar')
          .select('*')
          .eq('tipo_dolar', tipo)
          .order('fecha', { ascending: false })
          .limit(1)
          .maybeSingle();

        return (anyLatest as CotizacionDolar | null) ?? null;
      } catch {
        return latestByTipo[tipo] ?? null;
      }
    },
    [user, latestByTipo]
  );

  return (
    <DolarContext.Provider
      value={{
        latestByTipo,
        loading,
        syncing,
        error,
        refreshLatest,
        syncFromApi,
        getRateForDate,
      }}
    >
      {children}
    </DolarContext.Provider>
  );
}

export function useDolar(): DolarContextValue {
  const ctx = useContext(DolarContext);
  if (!ctx) throw new Error('useDolar debe usarse dentro de DolarProvider');
  return ctx;
}
