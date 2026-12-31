import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Loader2, Truck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useCatalogos } from '../../hooks/useCatalogos';
import { useDolar } from '../../hooks/useDolar';
import { useToast } from '../../hooks/useToast';
import type {
  EstadoPago,
  Ingreso,
  IngresoWritePayload,
  TipoCalculo,
  TipoDolar,
} from '../../types/database';
import { ESTADO_PAGO_LABELS } from '../../types/database';
import { DateInput } from '../DateInput';
import { HoursInput } from '../HoursInput';
import { DolarInput } from '../DolarInput';
import { getTodayISO } from '../../utils/dates';
import { formatARS, formatUSD, parseARNumber } from '../../utils/format';

interface IngresoFormProps {
  editing?: Ingreso | null;
  onSaved: () => void;
  onCancel: () => void;
}

export function IngresoForm({ editing, onSaved, onCancel }: IngresoFormProps) {
  const { user, defaultTipoDolar } = useAuth();
  const { equipos, clientes, operadores } = useCatalogos();
  const { getRateForDate, syncFromApi, syncing } = useDolar();
  const toast = useToast();

  const activeEquipos = useMemo(
    () =>
      equipos.filter(
        (e) => e.activo || editing?.ingreso_equipos?.some((ie) => ie.equipo_id === e.id)
      ),
    [equipos, editing]
  );
  const activeClientes = useMemo(
    () => clientes.filter((c) => c.activo || c.id === editing?.cliente_id),
    [clientes, editing]
  );
  const activeOperadores = useMemo(
    () => operadores.filter((o) => o.activo || o.id === editing?.operador_id),
    [operadores, editing]
  );

  const [nombre, setNombre] = useState(editing?.nombre ?? '');
  const [fecha, setFecha] = useState(editing?.fecha ?? getTodayISO());
  const [tipoCalculo, setTipoCalculo] = useState<TipoCalculo>(editing?.tipo_calculo ?? 'por_hora');
  const [montoFijoText, setMontoFijoText] = useState(
    editing?.monto_fijo_ars != null ? String(editing.monto_fijo_ars).replace('.', ',') : ''
  );
  const [valorHoraText, setValorHoraText] = useState(
    editing?.valor_hora_ars != null ? String(editing.valor_hora_ars).replace('.', ',') : ''
  );
  const [horasTrabajadas, setHorasTrabajadas] = useState<number>(
    Number(editing?.horas_trabajadas ?? 0)
  );
  const [tipoDolar, setTipoDolar] = useState<TipoDolar>(editing?.tipo_dolar ?? defaultTipoDolar);
  const [valorDolarText, setValorDolarText] = useState<string>(
    editing?.valor_dolar_ars != null ? String(editing.valor_dolar_ars).replace('.', ',') : ''
  );
  const [cotizacionFecha, setCotizacionFecha] = useState<string | null>(null);
  const [loadingRate, setLoadingRate] = useState(false);
  const [dolarDirty, setDolarDirty] = useState(Boolean(editing));

  const [selectedEquipoIds, setSelectedEquipoIds] = useState<string[]>(() => {
    if (editing?.ingreso_equipos?.length) {
      return editing.ingreso_equipos.map((ie) => ie.equipo_id);
    }
    return [];
  });
  const [clienteId, setClienteId] = useState(editing?.cliente_id ?? '');
  const [operadorId, setOperadorId] = useState(editing?.operador_id ?? '');
  const [ubicacion, setUbicacion] = useState(editing?.ubicacion ?? '');
  const [estadoPago, setEstadoPago] = useState<EstadoPago>(editing?.estado_pago ?? 'cobrado');
  const [descripcion, setDescripcion] = useState(editing?.descripcion ?? '');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Pre-buscar cotización al abrir nuevo ingreso o al cambiar fecha/tipo (si no fue editado manualmente)
  useEffect(() => {
    if (tipoDolar === 'manual' || !fecha || dolarDirty) return;
    let active = true;
    setLoadingRate(true);
    getRateForDate(fecha, tipoDolar)
      .then((cotiz) => {
        if (!active) return;
        if (cotiz) {
          setValorDolarText(String(cotiz.valor_venta).replace('.', ','));
          setCotizacionFecha(cotiz.fecha);
        } else {
          setCotizacionFecha(null);
        }
      })
      .finally(() => {
        if (active) setLoadingRate(false);
      });
    return () => {
      active = false;
    };
  }, [fecha, tipoDolar, dolarDirty, getRateForDate]);

  const handleTipoDolarChange = (nextTipo: TipoDolar) => {
    setTipoDolar(nextTipo);
    if (nextTipo !== 'manual') {
      setDolarDirty(false);
    }
  };

  const handleRefreshDolar = async () => {
    const res = await syncFromApi();
    if (res.ok) {
      toast.success(res.message);
      if (tipoDolar !== 'manual' && fecha) {
        const cotiz = await getRateForDate(fecha, tipoDolar);
        if (cotiz) {
          setValorDolarText(String(cotiz.valor_venta).replace('.', ','));
          setCotizacionFecha(cotiz.fecha);
          setDolarDirty(false);
        }
      }
    } else {
      toast.error(res.message);
    }
  };

  const toggleEquipo = (id: string) => {
    setSelectedEquipoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Vista previa en vivo
  const montoFijoNum = parseARNumber(montoFijoText);
  const valorHoraNum = parseARNumber(valorHoraText);
  const valorDolarNum = parseARNumber(valorDolarText);

  const totalARS =
    tipoCalculo === 'por_hora'
      ? Math.round(valorHoraNum * horasTrabajadas * 100) / 100
      : Math.round(montoFijoNum * 100) / 100;
  const totalUSD =
    valorDolarNum > 0 ? Math.round((totalARS / valorDolarNum) * 100) / 100 : 0;
  const precioHoraUSD =
    valorDolarNum > 0
      ? tipoCalculo === 'por_hora' && valorHoraNum > 0
        ? Math.round((valorHoraNum / valorDolarNum) * 100) / 100
        : horasTrabajadas > 0
        ? Math.round((totalUSD / horasTrabajadas) * 100) / 100
        : null
      : null;

  const validate = () => {
    const next: Record<string, string> = {};
    if (!nombre.trim()) next.nombre = 'Ingresá un nombre o referencia del trabajo.';
    if (!fecha) next.fecha = 'La fecha es obligatoria.';
    if (tipoCalculo === 'fijo' && (!montoFijoText.trim() || montoFijoNum < 0)) {
      next.monto = 'Ingresá un monto fijo válido.';
    }
    if (tipoCalculo === 'por_hora') {
      if (!valorHoraText.trim() || valorHoraNum <= 0) {
        next.monto = 'Ingresá un valor por hora mayor a 0.';
      }
      if (horasTrabajadas <= 0) {
        next.horas = 'Ingresá al menos algunos minutos trabajados.';
      }
    }
    if (valorDolarNum <= 0) {
      next.dolar = 'La cotización del dólar debe ser mayor a 0.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!validate()) return;

    setSaving(true);
    try {
      const payload: IngresoWritePayload = {
        cliente_id: clienteId || null,
        operador_id: operadorId || null,
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        ubicacion: ubicacion.trim() || null,
        estado_pago: estadoPago,
        fecha,
        tipo_calculo: tipoCalculo,
        monto_fijo_ars: tipoCalculo === 'fijo' ? montoFijoNum : null,
        valor_hora_ars: tipoCalculo === 'por_hora' ? valorHoraNum : null,
        horas_trabajadas: horasTrabajadas,
        valor_dolar_ars: valorDolarNum,
        tipo_dolar: tipoDolar,
      };

      let ingresoId = editing?.id;

      if (editing) {
        const { error } = await supabase
          .from('ingresos')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('ingresos')
          .insert({ ...payload, user_id: user.id })
          .select('id')
          .single();
        if (error) throw error;
        ingresoId = (data as { id: string }).id;
      }

      // Sincronizar tabla puente ingreso_equipos
      if (ingresoId) {
        const { error: delErr } = await supabase
          .from('ingreso_equipos')
          .delete()
          .eq('ingreso_id', ingresoId);
        if (delErr) throw delErr;

        if (selectedEquipoIds.length > 0) {
          const links = selectedEquipoIds.map((equipo_id) => ({
            ingreso_id: ingresoId!,
            equipo_id,
          }));
          const { error: insErr } = await supabase.from('ingreso_equipos').insert(links);
          if (insErr) throw insErr;
        }
      }

      toast.success(editing ? 'Ingreso actualizado.' : 'Ingreso registrado.');
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el ingreso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Nombre / Referencia */}
      <div>
        <label htmlFor="ing-nombre" className="block text-sm font-semibold text-slate-800 mb-1">
          Nombre / Referencia del trabajo <span className="text-red-600">*</span>
        </label>
        <input
          id="ing-nombre"
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Nivelación lote calle San Martín"
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 ${
            errors.nombre
              ? 'border-red-400 focus:ring-red-200'
              : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
          }`}
        />
        {errors.nombre && <p className="mt-1 text-xs font-medium text-red-600">{errors.nombre}</p>}
      </div>

      {/* Fecha y Estado de pago */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DateInput
          id="ing-fecha"
          label="Fecha"
          required
          value={fecha}
          onChange={(iso) => {
            setFecha(iso);
            if (tipoDolar !== 'manual') setDolarDirty(false);
          }}
          error={errors.fecha}
        />
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1">Estado de pago</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['cobrado', 'pendiente', 'parcial'] as EstadoPago[]).map((st) => {
              const active = estadoPago === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEstadoPago(st)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? st === 'cobrado'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : st === 'pendiente'
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {ESTADO_PAGO_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tipo de cálculo */}
      <div>
        <label className="block text-sm font-semibold text-slate-800 mb-1">Modalidad de cobro</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTipoCalculo('por_hora')}
            className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              tipoCalculo === 'por_hora'
                ? 'bg-slate-900 text-amber-400 border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Por hora
          </button>
          <button
            type="button"
            onClick={() => setTipoCalculo('fijo')}
            className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              tipoCalculo === 'fijo'
                ? 'bg-slate-900 text-amber-400 border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Monto fijo
          </button>
        </div>
      </div>

      {/* Valor hora o monto fijo */}
      <div>
        <label htmlFor="ing-monto" className="block text-sm font-semibold text-slate-800 mb-1">
          {tipoCalculo === 'por_hora' ? 'Valor por hora (ARS)' : 'Monto fijo total (ARS)'}{' '}
          <span className="text-red-600">*</span>
        </label>
        <div className="relative flex items-center">
          <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-slate-500">
            $
          </span>
          <input
            id="ing-monto"
            type="text"
            inputMode="decimal"
            value={tipoCalculo === 'por_hora' ? valorHoraText : montoFijoText}
            onChange={(e) =>
              tipoCalculo === 'por_hora'
                ? setValorHoraText(e.target.value)
                : setMontoFijoText(e.target.value)
            }
            placeholder={tipoCalculo === 'por_hora' ? 'Ej. 65000' : 'Ej. 155000'}
            className={`w-full rounded-xl border bg-white pl-7 pr-14 py-2.5 text-slate-900 font-bold tabular-nums focus:outline-none focus:ring-2 ${
              errors.monto
                ? 'border-red-400 focus:ring-red-200'
                : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
            }`}
          />
          <span className="pointer-events-none absolute right-3.5 text-xs font-semibold text-slate-500">
            {tipoCalculo === 'por_hora' ? 'ARS/h' : 'ARS'}
          </span>
        </div>
        {errors.monto && <p className="mt-1 text-xs font-medium text-red-600">{errors.monto}</p>}
      </div>

      {/* Horas trabajadas (editable incluso en modo fijo) */}
      <div>
        <HoursInput
          value={horasTrabajadas}
          onChange={setHorasTrabajadas}
          label={
            tipoCalculo === 'fijo'
              ? 'Horas trabajadas (opcional, registra desgaste)'
              : 'Horas trabajadas *'
          }
          helperText={
            tipoCalculo === 'fijo'
              ? 'En monto fijo no altera el cobro total, pero suma al desgaste y control de horas.'
              : undefined
          }
        />
        {errors.horas && <p className="mt-1 text-xs font-medium text-red-600">{errors.horas}</p>}
      </div>

      {/* Cotización del dólar */}
      <DolarInput
        tipoDolar={tipoDolar}
        onTipoDolarChange={handleTipoDolarChange}
        valorDolarText={valorDolarText}
        onValorDolarTextChange={(val) => {
          setValorDolarText(val);
          setDolarDirty(true);
        }}
        valorDolarNum={valorDolarNum}
        cotizacionFecha={cotizacionFecha}
        onRefresh={handleRefreshDolar}
        syncing={syncing}
        loadingRate={loadingRate}
        error={errors.dolar}
      />

      {/* Vista previa en vivo */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 shadow-sm">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Total ARS
          </div>
          <div className="text-lg font-extrabold text-white tabular-nums mt-0.5">
            {formatARS(totalARS)}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Total USD
          </div>
          <div className="text-lg font-extrabold text-amber-400 tabular-nums mt-0.5">
            {formatUSD(totalUSD)}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 sm:border-l border-slate-700 pt-2 sm:pt-0 sm:pl-3">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Valor hora USD
          </div>
          <div className="text-lg font-extrabold text-emerald-400 tabular-nums mt-0.5">
            {precioHoraUSD !== null ? `${formatUSD(precioHoraUSD)}/h` : '—'}
          </div>
        </div>
      </div>

      {/* Equipos asociados (chips multiselección) */}
      <div>
        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 mb-2">
          <Truck className="w-4 h-4 text-slate-500" />
          Equipos utilizados (podés elegir varios)
        </div>
        {activeEquipos.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3 border border-slate-200">
            No tenés equipos cargados. Podés crearlos en Configuración.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {activeEquipos.map((eq) => {
              const selected = selectedEquipoIds.includes(eq.id);
              return (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() => toggleEquipo(eq.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                    selected
                      ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {selected && <Check className="w-4 h-4 stroke-[2.5]" />}
                  {eq.nombre}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Cliente y Operador */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="ing-cliente" className="block text-sm font-semibold text-slate-800 mb-1">
            Cliente (opcional)
          </label>
          <select
            id="ing-cliente"
            value={clienteId}
            onChange={(e) => setClienteId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Sin cliente asignado</option>
            {activeClientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_razon_social}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ing-operador" className="block text-sm font-semibold text-slate-800 mb-1">
            Operador (opcional)
          </label>
          <select
            id="ing-operador"
            value={operadorId}
            onChange={(e) => setOperadorId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Sin operador asignado</option>
            {activeOperadores.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre_completo}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ubicación */}
      <div>
        <label htmlFor="ing-ubicacion" className="block text-sm font-semibold text-slate-800 mb-1">
          Ubicación / Obra (opcional)
        </label>
        <input
          id="ing-ubicacion"
          type="text"
          value={ubicacion}
          onChange={(e) => setUbicacion(e.target.value)}
          placeholder="Ej. Barrio Los Álamos, Lote 14"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        />
      </div>

      {/* Descripción */}
      <div>
        <label htmlFor="ing-desc" className="block text-sm font-semibold text-slate-800 mb-1">
          Notas / Descripción (opcional)
        </label>
        <textarea
          id="ing-desc"
          rows={2}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Detalle del trabajo realizado..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-slate-900 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        />
      </div>

      {/* Botones */}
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
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {editing ? 'Guardar cambios' : 'Registrar ingreso'}
        </button>
      </div>
    </form>
  );
}
