import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Download,
  Search,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useToast } from '../hooks/useToast';
import type { ResumenMovimiento, TipoMovimiento } from '../types/database';
import { TIPO_DOLAR_LABELS } from '../types/database';
import { PeriodFilter } from '../components/PeriodFilter';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { EstadoPagoBadge, FijoVariableBadge } from '../components/StatusBadge';
import { getPeriodRange, isoToAR, type DateRange, type PeriodPreset } from '../utils/dates';
import { formatARS, formatARSCompact, formatUSD } from '../utils/format';
import { formatHoursHM } from '../utils/hours';
import { exportMovimientosCSV } from '../utils/csv';

export function MovimientosPage() {
  const { user } = useAuth();
  const { equipos, categorias } = useCatalogos();
  const toast = useToast();

  const [preset, setPreset] = useState<PeriodPreset>('este_mes');
  const [range, setRange] = useState<DateRange>(() => getPeriodRange('este_mes'));
  const [tipoFilter, setTipoFilter] = useState<'' | TipoMovimiento>('');
  const [equipoFilter, setEquipoFilter] = useState('');
  const [categoriaFilter, setCategoriaFilter] = useState('');
  const [fijoFilter, setFijoFilter] = useState<'' | 'fijo' | 'variable'>('');
  const [search, setSearch] = useState('');

  const [movimientos, setMovimientos] = useState<ResumenMovimiento[]>([]);
  const [loading, setLoading] = useState(true);

  const handlePresetChange = (next: PeriodPreset) => {
    setPreset(next);
    if (next !== 'personalizado') setRange(getPeriodRange(next));
  };

  const loadMovimientos = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('resumen_movimientos')
        .select('*')
        .order('fecha', { ascending: false })
        .order('creado_en', { ascending: false });

      if (range.from) query = query.gte('fecha', range.from);
      if (range.to) query = query.lte('fecha', range.to);
      if (tipoFilter) query = query.eq('tipo_movimiento', tipoFilter);
      if (categoriaFilter) query = query.eq('categoria_id', categoriaFilter);

      const { data, error } = await query;
      if (error) throw error;
      setMovimientos((data ?? []) as ResumenMovimiento[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al cargar el libro diario.');
    } finally {
      setLoading(false);
    }
  }, [user, range.from, range.to, tipoFilter, categoriaFilter, toast]);

  useEffect(() => {
    void loadMovimientos();
  }, [loadMovimientos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movimientos.filter((m) => {
      if (equipoFilter && !m.equipos_ids?.includes(equipoFilter)) return false;
      if (fijoFilter === 'fijo' && !(m.tipo_movimiento === 'egreso' && m.es_fijo)) return false;
      if (fijoFilter === 'variable' && !(m.tipo_movimiento === 'egreso' && !m.es_fijo)) return false;
      if (q) {
        const hay = [
          m.nombre,
          m.descripcion,
          m.categoria_nombre,
          m.equipos_nombres,
          m.cliente_nombre,
          m.operador_nombre,
          m.comprobante_nro,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movimientos, equipoFilter, fijoFilter, search]);

  const summary = useMemo(() => {
    let ingARS = 0;
    let egARS = 0;
    let ingUSD = 0;
    let egUSD = 0;
    for (const m of filtered) {
      if (m.tipo_movimiento === 'ingreso') {
        ingARS += Number(m.monto_total_ars ?? 0);
        ingUSD += Number(m.monto_usd ?? 0);
      } else {
        egARS += Number(m.monto_total_ars ?? 0);
        egUSD += Number(m.monto_usd ?? 0);
      }
    }
    return {
      ingARS,
      egARS,
      netoARS: ingARS - egARS,
      ingUSD,
      egUSD,
      netoUSD: ingUSD - egUSD,
    };
  }, [filtered]);

  const handleExport = () => {
    if (filtered.length === 0) {
      toast.info('No hay movimientos para exportar.');
      return;
    }
    exportMovimientosCSV(filtered);
    toast.success(`CSV exportado (${filtered.length} filas).`);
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
            placeholder="Buscar en el libro diario..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm shadow-xs"
        >
          <Download className="w-4 h-4" />
          Exportar CSV ({filtered.length})
        </button>
      </div>

      {/* Filtros combinados */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-3 shadow-xs">
        <PeriodFilter
          preset={preset}
          onPresetChange={handlePresetChange}
          range={range}
          onRangeChange={setRange}
        />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={tipoFilter}
            onChange={(e) => setTipoFilter(e.target.value as '' | TipoMovimiento)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Ingresos y egresos</option>
            <option value="ingreso">Solo ingresos</option>
            <option value="egreso">Solo egresos</option>
          </select>

          <select
            value={equipoFilter}
            onChange={(e) => setEquipoFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todos los equipos</option>
            {equipos.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nombre}
              </option>
            ))}
          </select>

          <select
            value={categoriaFilter}
            onChange={(e) => setCategoriaFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>

          <select
            value={fijoFilter}
            onChange={(e) => setFijoFilter(e.target.value as '' | 'fijo' | 'variable')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Fijo / Variable (todos)</option>
            <option value="fijo">Solo egresos fijos</option>
            <option value="variable">Solo egresos variables</option>
          </select>
        </div>
      </div>

      {/* Resumen dual */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[11px] font-bold uppercase text-emerald-800">Ingresos</div>
          <div className="text-base font-extrabold text-emerald-950 tabular-nums">
            {formatARS(summary.ingARS)}
          </div>
          <div className="text-xs font-semibold text-emerald-800 tabular-nums">
            {formatUSD(summary.ingUSD)}
          </div>
        </div>
        <div className="rounded-2xl bg-red-50 border border-red-200 p-3">
          <div className="text-[11px] font-bold uppercase text-red-800">Egresos</div>
          <div className="text-base font-extrabold text-red-950 tabular-nums">
            {formatARS(summary.egARS)}
          </div>
          <div className="text-xs font-semibold text-red-800 tabular-nums">
            {formatUSD(summary.egUSD)}
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900 text-white p-3">
          <div className="text-[11px] font-bold uppercase text-slate-400">Neto filtrado</div>
          <div
            className={`text-base font-extrabold tabular-nums ${
              summary.netoARS >= 0 ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {formatARS(summary.netoARS, true)}
          </div>
          <div className="text-xs font-semibold text-slate-300 tabular-nums">
            {formatUSD(summary.netoUSD, true)}
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Cargando movimientos..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="Sin movimientos para los filtros actuales"
          description="Ajustá el rango de fechas o limpiá los filtros para ver otros registros."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          {/* Vista tabla Desktop */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Concepto</th>
                  <th className="px-4 py-3">Categoría / Estado</th>
                  <th className="px-4 py-3">Equipo(s)</th>
                  <th className="px-4 py-3 text-right">Horas</th>
                  <th className="px-4 py-3 text-right">ARS</th>
                  <th className="px-4 py-3 text-right">Dólar</th>
                  <th className="px-4 py-3 text-right">USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const isIng = m.tipo_movimiento === 'ingreso';
                  return (
                    <tr key={`${m.tipo_movimiento}-${m.id}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-slate-700 tabular-nums">
                        {isoToAR(m.fecha)}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <div className="font-bold text-slate-900 truncate">{m.nombre}</div>
                        <div className="text-xs text-slate-500 truncate">
                          {m.cliente_nombre ?? m.operador_nombre ?? m.descripcion ?? ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-700">
                            {m.categoria_nombre}
                          </span>
                          {isIng && m.estado_pago ? (
                            <EstadoPagoBadge estado={m.estado_pago} />
                          ) : (
                            <FijoVariableBadge esFijo={m.es_fijo} />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 max-w-[180px] truncate">
                        {m.equipos_nombres ?? (isIng ? '—' : 'General')}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-xs font-medium text-slate-600 tabular-nums">
                        {Number(m.horas_trabajadas) > 0 ? formatHoursHM(m.horas_trabajadas) : '—'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right whitespace-nowrap font-extrabold tabular-nums ${
                          isIng ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isIng ? '+' : '-'}
                        {formatARS(m.monto_total_ars)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-xs text-slate-500 tabular-nums">
                        {TIPO_DOLAR_LABELS[m.tipo_dolar]} {formatARSCompact(m.valor_dolar_ars)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-bold text-slate-900 tabular-nums">
                        {formatUSD(m.monto_usd)}
                        {m.precio_hora_usd !== null && (
                          <div className="text-[11px] font-medium text-slate-500">
                            {formatUSD(m.precio_hora_usd)}/h
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista tarjetas Mobile / Tablet */}
          <div className="lg:hidden divide-y divide-slate-100">
            {filtered.map((m) => {
              const isIng = m.tipo_movimiento === 'ingreso';
              return (
                <div
                  key={`${m.tipo_movimiento}-${m.id}`}
                  className="p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                        isIng ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {isIng ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 leading-snug">
                        {m.nombre}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="tabular-nums font-semibold">{isoToAR(m.fecha)}</span>
                        <span>·</span>
                        <span>{m.categoria_nombre}</span>
                        {m.equipos_nombres && (
                          <>
                            <span>·</span>
                            <span>{m.equipos_nombres}</span>
                          </>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 items-center">
                        {isIng && m.estado_pago ? (
                          <EstadoPagoBadge estado={m.estado_pago} />
                        ) : (
                          <FijoVariableBadge esFijo={m.es_fijo} />
                        )}
                        {Number(m.horas_trabajadas) > 0 && (
                          <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                            {formatHoursHM(m.horas_trabajadas)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-extrabold tabular-nums ${
                        isIng ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isIng ? '+' : '-'}
                      {formatARS(m.monto_total_ars)}
                    </div>
                    <div className="text-xs font-bold text-slate-800 tabular-nums">
                      {formatUSD(m.monto_usd)}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {TIPO_DOLAR_LABELS[m.tipo_dolar]} {formatARSCompact(m.valor_dolar_ars)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
