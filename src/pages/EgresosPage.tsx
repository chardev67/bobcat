import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Link2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingDown,
  UserCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useConfirm } from '../hooks/useConfirm';
import { useToast } from '../hooks/useToast';
import type { Egreso } from '../types/database';
import { TIPO_DOLAR_LABELS } from '../types/database';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { FijoVariableBadge } from '../components/StatusBadge';
import { PeriodFilter } from '../components/PeriodFilter';
import { EgresoForm } from '../components/forms/EgresoForm';
import { getPeriodRange, isoToAR, type DateRange, type PeriodPreset } from '../utils/dates';
import { formatARS, formatARSCompact, formatUSD } from '../utils/format';
import { formatHoursFull } from '../utils/hours';

export function EgresosPage() {
  const { user } = useAuth();
  const { equipos, categorias } = useCatalogos();
  const confirm = useConfirm();
  const toast = useToast();

  const [preset, setPreset] = useState<PeriodPreset>('este_mes');
  const [range, setRange] = useState<DateRange>(() => getPeriodRange('este_mes'));
  const [categoriaFilter, setCategoriaFilter] = useState('');
  const [equipoFilter, setEquipoFilter] = useState('');
  const [tipoGastoFilter, setTipoGastoFilter] = useState<'' | 'fijo' | 'variable'>('');
  const [search, setSearch] = useState('');

  const [egresos, setEgresos] = useState<Egreso[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Egreso | null>(null);

  const handlePresetChange = (next: PeriodPreset) => {
    setPreset(next);
    if (next !== 'personalizado') setRange(getPeriodRange(next));
  };

  const loadEgresos = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('egresos')
        .select(
          `
          *,
          equipos ( id, nombre, tipo ),
          categorias_egreso ( id, nombre, es_fijo ),
          operadores ( id, nombre_completo ),
          ingresos ( id, nombre, fecha )
        `
        )
        .order('fecha', { ascending: false })
        .order('creado_en', { ascending: false });

      if (range.from) query = query.gte('fecha', range.from);
      if (range.to) query = query.lte('fecha', range.to);
      if (categoriaFilter) query = query.eq('categoria_id', categoriaFilter);
      if (equipoFilter === '__general__') query = query.is('equipo_id', null);
      else if (equipoFilter) query = query.eq('equipo_id', equipoFilter);

      const { data, error } = await query;
      if (error) throw error;
      setEgresos((data ?? []) as Egreso[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al cargar egresos.');
    } finally {
      setLoading(false);
    }
  }, [user, range.from, range.to, categoriaFilter, equipoFilter, toast]);

  useEffect(() => {
    void loadEgresos();
  }, [loadEgresos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return egresos.filter((eg) => {
      if (tipoGastoFilter === 'fijo' && !eg.categorias_egreso?.es_fijo) return false;
      if (tipoGastoFilter === 'variable' && eg.categorias_egreso?.es_fijo) return false;
      if (q) {
        const haystack = [
          eg.nombre,
          eg.descripcion,
          eg.comprobante_nro,
          eg.categorias_egreso?.nombre,
          eg.equipos?.nombre,
          eg.operadores?.nombre_completo,
          eg.ingresos?.nombre,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [egresos, tipoGastoFilter, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, e) => {
        const ars = Number(e.monto_total_ars ?? 0);
        const usd = Number(e.monto_usd ?? 0);
        acc.ars += ars;
        acc.usd += usd;
        if (e.categorias_egreso?.es_fijo) acc.fijo += ars;
        else acc.variable += ars;
        return acc;
      },
      { ars: 0, usd: 0, fijo: 0, variable: 0 }
    );
  }, [filtered]);

  const handleDelete = async (eg: Egreso) => {
    const ok = await confirm({
      title: 'Eliminar egreso',
      message: `¿Seguro que querés eliminar "${eg.nombre}" (${formatARS(eg.monto_total_ars)})?`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('egresos').delete().eq('id', eg.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Egreso eliminado.');
    void loadEgresos();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar gasto, comprobante, categoría..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nuevo egreso
        </button>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-3 shadow-xs">
        <PeriodFilter
          preset={preset}
          onPresetChange={handlePresetChange}
          range={range}
          onRangeChange={setRange}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={categoriaFilter}
            onChange={(e) => setCategoriaFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.es_fijo ? 'Fijo' : 'Variable'})
              </option>
            ))}
          </select>
          <select
            value={equipoFilter}
            onChange={(e) => setEquipoFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todos los equipos</option>
            <option value="__general__">General / Sin equipo</option>
            {equipos.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nombre}
              </option>
            ))}
          </select>
          <select
            value={tipoGastoFilter}
            onChange={(e) => setTipoGastoFilter(e.target.value as '' | 'fijo' | 'variable')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Fijos y variables</option>
            <option value="fijo">Solo gastos fijos</option>
            <option value="variable">Solo gastos variables</option>
          </select>
        </div>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-red-50 border border-red-200 p-3">
          <div className="text-[11px] font-bold uppercase text-red-800">Total ARS</div>
          <div className="text-sm sm:text-lg font-extrabold text-red-950 tabular-nums mt-0.5 truncate">
            {formatARS(totals.ars)}
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900 text-white p-3">
          <div className="text-[11px] font-bold uppercase text-slate-400">Total USD</div>
          <div className="text-sm sm:text-lg font-extrabold text-amber-400 tabular-nums mt-0.5 truncate">
            {formatUSD(totals.usd)}
          </div>
        </div>
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3">
          <div className="text-[11px] font-bold uppercase text-indigo-800">Fijos</div>
          <div className="text-sm sm:text-base font-extrabold text-indigo-950 tabular-nums mt-0.5 truncate">
            {formatARS(totals.fijo)}
          </div>
        </div>
        <div className="rounded-2xl bg-teal-50 border border-teal-200 p-3">
          <div className="text-[11px] font-bold uppercase text-teal-800">Variables</div>
          <div className="text-sm sm:text-base font-extrabold text-teal-950 tabular-nums mt-0.5 truncate">
            {formatARS(totals.variable)}
          </div>
        </div>
      </div>

      {/* Lista */}
      {loading ? (
        <LoadingSpinner label="Cargando egresos..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<TrendingDown className="w-6 h-6" />}
          title="No hay egresos registrados"
          description="Registrá combustible, repuestos, seguro, pagos de operador u otros gastos."
          action={
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white font-bold text-sm"
            >
              <Plus className="w-4 h-4" />
              Registrar primer egreso
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((eg) => (
            <article
              key={eg.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs hover:border-slate-300 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 tabular-nums bg-slate-100 px-2 py-0.5 rounded-md">
                      {isoToAR(eg.fecha)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-semibold">
                      {eg.categorias_egreso?.nombre ?? 'Sin categoría'}
                    </span>
                    <FijoVariableBadge esFijo={Boolean(eg.categorias_egreso?.es_fijo)} />
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                    {eg.nombre}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">
                      {eg.equipos?.nombre ?? 'General / Sin equipo'}
                    </span>
                    {eg.operadores?.nombre_completo && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                        {eg.operadores.nombre_completo}
                      </span>
                    )}
                    {eg.tipo_calculo === 'por_hora' && Number(eg.horas_trabajadas) > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                        {formatHoursFull(eg.horas_trabajadas)}
                      </span>
                    )}
                    {eg.comprobante_nro && (
                      <span className="inline-flex items-center gap-1">
                        <Receipt className="w-3.5 h-3.5 text-slate-400" />
                        {eg.comprobante_nro}
                      </span>
                    )}
                    {eg.ingresos && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <Link2 className="w-3.5 h-3.5" />
                        {eg.ingresos.nombre}
                      </span>
                    )}
                  </div>

                  {eg.descripcion && <p className="text-xs text-slate-500">{eg.descripcion}</p>}
                </div>

                <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-red-700 tabular-nums leading-tight">
                      -{formatARS(eg.monto_total_ars)}
                    </div>
                    <div className="text-sm font-bold text-slate-800 tabular-nums">
                      {formatUSD(eg.monto_usd)}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {TIPO_DOLAR_LABELS[eg.tipo_dolar]}: {formatARSCompact(eg.valor_dolar_ars)}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(eg);
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(eg)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Borrar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Editar egreso' : 'Nuevo egreso / gasto'}
      >
        <EgresoForm
          editing={editing}
          onSaved={() => {
            setModalOpen(false);
            setEditing(null);
            void loadEgresos();
          }}
          onCancel={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      </Modal>
    </div>
  );
}
