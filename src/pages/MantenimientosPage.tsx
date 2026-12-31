import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gauge, Link2, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useConfirm } from '../hooks/useConfirm';
import { useToast } from '../hooks/useToast';
import type { Mantenimiento } from '../types/database';
import { Modal } from '../components/Modal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';
import { MantenimientoTipoBadge } from '../components/StatusBadge';
import { MantenimientoForm } from '../components/forms/MantenimientoForm';
import { isoToAR } from '../utils/dates';
import { formatARS, formatNumberAR } from '../utils/format';

export function MantenimientosPage() {
  const { user } = useAuth();
  const { equipos } = useCatalogos();
  const confirm = useConfirm();
  const toast = useToast();

  const [items, setItems] = useState<Mantenimiento[]>([]);
  const [equipoFilter, setEquipoFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Mantenimiento | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let query = supabase
        .from('mantenimientos')
        .select(
          `
          *,
          equipos ( id, nombre, tipo ),
          egresos ( id, nombre, fecha, monto_total_ars )
        `
        )
        .order('fecha', { ascending: false })
        .order('creado_en', { ascending: false });

      if (equipoFilter) query = query.eq('equipo_id', equipoFilter);

      const { data, error } = await query;
      if (error) throw error;
      setItems((data ?? []) as Mantenimiento[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al cargar mantenimientos.');
    } finally {
      setLoading(false);
    }
  }, [user, equipoFilter, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDelete = async (m: Mantenimiento) => {
    const ok = await confirm({
      title: 'Eliminar mantenimiento',
      message: `¿Seguro que querés eliminar el registro de ${m.equipos?.nombre ?? 'equipo'} del ${isoToAR(m.fecha)}?`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('mantenimientos').delete().eq('id', m.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Mantenimiento eliminado.');
    void loadData();
  };

  const countByTipo = useMemo(() => {
    return items.reduce(
      (acc, i) => {
        if (i.tipo === 'preventivo') acc.prev++;
        else acc.corr++;
        return acc;
      },
      { prev: 0, corr: 0 }
    );
  }, [items]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1">
          <select
            value={equipoFilter}
            onChange={(e) => setEquipoFilter(e.target.value)}
            className="w-full sm:w-64 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800"
          >
            <option value="">Todos los equipos</option>
            {equipos.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nombre}
              </option>
            ))}
          </select>
          <span className="hidden sm:inline text-xs font-semibold text-slate-500">
            {countByTipo.prev} preventivos · {countByTipo.corr} correctivos
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nuevo mantenimiento
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Cargando historial técnico..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Wrench className="w-6 h-6" />}
          title="Sin mantenimientos registrados"
          description="Llevá el control de services, cambios de aceite, filtros, horómetro de la Bobcat o km del camión."
          action={
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-amber-400 font-bold text-sm"
            >
              <Plus className="w-4 h-4" />
              Registrar mantenimiento
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((m) => (
            <article
              key={m.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 tabular-nums bg-slate-100 px-2 py-0.5 rounded-md">
                    {isoToAR(m.fecha)}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900">
                    {m.equipos?.nombre ?? 'Equipo'}
                  </span>
                  <MantenimientoTipoBadge tipo={m.tipo} />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(m);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Borrar
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-slate-700">
                {m.lectura_horometro_o_km != null && (
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                    <Gauge className="w-3.5 h-3.5 text-slate-500" />
                    Lectura: {formatNumberAR(m.lectura_horometro_o_km, 1)}{' '}
                    {m.equipos?.tipo === 'camion' ? 'km' : 'hs'}
                  </span>
                )}
                {m.proximo_service_en != null && (
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1 rounded-lg">
                    Próximo service: {formatNumberAR(m.proximo_service_en, 1)}{' '}
                    {m.equipos?.tipo === 'camion' ? 'km' : 'hs'}
                  </span>
                )}
                {m.egresos && (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                    <Link2 className="w-3.5 h-3.5" />
                    {m.egresos.nombre} ({formatARS(m.egresos.monto_total_ars)})
                  </span>
                )}
              </div>

              {m.detalle && (
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{m.detalle}</p>
              )}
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
        title={editing ? 'Editar mantenimiento' : 'Nuevo mantenimiento'}
      >
        <MantenimientoForm
          editing={editing}
          onSaved={() => {
            setModalOpen(false);
            setEditing(null);
            void loadData();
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
