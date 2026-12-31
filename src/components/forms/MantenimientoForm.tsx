import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useCatalogos } from '../../hooks/useCatalogos';
import { useToast } from '../../hooks/useToast';
import type { Mantenimiento, TipoMantenimiento } from '../../types/database';
import { DateInput } from '../DateInput';
import { getTodayISO, isoToAR } from '../../utils/dates';
import { formatARS, parseARNumber } from '../../utils/format';

interface MantenimientoFormProps {
  editing?: Mantenimiento | null;
  onSaved: () => void;
  onCancel: () => void;
}

interface EgresoOption {
  id: string;
  nombre: string;
  fecha: string;
  monto_total_ars: number;
  equipo_id: string | null;
}

export function MantenimientoForm({ editing, onSaved, onCancel }: MantenimientoFormProps) {
  const { user } = useAuth();
  const { equipos } = useCatalogos();
  const toast = useToast();

  const activeEquipos = useMemo(
    () => equipos.filter((e) => e.activo || e.id === editing?.equipo_id),
    [equipos, editing]
  );

  const [equipoId, setEquipoId] = useState(editing?.equipo_id ?? '');
  const [fecha, setFecha] = useState(editing?.fecha ?? getTodayISO());
  const [tipo, setTipo] = useState<TipoMantenimiento>(editing?.tipo ?? 'preventivo');
  const [lecturaText, setLecturaText] = useState(
    editing?.lectura_horometro_o_km != null
      ? String(editing.lectura_horometro_o_km).replace('.', ',')
      : ''
  );
  const [proximoText, setProximoText] = useState(
    editing?.proximo_service_en != null
      ? String(editing.proximo_service_en).replace('.', ',')
      : ''
  );
  const [egresoId, setEgresoId] = useState(editing?.egreso_id ?? '');
  const [detalle, setDetalle] = useState(editing?.detalle ?? '');
  const [egresosOptions, setEgresosOptions] = useState<EgresoOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from('egresos')
      .select('id, nombre, fecha, monto_total_ars, equipo_id')
      .order('fecha', { ascending: false })
      .limit(80)
      .then(({ data }) => {
        if (!active || !data) return;
        setEgresosOptions(data as EgresoOption[]);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredEgresos = useMemo(() => {
    if (!equipoId) return egresosOptions;
    const match = egresosOptions.filter((e) => e.equipo_id === equipoId || e.equipo_id === null);
    return match.length > 0 ? match : egresosOptions;
  }, [egresosOptions, equipoId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!equipoId) {
      setError('Seleccioná el equipo.');
      return;
    }
    if (!fecha) {
      setError('La fecha es obligatoria.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = {
        equipo_id: equipoId,
        egreso_id: egresoId || null,
        fecha,
        tipo,
        lectura_horometro_o_km: lecturaText.trim() ? parseARNumber(lecturaText) : null,
        proximo_service_en: proximoText.trim() ? parseARNumber(proximoText) : null,
        detalle: detalle.trim() || null,
      };
      if (editing) {
        const { error: dbErr } = await supabase
          .from('mantenimientos')
          .update(payload)
          .eq('id', editing.id);
        if (dbErr) throw dbErr;
      } else {
        const { error: dbErr } = await supabase
          .from('mantenimientos')
          .insert({ ...payload, user_id: user.id });
        if (dbErr) throw dbErr;
      }
      toast.success(editing ? 'Mantenimiento actualizado.' : 'Mantenimiento registrado.');
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el mantenimiento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="mant-eq" className="block text-sm font-semibold text-slate-800 mb-1">
            Equipo <span className="text-red-600">*</span>
          </label>
          <select
            id="mant-eq"
            value={equipoId}
            onChange={(e) => setEquipoId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Seleccionar equipo...</option>
            {activeEquipos.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nombre}
              </option>
            ))}
          </select>
        </div>

        <DateInput id="mant-fecha" label="Fecha" required value={fecha} onChange={setFecha} />
      </div>

      <div>
        <label className="block text-sm font-semibold text-slate-800 mb-1">Tipo de mantenimiento</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTipo('preventivo')}
            className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              tipo === 'preventivo'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Preventivo / Service
          </button>
          <button
            type="button"
            onClick={() => setTipo('correctivo')}
            className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              tipo === 'correctivo'
                ? 'bg-orange-600 text-white border-orange-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Correctivo / Reparación
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="mant-lectura" className="block text-sm font-semibold text-slate-800 mb-1">
            Horómetro o Km actual
          </label>
          <input
            id="mant-lectura"
            type="text"
            inputMode="decimal"
            value={lecturaText}
            onChange={(e) => setLecturaText(e.target.value)}
            placeholder="Ej. 1250"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 font-semibold tabular-nums focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>

        <div>
          <label htmlFor="mant-prox" className="block text-sm font-semibold text-slate-800 mb-1">
            Próximo service en
          </label>
          <input
            id="mant-prox"
            type="text"
            inputMode="decimal"
            value={proximoText}
            onChange={(e) => setProximoText(e.target.value)}
            placeholder="Ej. 1500"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 font-semibold tabular-nums focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>
      </div>

      <div>
        <label htmlFor="mant-egreso" className="block text-sm font-semibold text-slate-800 mb-1">
          Egreso vinculado (opcional)
        </label>
        <select
          id="mant-egreso"
          value={egresoId}
          onChange={(e) => setEgresoId(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        >
          <option value="">Sin vincular a un egreso</option>
          {filteredEgresos.map((eg) => (
            <option key={eg.id} value={eg.id}>
              {isoToAR(eg.fecha)} — {eg.nombre} ({formatARS(eg.monto_total_ars)})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="mant-detalle" className="block text-sm font-semibold text-slate-800 mb-1">
          Detalle técnico
        </label>
        <textarea
          id="mant-detalle"
          rows={3}
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          placeholder="Cambio de aceite, filtros, manguera hidráulica, neumáticos..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-slate-900 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        />
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-200">
        <button
          type="button"
          onClick={onCancel}
          className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm shadow-xs disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {editing ? 'Guardar cambios' : 'Registrar mantenimiento'}
        </button>
      </div>
    </form>
  );
}
