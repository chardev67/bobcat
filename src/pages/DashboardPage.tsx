import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Layers,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useToast } from '../hooks/useToast';
import type { ResumenMovimiento } from '../types/database';
import { PeriodFilter } from '../components/PeriodFilter';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EstadoPagoBadge, FijoVariableBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { IngresoForm } from '../components/forms/IngresoForm';
import { EgresoForm } from '../components/forms/EgresoForm';
import {
  getMonthShortLabel,
  getPeriodRange,
  isoToAR,
  type DateRange,
  type PeriodPreset,
} from '../utils/dates';
import { formatARS, formatChartAxis, formatUSD } from '../utils/format';
import { formatHoursFull, formatHoursHM } from '../utils/hours';

const CHART_COLORS = [
  '#D97706',
  '#0F172A',
  '#0284C7',
  '#059669',
  '#7C3AED',
  '#DC2626',
  '#0891B2',
  '#65A30D',
  '#64748B',
];

export function DashboardPage() {
  const { user } = useAuth();
  const { equipos } = useCatalogos();
  const toast = useToast();

  const [preset, setPreset] = useState<PeriodPreset>('este_mes');
  const [range, setRange] = useState<DateRange>(() => getPeriodRange('este_mes'));
  const [equipoFilter, setEquipoFilter] = useState<string>('');
  const [chartCurrency, setChartCurrency] = useState<'ARS' | 'USD'>('ARS');

  const [movimientos, setMovimientos] = useState<ResumenMovimiento[]>([]);
  const [pendientesCount, setPendientesCount] = useState(0);
  const [pendientesARS, setPendientesARS] = useState(0);
  const [pendientesUSD, setPendientesUSD] = useState(0);
  const [loading, setLoading] = useState(true);

  const [openNewIngreso, setOpenNewIngreso] = useState(false);
  const [openNewEgreso, setOpenNewEgreso] = useState(false);

  const handlePresetChange = (next: PeriodPreset) => {
    setPreset(next);
    if (next !== 'personalizado') {
      setRange(getPeriodRange(next));
    }
  };

  const loadDashboard = useCallback(async () => {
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

      const [movRes, pendRes] = await Promise.all([
        query,
        supabase
          .from('ingresos')
          .select('monto_total_ars, monto_usd')
          .in('estado_pago', ['pendiente', 'parcial']),
      ]);

      if (movRes.error) throw movRes.error;
      if (pendRes.error) throw pendRes.error;

      setMovimientos((movRes.data ?? []) as ResumenMovimiento[]);

      const pendRows = (pendRes.data ?? []) as { monto_total_ars: number; monto_usd: number }[];
      setPendientesCount(pendRows.length);
      setPendientesARS(pendRows.reduce((s, r) => s + Number(r.monto_total_ars ?? 0), 0));
      setPendientesUSD(pendRows.reduce((s, r) => s + Number(r.monto_usd ?? 0), 0));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al cargar el panel.');
    } finally {
      setLoading(false);
    }
  }, [user, range.from, range.to, toast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const filtered = useMemo(() => {
    if (!equipoFilter) return movimientos;
    return movimientos.filter((m) => m.equipos_ids?.includes(equipoFilter));
  }, [movimientos, equipoFilter]);

  const kpis = useMemo(() => {
    let ingARS = 0;
    let ingUSD = 0;
    let egARS = 0;
    let egUSD = 0;
    let egFijoARS = 0;
    let egFijoUSD = 0;
    let egVarARS = 0;
    let egVarUSD = 0;
    let horas = 0;

    for (const m of filtered) {
      const ars = Number(m.monto_total_ars ?? 0);
      const usd = Number(m.monto_usd ?? 0);
      if (m.tipo_movimiento === 'ingreso') {
        ingARS += ars;
        ingUSD += usd;
        horas += Number(m.horas_trabajadas ?? 0);
      } else {
        egARS += ars;
        egUSD += usd;
        if (m.es_fijo) {
          egFijoARS += ars;
          egFijoUSD += usd;
        } else {
          egVarARS += ars;
          egVarUSD += usd;
        }
      }
    }

    return {
      ingARS,
      ingUSD,
      egARS,
      egUSD,
      balanceARS: ingARS - egARS,
      balanceUSD: ingUSD - egUSD,
      egFijoARS,
      egFijoUSD,
      egVarARS,
      egVarUSD,
      horas: Math.round(horas * 100) / 100,
    };
  }, [filtered]);

  // Datos para gráfico comparativo Ingresos vs Egresos (por mes si abarca > 1 mes, o por fecha si es un solo mes)
  const compareChartData = useMemo(() => {
    const map = new Map<string, { key: string; label: string; Ingresos: number; Egresos: number }>();
    const groupByDay = preset === 'este_mes' || preset === 'mes_anterior';

    for (const m of filtered) {
      const key = groupByDay ? m.fecha : m.fecha.slice(0, 7);
      const label = groupByDay ? isoToAR(m.fecha).slice(0, 5) : getMonthShortLabel(key);
      if (!map.has(key)) {
        map.set(key, { key, label, Ingresos: 0, Egresos: 0 });
      }
      const entry = map.get(key)!;
      const val = Number(chartCurrency === 'ARS' ? m.monto_total_ars : m.monto_usd);
      if (m.tipo_movimiento === 'ingreso') entry.Ingresos += val;
      else entry.Egresos += val;
    }

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filtered, preset, chartCurrency]);

  // Egresos por categoría
  const catChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of filtered) {
      if (m.tipo_movimiento !== 'egreso') continue;
      const cat = m.categoria_nombre ?? 'Sin categoría';
      const val = Number(chartCurrency === 'ARS' ? m.monto_total_ars : m.monto_usd);
      map.set(cat, (map.get(cat) ?? 0) + val);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [filtered, chartCurrency]);

  // Egresos por equipo
  const equipoChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of filtered) {
      if (m.tipo_movimiento !== 'egreso') continue;
      const eq = m.equipos_nombres ?? 'General';
      const val = Number(chartCurrency === 'ARS' ? m.monto_total_ars : m.monto_usd);
      map.set(eq, (map.get(eq) ?? 0) + val);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [filtered, chartCurrency]);

  const formatTooltip = (val: number) =>
    chartCurrency === 'ARS' ? formatARS(val) : formatUSD(val);

  const ultimos = filtered.slice(0, 8);
  const pctFijo = kpis.egARS > 0 ? Math.round((kpis.egFijoARS / kpis.egARS) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Acciones rápidas móviles / desktop */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpenNewIngreso(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Nuevo ingreso
          </button>
          <button
            type="button"
            onClick={() => setOpenNewEgreso(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Nuevo egreso
          </button>
        </div>

        <div className="w-full sm:w-56">
          <select
            value={equipoFilter}
            onChange={(e) => setEquipoFilter(e.target.value)}
            aria-label="Filtrar por equipo"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Todos los equipos</option>
            {equipos.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Filtro de período */}
      <PeriodFilter
        preset={preset}
        onPresetChange={handlePresetChange}
        range={range}
        onRangeChange={setRange}
      />

      {/* Alerta de cobros pendientes/parciales */}
      {pendientesCount > 0 && (
        <Link
          to="/ingresos?estado=pendiente"
          className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 hover:bg-amber-100/70 transition-colors"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-950">
              <span className="font-bold">
                Tenés {pendientesCount} {pendientesCount === 1 ? 'trabajo pendiente' : 'trabajos pendientes o parciales'} de cobro
              </span>
              <span className="block text-xs text-amber-900 mt-0.5 tabular-nums">
                {formatARS(pendientesARS)} · {formatUSD(pendientesUSD)}
              </span>
            </div>
          </div>
          <span className="text-xs font-bold text-amber-900 underline whitespace-nowrap">Ver</span>
        </Link>
      )}

      {loading ? (
        <LoadingSpinner label="Calculando resumen..." />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Ingresos */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Ingresos
                </span>
                <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">
                {formatARS(kpis.ingARS)}
              </div>
              <div className="text-sm font-bold text-slate-600 tabular-nums mt-0.5">
                {formatUSD(kpis.ingUSD)}
              </div>
            </div>

            {/* Egresos */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Egresos
                </span>
                <span className="p-1.5 rounded-lg bg-red-50 text-red-700">
                  <TrendingDown className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-red-700 tabular-nums">
                {formatARS(kpis.egARS)}
              </div>
              <div className="text-sm font-bold text-slate-600 tabular-nums mt-0.5">
                {formatUSD(kpis.egUSD)}
              </div>
            </div>

            {/* Balance Neto */}
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 shadow-sm text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Balance neto
                </span>
                <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                  <Scale className="w-4 h-4" />
                </span>
              </div>
              <div
                className={`mt-2 text-2xl font-extrabold tabular-nums ${
                  kpis.balanceARS >= 0 ? 'text-amber-400' : 'text-red-400'
                }`}
              >
                {formatARS(kpis.balanceARS, true)}
              </div>
              <div className="text-sm font-bold text-slate-300 tabular-nums mt-0.5">
                {formatUSD(kpis.balanceUSD, true)}
              </div>
            </div>

            {/* Horas trabajadas */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Horas trabajadas
                </span>
                <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatHoursHM(kpis.horas)}
              </div>
              <div className="text-sm font-semibold text-slate-600 tabular-nums mt-0.5">
                {formatHoursFull(kpis.horas)}
              </div>
            </div>
          </div>

          {/* Desglose Costos Fijos vs Variables */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Costos Fijos vs. Variables
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {pctFijo}% fijo · {kpis.egARS > 0 ? 100 - pctFijo : 0}% variable
              </span>
            </div>

            <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex mb-3">
              <div
                className="bg-indigo-600 transition-all duration-300"
                style={{ width: `${pctFijo}%` }}
                title="Costos Fijos"
              />
              <div
                className="bg-teal-600 transition-all duration-300"
                style={{ width: `${kpis.egARS > 0 ? 100 - pctFijo : 0}%` }}
                title="Costos Variables"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-3">
                <div className="text-xs font-bold text-indigo-800">Gastos Fijos</div>
                <div className="text-base sm:text-lg font-extrabold text-indigo-950 tabular-nums mt-0.5">
                  {formatARS(kpis.egFijoARS)}
                </div>
                <div className="text-xs font-semibold text-indigo-700 tabular-nums">
                  {formatUSD(kpis.egFijoUSD)}
                </div>
              </div>
              <div className="rounded-xl bg-teal-50/70 border border-teal-100 p-3">
                <div className="text-xs font-bold text-teal-800">Gastos Variables</div>
                <div className="text-base sm:text-lg font-extrabold text-teal-950 tabular-nums mt-0.5">
                  {formatARS(kpis.egVarARS)}
                </div>
                <div className="text-xs font-semibold text-teal-700 tabular-nums">
                  {formatUSD(kpis.egVarUSD)}
                </div>
              </div>
            </div>
          </div>

          {/* Gráficos con toggle ARS / USD */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <h2 className="text-base font-extrabold text-slate-900">Gráficos del período</h2>
            <div className="inline-flex rounded-xl bg-white border border-slate-300 p-1">
              <button
                type="button"
                onClick={() => setChartCurrency('ARS')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  chartCurrency === 'ARS'
                    ? 'bg-slate-900 text-amber-400'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ARS
              </button>
              <button
                type="button"
                onClick={() => setChartCurrency('USD')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                  chartCurrency === 'USD'
                    ? 'bg-slate-900 text-amber-400'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                USD
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Ingresos vs Egresos */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs lg:col-span-2">
              <h3 className="text-sm font-bold text-slate-800 mb-3">
                Ingresos vs. Egresos ({chartCurrency})
              </h3>
              {compareChartData.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-10">
                  No hay movimientos en el período seleccionado.
                </p>
              ) : (
                <div className="h-64 sm:h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickFormatter={(v) => formatChartAxis(Number(v), chartCurrency)}
                        width={60}
                      />
                      <Tooltip formatter={(val) => formatTooltip(Number(val))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Ingresos" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={38} />
                      <Bar dataKey="Egresos" fill="#DC2626" radius={[6, 6, 0, 0]} maxBarSize={38} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Egresos por categoría */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-800 mb-3">
                Egresos por categoría ({chartCurrency})
              </h3>
              {catChartData.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-10">
                  Sin egresos en este período.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={catChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 12, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickFormatter={(v) => formatChartAxis(Number(v), chartCurrency)}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#1E293B' }}
                        width={110}
                      />
                      <Tooltip formatter={(val) => formatTooltip(Number(val))} />
                      <Bar dataKey="value" name="Gasto" radius={[0, 6, 6, 0]} maxBarSize={26}>
                        {catChartData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Egresos por equipo */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <h3 className="text-sm font-bold text-slate-800 mb-3">
                Egresos por equipo ({chartCurrency})
              </h3>
              {equipoChartData.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-10">
                  Sin egresos en este período.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={equipoChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 12, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickFormatter={(v) => formatChartAxis(Number(v), chartCurrency)}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#1E293B' }}
                        width={110}
                      />
                      <Tooltip formatter={(val) => formatTooltip(Number(val))} />
                      <Bar dataKey="value" name="Gasto" fill="#0F172A" radius={[0, 6, 6, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Últimos movimientos */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-extrabold text-slate-900">Últimos movimientos</h2>
              <Link
                to="/movimientos"
                className="text-xs font-bold text-amber-700 hover:text-amber-800"
              >
                Ver todo →
              </Link>
            </div>
            {ultimos.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">
                Aún no hay movimientos en este período.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {ultimos.map((m) => {
                  const isIng = m.tipo_movimiento === 'ingreso';
                  return (
                    <div
                      key={`${m.tipo_movimiento}-${m.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                    >
                      <div className="flex items-start gap-3 min-w-0">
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
                          <div className="font-bold text-sm text-slate-900 truncate">{m.nombre}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-slate-500">
                            <span className="tabular-nums font-medium">{isoToAR(m.fecha)}</span>
                            <span>·</span>
                            <span className="truncate">{m.categoria_nombre}</span>
                            {m.equipos_nombres && (
                              <>
                                <span>·</span>
                                <span className="truncate">{m.equipos_nombres}</span>
                              </>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {isIng && m.estado_pago && <EstadoPagoBadge estado={m.estado_pago} />}
                            {!isIng && <FijoVariableBadge esFijo={m.es_fijo} />}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-extrabold text-sm tabular-nums ${
                            isIng ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {isIng ? '+' : '-'}
                          {formatARS(m.monto_total_ars)}
                        </div>
                        <div className="text-xs font-semibold text-slate-500 tabular-nums">
                          {formatUSD(m.monto_usd)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Modales rápidos */}
      <Modal
        open={openNewIngreso}
        onClose={() => setOpenNewIngreso(false)}
        title="Nuevo ingreso / trabajo"
        subtitle="El total en ARS y USD se calcula automáticamente en PostgreSQL"
      >
        <IngresoForm
          onSaved={() => {
            setOpenNewIngreso(false);
            void loadDashboard();
          }}
          onCancel={() => setOpenNewIngreso(false)}
        />
      </Modal>

      <Modal
        open={openNewEgreso}
        onClose={() => setOpenNewEgreso(false)}
        title="Nuevo egreso / gasto"
        subtitle="El total en ARS y USD se calcula automáticamente en PostgreSQL"
      >
        <EgresoForm
          onSaved={() => {
            setOpenNewEgreso(false);
            void loadDashboard();
          }}
          onCancel={() => setOpenNewEgreso(false)}
        />
      </Modal>
    </div>
  );
}
