import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { CategoriaEgreso, Cliente, Equipo, Operador } from '../types/database';
import { useAuth } from './useAuth';

interface CatalogosContextValue {
  equipos: Equipo[];
  categorias: CategoriaEgreso[];
  clientes: Cliente[];
  operadores: Operador[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const CatalogosContext = createContext<CatalogosContextValue | null>(null);

export function CatalogosProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [categorias, setCategorias] = useState<CategoriaEgreso[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [operadores, setOperadores] = useState<Operador[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!isSupabaseConfigured || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [eqRes, catRes, cliRes, opRes] = await Promise.all([
        supabase.from('equipos').select('*').order('nombre', { ascending: true }),
        supabase.from('categorias_egreso').select('*').order('nombre', { ascending: true }),
        supabase.from('clientes').select('*').order('nombre_razon_social', { ascending: true }),
        supabase.from('operadores').select('*').order('nombre_completo', { ascending: true }),
      ]);

      if (eqRes.error) throw eqRes.error;
      if (catRes.error) throw catRes.error;
      if (cliRes.error) throw cliRes.error;
      if (opRes.error) throw opRes.error;

      setEquipos((eqRes.data ?? []) as Equipo[]);
      setCategorias((catRes.data ?? []) as CategoriaEgreso[]);
      setClientes((cliRes.data ?? []) as Cliente[]);
      setOperadores((opRes.data ?? []) as Operador[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar catálogos.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setEquipos([]);
      setCategorias([]);
      setClientes([]);
      setOperadores([]);
      return;
    }
    void reload();
  }, [authLoading, user, reload]);

  return (
    <CatalogosContext.Provider
      value={{
        equipos,
        categorias,
        clientes,
        operadores,
        loading,
        error,
        reload,
      }}
    >
      {children}
    </CatalogosContext.Provider>
  );
}

export function useCatalogos(): CatalogosContextValue {
  const ctx = useContext(CatalogosContext);
  if (!ctx) throw new Error('useCatalogos debe usarse dentro de CatalogosProvider');
  return ctx;
}
