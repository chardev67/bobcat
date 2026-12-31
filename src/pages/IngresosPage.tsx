import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useConfirm } from '../hooks/useConfirm';
import { useToast } from '../hooks/useToast';
import type { EstadoPago, Ingreso } from '../types/database';
import { TIPO_DOLAR_LABELS } from '../types/database';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { EstadoPagoBadge } from '../components/StatusBadge';
import { PeriodFilter } from '../components/PeriodFilter';
import { IngresoForm } from '../components/forms/IngresoForm';
import { EgresoForm, type EgresoPreset } from '../components/forms/EgresoForm';
import { getPeriodRange, isoToAR, type DateRange, type PeriodPreset } from '../utils/dates';
import { formatARS, formatARSCompact, formatUSD } from '../utils/format';
import { formatHoursFull } from '../utils/hours';

export function IngresosPage() {
  const { user } = useAuth();
  const { equipos, clientes } = useCatalogos();
  const confirm = useConfirm();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const initialEstado = searchParams.get('estado') ?? '';
  const [preset, setPreset] = useState<PeriodPreset>(initialEstado ? 'este_anio' : 'este_mes');
  const [range, setRange] = useState<DateRange>(() =>
    getPeriodRange(initialEstado ? 'este_anio' : 'este_mes')
  );
  const [equipoFilter, setEquipoFilter] = useState('');
  const [clienteFilter, setClienteFilter] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<string>(initialEstado);
  const [search, setSearch] = useState('');

  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Ingreso | null>(null);
  const [opPreset, setOpPreset] = useState<EgresoPreset | null>(null);

  const handlePresetChange = (next: PeriodPreset) => {
    setPreset(next);
    if (next !== 'personalizado') setRange(getPeriodRange(next));
  };

  const loadIngresos = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('ingresos')
        .select(
          `
          *,
          clientes ( id, nombre_razon_social ),
          operadores ( id, nombre_completo ),
          ingreso_equipos ( equipo_id, equipos ( id, nombre, tipo ) )
        `
        )
        .order('fecha', { ascending: false })
        .order('creado_en', { ascending: false });

      if (range.from) query = query.gte('fecha', range.from);
      if (range.to) query = query.lte('fecha', range.to);
      if (clienteFilter) query = query.eq('cliente_id', clienteFilter);
      if (estadoFilter) query = query.eq('estado_pago', estadoFilter);

      const { data, error } = await query;
      if (error) throw error;
      setIngresos((data ?? []) as Ingreso[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al cargar ingresos.');
    } finally {
      setLoading(false);
    }
  }, [user, range.from, range.to, clienteFilter, estadoFilter, toast]);

  useEffect(() => {
    void loadIngresos();
  }, [loadIngresos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ingresos.filter((ing) => {
      if (equipoFilter) {
        const hasEq = ing.ingreso_equipos?.some((ie) => ie.equipo_id === equipoFilter);
        if (!hasEq) return false;
      }
      if (q) {
        const haystack = [
          ing.nombre,
          ing.descripcion,
          ing.ubicacion,
          ing.clientes?.nombre_razon_social,
          ing.operadores?.nombre_completo,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [ingresos, equipoFilter, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, i) => ({
        ars: acc.ars + Number(i.monto_total_ars ?? 0),
        usd: acc.usd + Number(i.monto_usd ?? 0),
        horas: acc.horas + Number(i.horas_trabajadas ?? 0),
      }),
      { ars: 0, usd: 0, horas: 0 }
    );
  }, [filtered]);

  const handleDelete = async (ing: Ingreso) => {
    const ok = await confirm({
      title: 'Eliminar ingreso',
      message: `¿Seguro que querés eliminar "${ing.nombre}" (${formatARS(ing.monto_total_ars)})? Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('ingresos').delete().eq('id', ing.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Ingreso eliminado.');
    void loadIngresos();
  };

  const openOperadorGasto = (ing: Ingreso) => {
    setOpPreset({
      ingreso_id: ing.id,
      operador_id: ing.operador_id,
      categoria_nombre: 'Operador',
      fecha: ing.fecha,
      nombre: `Pago operador — ${ing.nombre}`,
      horas_trabajadas: Number(ing.horas_trabajadas ?? 0),
      tipo_calculo: Number(ing.horas_trabajadas ?? 0) > 0 ? 'por_hora' : 'fijo',
    });
  };

  return (
    <div className="space-y-4">
      {/* Header acción principal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar trabajo, cliente, ubicación..."
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nuevo ingreso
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
            value={clienteFilter}
            onChange={(e) => setClienteFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todos los clientes</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_razon_social}
              </option>
            ))}
          </select>
          <select
            value={estadoFilter}
            onChange={(e) => setEstadoFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            <option value="">Todos los estados</option>
            {(['cobrado', 'pendiente', 'parcial'] as EstadoPago[]).map((st) => (
              <option key={st} value={st}>
                {st === 'cobrado' ? 'Cobrado' : st === 'pendiente' ? 'Pendiente' : 'Parcial'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[11px] font-bold uppercase text-emerald-800">Total ARS</div>
          <div className="text-sm sm:text-lg font-extrabold text-emerald-950 tabular-nums mt-0.5 truncate">
            {formatARS(totals.ars)}
          </div>
        </div>
        <div className="rounded-2xl bg-slate-900 text-white p-3">
          <div className="text-[11px] font-bold uppercase text-slate-400">Total USD</div>
          <div className="text-sm sm:text-lg font-extrabold text-amber-400 tabular-nums mt-0.5 truncate">
            {formatUSD(totals.usd)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-3">
          <div className="text-[11px] font-bold uppercase text-slate-500">Horas</div>
          <div className="text-sm sm:text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">
            {formatHoursFull(totals.horas)}
          </div>
        </div>
      </div>

      {/* Lista */}
      {loading ? (
        <LoadingSpinner label="Cargando ingresos..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<TrendingUp className="w-6 h-6" />}
          title="No hay ingresos registrados"
          description="Cargá tu primer trabajo para empezar a ver horas, totales en ARS/USD y balance."
          action={
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm"
            >
              <Plus className="w-4 h-4" />
              Registrar primer ingreso
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((ing) => {
            const precioHoraUSD =
              ing.valor_dolar_ars > 0
                ? ing.tipo_calculo === 'por_hora' && ing.valor_hora_ars
                  ? ing.valor_hora_ars / ing.valor_dolar_ars
                  : ing.horas_trabajadas > 0
                  ? ing.monto_usd / ing.horas_trabajadas
                  : null
                : null;
            return (
              <article
                key={ing.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500 tabular-nums bg-slate-100 px-2 py-0.5 rounded-md">
                        {isoToAR(ing.fecha)}
                      </span>
                      <EstadoPagoBadge estado={ing.estado_pago} />
                      <span className="text-[11px] font-semibold text-slate-500">
                        {ing.tipo_calculo === 'por_hora' ? 'Por hora' : 'Monto fijo'}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {ing.nombre}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {ing.clientes?.nombre_razon_social && (
                        <span className="font-semibold text-slate-700">
                          {ing.clientes.nombre_razon_social}
                        </span>
                      )}
                      {ing.operadores?.nombre_completo && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          {ing.operadores.nombre_completo}
                        </span>
                      )}
                      {ing.ubicacion && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {ing.ubicacion}
                        </span>
                      )}
                      {Number(ing.horas_trabajadas) > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          {formatHoursFull(ing.horas_trabajadas)}
                        </span>
                      )}
                    </div>

                    {/* Equipos */}
                    {ing.ingreso_equipos && ing.ingreso_equipos.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {ing.ingreso_equipos.map((ie) =>
                          ie.equipos ? (
                            <span
                              key={ie.equipo_id}
                              className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold"
                            >
                              {ie.equipos.nombre}
                            </span>
                          ) : null
                        )}
                      </div>
                    )}

                    {ing.descripcion && (
                      <p className="text-xs text-slate-500 pt-0.5">{ing.descripcion}</p>
                    )}
                  </div>

                  {/* Montos */}
                  <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-emerald-700 tabular-nums leading-tight">
                        {formatARS(ing.monto_total_ars)}
                      </div>
                      <div className="text-sm font-bold text-slate-800 tabular-nums">
                        {formatUSD(ing.monto_usd)}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums text-right">
                      <div>
                        {TIPO_DOLAR_LABELS[ing.tipo_dolar]}: {formatARSCompact(ing.valor_dolar_ars)}
                      </div>
                      {precioHoraUSD !== null && (
                        <div className="font-semibold text-slate-700">
                          {formatUSD(precioHoraUSD)}/h
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acciones */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openOperadorGasto(ing)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    + Registrar gasto de operador
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(ing);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(ing)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Borrar
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Crear/Editar Ingreso */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? 'Editar ingreso' : 'Nuevo ingreso / trabajo'}
      >
        <IngresoForm
          editing={editing}
          onSaved={() => {
            setModalOpen(false);
            setEditing(null);
            void loadIngresos();
          }}
          onCancel={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      </Modal>

      {/* Modal Gasto de Operador pre-cargado */}
      <Modal
        open={Boolean(opPreset)}
        onClose={() => setOpPreset(null)}
        title="Registrar gasto de operador"
        subtitle="Vinculado automáticamente a este trabajo"
      >
        {opPreset && (
          <EgresoForm
            preset={opPreset}
            onSaved={() => setOpPreset(null)}
            onCancel={() => setOpPreset(null)}
          />
        )}
      </Modal>
    </div>
  );
}
