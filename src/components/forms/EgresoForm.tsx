import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useCatalogos } from '../../hooks/useCatalogos';
import { useDolar } from '../../hooks/useDolar';
import { useToast } from '../../hooks/useToast';
import type {
  Egreso,
  EgresoWritePayload,
  TipoCalculo,
  TipoDolar,
} from '../../types/database';
import { DateInput } from '../DateInput';
import { HoursInput } from '../HoursInput';
import { DolarInput } from '../DolarInput';
import { FijoVariableBadge } from '../StatusBadge';
import { getTodayISO, isoToAR } from '../../utils/dates';
import { formatARS, formatUSD, parseARNumber } from '../../utils/format';

export interface EgresoPreset {
  ingreso_id?: string;
  operador_id?: string | null;
  categoria_nombre?: string;
  fecha?: string;
  nombre?: string;
  horas_trabajadas?: number;
  tipo_calculo?: TipoCalculo;
}

interface EgresoFormProps {
  editing?: Egreso | null;
  preset?: EgresoPreset | null;
  onSaved: () => void;
  onCancel: () => void;
}

interface IngresoOption {
  id: string;
  nombre: string;
  fecha: string;
}

export function EgresoForm({ editing, preset, onSaved, onCancel }: EgresoFormProps) {
  const { user, defaultTipoDolar } = useAuth();
  const { equipos, categorias, operadores } = useCatalogos();
  const { getRateForDate, syncFromApi, syncing } = useDolar();
  const toast = useToast();

  const activeEquipos = useMemo(
    () => equipos.filter((e) => e.activo || e.id === editing?.equipo_id),
    [equipos, editing]
  );
  const activeCategorias = useMemo(
    () => categorias.filter((c) => c.activo || c.id === editing?.categoria_id),
    [categorias, editing]
  );
  const activeOperadores = useMemo(
    () =>
      operadores.filter(
        (o) => o.activo || o.id === editing?.operador_id || o.id === preset?.operador_id
      ),
    [operadores, editing, preset]
  );

  const initialCategoriaId = useMemo(() => {
    if (editing?.categoria_id) return editing.categoria_id;
    if (preset?.categoria_nombre) {
      const found = categorias.find(
        (c) => c.nombre.toLowerCase() === preset.categoria_nombre!.toLowerCase()
      );
      if (found) return found.id;
    }
    return '';
  }, [editing, preset, categorias]);

  const initialOperadorId = editing?.operador_id ?? preset?.operador_id ?? '';
  const initialOperadorTarifa = useMemo(() => {
    if (editing) return '';
    if (!initialOperadorId) return '';
    const op = operadores.find((o) => o.id === initialOperadorId);
    return op?.tarifa_hora_ars ? String(op.tarifa_hora_ars).replace('.', ',') : '';
  }, [editing, initialOperadorId, operadores]);

  const [nombre, setNombre] = useState(editing?.nombre ?? preset?.nombre ?? '');
  const [fecha, setFecha] = useState(editing?.fecha ?? preset?.fecha ?? getTodayISO());
  const [categoriaId, setCategoriaId] = useState(initialCategoriaId);
  const [equipoId, setEquipoId] = useState(editing?.equipo_id ?? '');
  const [operadorId, setOperadorId] = useState(initialOperadorId);
  const [ingresoId, setIngresoId] = useState(editing?.ingreso_id ?? preset?.ingreso_id ?? '');
  const [comprobanteNro, setComprobanteNro] = useState(editing?.comprobante_nro ?? '');
  const [descripcion, setDescripcion] = useState(editing?.descripcion ?? '');

  const [tipoCalculo, setTipoCalculo] = useState<TipoCalculo>(
    editing?.tipo_calculo ?? preset?.tipo_calculo ?? 'fijo'
  );
  const [montoFijoText, setMontoFijoText] = useState(
    editing?.monto_fijo_ars != null ? String(editing.monto_fijo_ars).replace('.', ',') : ''
  );
  const [valorHoraText, setValorHoraText] = useState(
    editing?.valor_hora_ars != null
      ? String(editing.valor_hora_ars).replace('.', ',')
      : initialOperadorTarifa
  );
  const [horasTrabajadas, setHorasTrabajadas] = useState<number>(
    Number(editing?.horas_trabajadas ?? preset?.horas_trabajadas ?? 0)
  );

  const [tipoDolar, setTipoDolar] = useState<TipoDolar>(editing?.tipo_dolar ?? defaultTipoDolar);
  const [valorDolarText, setValorDolarText] = useState<string>(
    editing?.valor_dolar_ars != null ? String(editing.valor_dolar_ars).replace('.', ',') : ''
  );
  const [cotizacionFecha, setCotizacionFecha] = useState<string | null>(null);
  const [loadingRate, setLoadingRate] = useState(false);
  const [dolarDirty, setDolarDirty] = useState(Boolean(editing));

  const [ingresosOptions, setIngresosOptions] = useState<IngresoOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Sincronizar categoría preset si catálogos llegaron después
  useEffect(() => {
    if (!categoriaId && initialCategoriaId) {
      setCategoriaId(initialCategoriaId);
    }
  }, [categoriaId, initialCategoriaId]);

  // Cargar últimos trabajos para vincular opcionalmente
  useEffect(() => {
    let active = true;
    supabase
      .from('ingresos')
      .select('id, nombre, fecha')
      .order('fecha', { ascending: false })
      .limit(60)
      .then(({ data }) => {
        if (!active || !data) return;
        setIngresosOptions(data as IngresoOption[]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Pre-llenar dólar automáticamente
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

  const handleOperadorChange = (nextId: string) => {
    setOperadorId(nextId);
    if (!valorHoraText.trim() && nextId) {
      const op = operadores.find((o) => o.id === nextId);
      if (op?.tarifa_hora_ars) {
        setValorHoraText(String(op.tarifa_hora_ars).replace('.', ','));
      }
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

  const selectedCategoria = categorias.find((c) => c.id === categoriaId);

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
    if (!nombre.trim()) next.nombre = 'Ingresá un nombre o concepto del gasto.';
    if (!fecha) next.fecha = 'La fecha es obligatoria.';
    if (!categoriaId) next.categoria = 'Seleccioná una categoría de gasto.';
    if (tipoCalculo === 'fijo' && (!montoFijoText.trim() || montoFijoNum < 0)) {
      next.monto = 'Ingresá un monto fijo válido.';
    }
    if (tipoCalculo === 'por_hora') {
      if (!valorHoraText.trim() || valorHoraNum <= 0) {
        next.monto = 'Ingresá un valor por hora mayor a 0.';
      }
      if (horasTrabajadas <= 0) {
        next.horas = 'Ingresá las horas trabajadas.';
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
      const payload: EgresoWritePayload = {
        equipo_id: equipoId || null,
        categoria_id: categoriaId,
        ingreso_id: ingresoId || null,
        operador_id: operadorId || null,
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        comprobante_nro: comprobanteNro.trim() || null,
        fecha,
        tipo_calculo: tipoCalculo,
        monto_fijo_ars: tipoCalculo === 'fijo' ? montoFijoNum : null,
        valor_hora_ars: tipoCalculo === 'por_hora' ? valorHoraNum : null,
        horas_trabajadas: horasTrabajadas,
        valor_dolar_ars: valorDolarNum,
        tipo_dolar: tipoDolar,
      };

      if (editing) {
        const { error } = await supabase.from('egresos').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('egresos').insert({ ...payload, user_id: user.id });
        if (error) throw error;
      }

      toast.success(editing ? 'Egreso actualizado.' : 'Egreso registrado.');
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el egreso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Nombre */}
      <div>
        <label htmlFor="eg-nombre" className="block text-sm font-semibold text-slate-800 mb-1">
          Concepto / Nombre del gasto <span className="text-red-600">*</span>
        </label>
        <input
          id="eg-nombre"
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Gasoil 60L, Service filtro hidráulico..."
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 ${
            errors.nombre
              ? 'border-red-400 focus:ring-red-200'
              : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
          }`}
        />
        {errors.nombre && <p className="mt-1 text-xs font-medium text-red-600">{errors.nombre}</p>}
      </div>

      {/* Fecha y Categoría */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DateInput
          id="eg-fecha"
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
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="eg-cat" className="text-sm font-semibold text-slate-800">
              Categoría <span className="text-red-600">*</span>
            </label>
            {selectedCategoria && <FijoVariableBadge esFijo={selectedCategoria.es_fijo} />}
          </div>
          <select
            id="eg-cat"
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            className={`w-full rounded-xl border bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 ${
              errors.categoria
                ? 'border-red-400 focus:ring-red-200'
                : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
            }`}
          >
            <option value="">Seleccionar categoría...</option>
            {activeCategorias.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.nombre} ({cat.es_fijo ? 'Fijo' : 'Variable'})
              </option>
            ))}
          </select>
          {errors.categoria && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.categoria}</p>
          )}
        </div>
      </div>

      {/* Equipo */}
      <div>
        <label htmlFor="eg-equipo" className="block text-sm font-semibold text-slate-800 mb-1">
          Equipo asociado
        </label>
        <select
          id="eg-equipo"
          value={equipoId}
          onChange={(e) => setEquipoId(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        >
          <option value="">General / Sin equipo</option>
          {activeEquipos.map((eq) => (
            <option key={eq.id} value={eq.id}>
              {eq.nombre}
            </option>
          ))}
        </select>
      </div>

      {/* Tipo de cálculo */}
      <div>
        <label className="block text-sm font-semibold text-slate-800 mb-1">Modalidad de cálculo</label>
        <div className="grid grid-cols-2 gap-2">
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
          <button
            type="button"
            onClick={() => setTipoCalculo('por_hora')}
            className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
              tipoCalculo === 'por_hora'
                ? 'bg-slate-900 text-amber-400 border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Por hora (operador)
          </button>
        </div>
      </div>

      {/* Valor */}
      <div>
        <label htmlFor="eg-monto" className="block text-sm font-semibold text-slate-800 mb-1">
          {tipoCalculo === 'por_hora' ? 'Valor por hora (ARS)' : 'Monto total (ARS)'}{' '}
          <span className="text-red-600">*</span>
        </label>
        <div className="relative flex items-center">
          <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-slate-500">
            $
          </span>
          <input
            id="eg-monto"
            type="text"
            inputMode="decimal"
            value={tipoCalculo === 'por_hora' ? valorHoraText : montoFijoText}
            onChange={(e) =>
              tipoCalculo === 'por_hora'
                ? setValorHoraText(e.target.value)
                : setMontoFijoText(e.target.value)
            }
            placeholder={tipoCalculo === 'por_hora' ? 'Ej. 12000' : 'Ej. 85000'}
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

      {/* Horas si es por hora */}
      {tipoCalculo === 'por_hora' && (
        <div>
          <HoursInput value={horasTrabajadas} onChange={setHorasTrabajadas} label="Horas pagas *" />
          {errors.horas && <p className="mt-1 text-xs font-medium text-red-600">{errors.horas}</p>}
        </div>
      )}

      {/* Cotización del dólar */}
      <DolarInput
        tipoDolar={tipoDolar}
        onTipoDolarChange={(next) => {
          setTipoDolar(next);
          if (next !== 'manual') setDolarDirty(false);
        }}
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
          <div className="text-lg font-extrabold text-red-300 tabular-nums mt-0.5">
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
        {tipoCalculo === 'por_hora' && (
          <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 sm:border-l border-slate-700 pt-2 sm:pt-0 sm:pl-3">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Costo hora USD
            </div>
            <div className="text-lg font-extrabold text-slate-100 tabular-nums mt-0.5">
              {precioHoraUSD !== null ? `${formatUSD(precioHoraUSD)}/h` : '—'}
            </div>
          </div>
        )}
      </div>

      {/* Operador y Trabajo vinculado */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="eg-op" className="block text-sm font-semibold text-slate-800 mb-1">
            Operador (opcional)
          </label>
          <select
            id="eg-op"
            value={operadorId}
            onChange={(e) => handleOperadorChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Sin operador</option>
            {activeOperadores.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre_completo}
                {o.tarifa_hora_ars ? ` (${formatARS(o.tarifa_hora_ars)}/h)` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="eg-ing" className="block text-sm font-semibold text-slate-800 mb-1">
            Trabajo vinculado (opcional)
          </label>
          <select
            id="eg-ing"
            value={ingresoId}
            onChange={(e) => setIngresoId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 font-medium focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          >
            <option value="">Sin vincular</option>
            {ingresosOptions.map((ing) => (
              <option key={ing.id} value={ing.id}>
                {isoToAR(ing.fecha)} — {ing.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Comprobante */}
      <div>
        <label htmlFor="eg-comp" className="block text-sm font-semibold text-slate-800 mb-1">
          N.º de comprobante / Factura (opcional)
        </label>
        <input
          id="eg-comp"
          type="text"
          value={comprobanteNro}
          onChange={(e) => setComprobanteNro(e.target.value)}
          placeholder="Ej. FC-A 0001-00004521"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
        />
      </div>

      {/* Descripción */}
      <div>
        <label htmlFor="eg-desc" className="block text-sm font-semibold text-slate-800 mb-1">
          Notas / Descripción (opcional)
        </label>
        <textarea
          id="eg-desc"
          rows={2}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Proveedor, observaciones..."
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
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-xs disabled:opacity-60"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {editing ? 'Guardar cambios' : 'Registrar egreso'}
        </button>
      </div>
    </form>
  );
}
