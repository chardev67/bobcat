import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Tag,
  Truck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCatalogos } from '../hooks/useCatalogos';
import { useDolar } from '../hooks/useDolar';
import { useToast } from '../hooks/useToast';
import type {
  CategoriaEgreso,
  Cliente,
  Equipo,
  EquipoEstado,
  EquipoTipo,
  Operador,
  TipoDolarPreferido,
} from '../types/database';
import { EQUIPO_ESTADO_LABELS, EQUIPO_TIPO_LABELS } from '../types/database';
import { Modal } from '../components/Modal';
import { EquipoEstadoBadge, FijoVariableBadge } from '../components/StatusBadge';
import { DateInput } from '../components/DateInput';
import { formatARS, formatARSCompact, parseARNumber } from '../utils/format';
import { isoToAR } from '../utils/dates';

type TabKey = 'equipos' | 'categorias' | 'clientes' | 'operadores' | 'preferencias';

const TABS: { key: TabKey; label: string; icon: typeof Truck }[] = [
  { key: 'equipos', label: 'Equipos', icon: Truck },
  { key: 'categorias', label: 'Categorías', icon: Tag },
  { key: 'clientes', label: 'Clientes', icon: Users },
  { key: 'operadores', label: 'Operadores', icon: UserCheck },
  { key: 'preferencias', label: 'Dólar / App', icon: DollarSign },
];

export function ConfiguracionPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('equipos');

  return (
    <div className="space-y-4">
      {/* Navegación por pestañas táctiles */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold border whitespace-nowrap transition-colors ${
                active
                  ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'equipos' && <EquiposTab />}
      {activeTab === 'categorias' && <CategoriasTab />}
      {activeTab === 'clientes' && <ClientesTab />}
      {activeTab === 'operadores' && <OperadoresTab />}
      {activeTab === 'preferencias' && <PreferenciasTab />}
    </div>
  );
}

/* ============================================================================
 * 1. EQUIPOS
 * ============================================================================ */
function EquiposTab() {
  const { user } = useAuth();
  const { equipos, reload } = useCatalogos();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Equipo | null>(null);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<EquipoTipo>('maquina');
  const [patente, setPatente] = useState('');
  const [estado, setEstado] = useState<EquipoEstado>('activo');
  const [fechaCompra, setFechaCompra] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (item?: Equipo) => {
    setEditing(item ?? null);
    setNombre(item?.nombre ?? '');
    setTipo(item?.tipo ?? 'otro');
    setPatente(item?.patente_o_serie ?? '');
    setEstado(item?.estado ?? 'activo');
    setFechaCompra(item?.fecha_compra ?? '');
    setOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !nombre.trim()) return;
    setSaving(true);
    try {
      const payload = {
        nombre: nombre.trim(),
        tipo,
        patente_o_serie: patente.trim() || null,
        estado,
        fecha_compra: fechaCompra || null,
      };
      if (editing) {
        const { error } = await supabase.from('equipos').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('equipos')
          .insert({ ...payload, user_id: user.id, activo: true });
        if (error) throw error;
      }
      toast.success(editing ? 'Equipo actualizado.' : 'Equipo agregado.');
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar equipo.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (eq: Equipo) => {
    const { error } = await supabase
      .from('equipos')
      .update({ activo: !eq.activo })
      .eq('id', eq.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(eq.activo ? `${eq.nombre} desactivado.` : `${eq.nombre} activado.`);
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Administrá tu maquinaria. Desactivar oculta el equipo en nuevos formularios sin borrar históricos.
        </p>
        <div className="flex gap-2">
          <Link
            to="/mantenimientos"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold text-sm"
          >
            <Wrench className="w-4 h-4" />
            Mantenimientos
          </Link>
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm"
          >
            <Plus className="w-4 h-4" />
            Nuevo equipo
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {equipos.map((eq) => (
          <div
            key={eq.id}
            className={`rounded-2xl border p-4 bg-white shadow-xs ${
              eq.activo ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-slate-900">{eq.nombre}</h3>
                  <EquipoEstadoBadge estado={eq.estado} />
                  {!eq.activo && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                      Desactivado
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-600 space-y-0.5">
                  <div>Tipo: {EQUIPO_TIPO_LABELS[eq.tipo]}</div>
                  {eq.patente_o_serie && <div>Patente / Serie: {eq.patente_o_serie}</div>}
                  {eq.fecha_compra && <div>Compra: {isoToAR(eq.fecha_compra)}</div>}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openModal(eq)}
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                  title="Editar"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleActivo(eq)}
                  className={`p-2 rounded-lg border ${
                    eq.activo
                      ? 'text-amber-700 hover:bg-amber-50 border-amber-200'
                      : 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                  }`}
                  title={eq.activo ? 'Desactivar' : 'Activar'}
                >
                  <Power className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar equipo' : 'Nuevo equipo'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Nombre *</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Martillo hidráulico, Miniexcavadora..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as EquipoTipo)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 bg-white text-slate-900"
              >
                {(Object.keys(EQUIPO_TIPO_LABELS) as EquipoTipo[]).map((k) => (
                  <option key={k} value={k}>
                    {EQUIPO_TIPO_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Estado</label>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value as EquipoEstado)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 bg-white text-slate-900"
              >
                {(Object.keys(EQUIPO_ESTADO_LABELS) as EquipoEstado[]).map((k) => (
                  <option key={k} value={k}>
                    {EQUIPO_ESTADO_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                Patente / N.º de serie
              </label>
              <input
                type="text"
                value={patente}
                onChange={(e) => setPatente(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
              />
            </div>
            <DateInput label="Fecha de compra" value={fechaCompra} onChange={setFechaCompra} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-amber-400 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
 * 2. CATEGORÍAS DE EGRESO
 * ============================================================================ */
function CategoriasTab() {
  const { user } = useAuth();
  const { categorias, reload } = useCatalogos();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CategoriaEgreso | null>(null);
  const [nombre, setNombre] = useState('');
  const [esFijo, setEsFijo] = useState(false);
  const [saving, setSaving] = useState(false);

  const openModal = (item?: CategoriaEgreso) => {
    setEditing(item ?? null);
    setNombre(item?.nombre ?? '');
    setEsFijo(item?.es_fijo ?? false);
    setOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !nombre.trim()) return;
    setSaving(true);
    try {
      const payload = { nombre: nombre.trim(), es_fijo: esFijo };
      if (editing) {
        const { error } = await supabase
          .from('categorias_egreso')
          .update(payload)
          .eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('categorias_egreso')
          .insert({ ...payload, user_id: user.id, activo: true });
        if (error) throw error;
      }
      toast.success(editing ? 'Categoría actualizada.' : 'Categoría creada.');
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar categoría.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (cat: CategoriaEgreso) => {
    const { error } = await supabase
      .from('categorias_egreso')
      .update({ activo: !cat.activo })
      .eq('id', cat.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(cat.activo ? 'Categoría desactivada.' : 'Categoría activada.');
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Marcá como <strong>Fijo</strong> los gastos mensuales recurrentes (ej. seguro, patente).
        </p>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm"
        >
          <Plus className="w-4 h-4" />
          Nueva categoría
        </button>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 shadow-xs overflow-hidden">
        {categorias.map((cat) => (
          <div
            key={cat.id}
            className={`flex items-center justify-between gap-3 px-4 py-3 ${
              cat.activo ? '' : 'opacity-60 bg-slate-50'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold text-sm text-slate-900">{cat.nombre}</span>
              <FijoVariableBadge esFijo={cat.es_fijo} />
              {!cat.activo && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                  Desactivada
                </span>
              )}
            </div>
            <div className="flex gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openModal(cat)}
                className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                title="Editar"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void toggleActivo(cat)}
                className={`p-2 rounded-lg border ${
                  cat.activo
                    ? 'text-amber-700 hover:bg-amber-50 border-amber-200'
                    : 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                }`}
                title={cat.activo ? 'Desactivar' : 'Activar'}
              >
                <Power className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar categoría' : 'Nueva categoría de gasto'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Nombre *</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Peajes, Lavado, Impuestos..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
            />
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
            <div>
              <div className="text-sm font-bold text-slate-900">Es gasto fijo</div>
              <div className="text-xs text-slate-600">
                Activar para costos mensuales fijos (seguro, patente, cochera, etc.).
              </div>
            </div>
            <input
              type="checkbox"
              checked={esFijo}
              onChange={(e) => setEsFijo(e.target.checked)}
              className="w-5 h-5 accent-indigo-600 rounded"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-amber-400 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
 * 3. CLIENTES
 * ============================================================================ */
function ClientesTab() {
  const { user } = useAuth();
  const { clientes, reload } = useCatalogos();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Cliente | null>(null);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [cuit, setCuit] = useState('');
  const [notas, setNotas] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (item?: Cliente) => {
    setEditing(item ?? null);
    setNombre(item?.nombre_razon_social ?? '');
    setTelefono(item?.telefono ?? '');
    setCuit(item?.cuit_o_dni ?? '');
    setNotas(item?.notas ?? '');
    setOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !nombre.trim()) return;
    setSaving(true);
    try {
      const payload = {
        nombre_razon_social: nombre.trim(),
        telefono: telefono.trim() || null,
        cuit_o_dni: cuit.trim() || null,
        notas: notas.trim() || null,
      };
      if (editing) {
        const { error } = await supabase.from('clientes').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('clientes')
          .insert({ ...payload, user_id: user.id, activo: true });
        if (error) throw error;
      }
      toast.success(editing ? 'Cliente actualizado.' : 'Cliente agregado.');
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar cliente.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (c: Cliente) => {
    const { error } = await supabase
      .from('clientes')
      .update({ activo: !c.activo })
      .eq('id', c.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(c.activo ? 'Cliente desactivado.' : 'Cliente activado.');
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Cargá tus clientes frecuentes para seleccionarlos rápido en cada trabajo.
        </p>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm"
        >
          <Plus className="w-4 h-4" />
          Nuevo cliente
        </button>
      </div>

      {clientes.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Todavía no tenés clientes cargados.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clientes.map((c) => (
            <div
              key={c.id}
              className={`rounded-2xl border p-4 bg-white shadow-xs ${
                c.activo ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 truncate">
                      {c.nombre_razon_social}
                    </h3>
                    {!c.activo && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 space-y-0.5">
                    {c.telefono && <div>Tel: {c.telefono}</div>}
                    {c.cuit_o_dni && <div>CUIT / DNI: {c.cuit_o_dni}</div>}
                    {c.notas && <div className="text-slate-500">{c.notas}</div>}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openModal(c)}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleActivo(c)}
                    className={`p-2 rounded-lg border ${
                      c.activo
                        ? 'text-amber-700 hover:bg-amber-50 border-amber-200'
                        : 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar cliente' : 'Nuevo cliente'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Nombre / Razón social *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Teléfono</label>
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">CUIT / DNI</label>
              <input
                type="text"
                value={cuit}
                onChange={(e) => setCuit(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Notas</label>
            <textarea
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-amber-400 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
 * 4. OPERADORES
 * ============================================================================ */
function OperadoresTab() {
  const { user } = useAuth();
  const { operadores, reload } = useCatalogos();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Operador | null>(null);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tarifaText, setTarifaText] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (item?: Operador) => {
    setEditing(item ?? null);
    setNombre(item?.nombre_completo ?? '');
    setTelefono(item?.telefono ?? '');
    setTarifaText(item?.tarifa_hora_ars != null ? String(item.tarifa_hora_ars).replace('.', ',') : '');
    setOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !nombre.trim()) return;
    setSaving(true);
    try {
      const payload = {
        nombre_completo: nombre.trim(),
        telefono: telefono.trim() || null,
        tarifa_hora_ars: tarifaText.trim() ? parseARNumber(tarifaText) : null,
      };
      if (editing) {
        const { error } = await supabase.from('operadores').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('operadores')
          .insert({ ...payload, user_id: user.id, activo: true });
        if (error) throw error;
      }
      toast.success(editing ? 'Operador actualizado.' : 'Operador agregado.');
      setOpen(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar operador.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActivo = async (op: Operador) => {
    const { error } = await supabase
      .from('operadores')
      .update({ activo: !op.activo })
      .eq('id', op.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(op.activo ? 'Operador desactivado.' : 'Operador activado.');
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          La tarifa por hora se pre-completa automáticamente al registrar pagos de operador.
        </p>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold text-sm"
        >
          <Plus className="w-4 h-4" />
          Nuevo operador
        </button>
      </div>

      {operadores.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Todavía no tenés operadores cargados.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {operadores.map((op) => (
            <div
              key={op.id}
              className={`rounded-2xl border p-4 bg-white shadow-xs ${
                op.activo ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 truncate">
                      {op.nombre_completo}
                    </h3>
                    {!op.activo && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 space-y-0.5">
                    {op.tarifa_hora_ars != null && (
                      <div className="font-bold text-emerald-700 tabular-nums">
                        Tarifa: {formatARS(op.tarifa_hora_ars)}/h
                      </div>
                    )}
                    {op.telefono && <div>Tel: {op.telefono}</div>}
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openModal(op)}
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleActivo(op)}
                    className={`p-2 rounded-lg border ${
                      op.activo
                        ? 'text-amber-700 hover:bg-amber-50 border-amber-200'
                        : 'text-emerald-700 hover:bg-emerald-50 border-emerald-200'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar operador' : 'Nuevo operador'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Nombre completo *
            </label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Teléfono</label>
              <input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">
                Tarifa por hora (ARS)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={tarifaText}
                onChange={(e) => setTarifaText(e.target.value)}
                placeholder="Ej. 12000"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-slate-900 tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-amber-400 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================================
 * 5. PREFERENCIAS (Dólar por defecto + estado de cotizaciones)
 * ============================================================================ */
function PreferenciasTab() {
  const { defaultTipoDolar, setDefaultTipoDolar, user } = useAuth();
  const { latestByTipo, syncFromApi, syncing } = useDolar();
  const toast = useToast();

  const opciones: { value: TipoDolarPreferido; title: string; desc: string }[] = [
    { value: 'blue', title: 'Dólar Blue', desc: 'Recomendado por defecto para referencia local.' },
    { value: 'oficial', title: 'Dólar Oficial', desc: 'Tipo de cambio oficial venta.' },
    { value: 'mep', title: 'Dólar MEP', desc: 'Dólar bolsa de referencia financiera.' },
  ];

  const handleSync = async () => {
    const res = await syncFromApi();
    if (res.ok) toast.success(res.message);
    else toast.error(res.message);
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Tipo de dólar por defecto</h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Se usa para pre-cargar nuevos ingresos/egresos y en el chip del encabezado. Siempre
              podés editarlo manualmente en cada carga.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 text-amber-400 text-xs font-bold shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Actualizar ahora'}
          </button>
        </div>

        <div className="space-y-2.5">
          {opciones.map((opt) => {
            const active = defaultTipoDolar === opt.value;
            const cotiz = latestByTipo[opt.value];
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setDefaultTipoDolar(opt.value);
                  toast.success(`Dólar por defecto cambiado a ${opt.title}.`);
                }}
                className={`w-full text-left flex items-center justify-between gap-3 p-4 rounded-xl border-2 transition-colors ${
                  active
                    ? 'border-amber-500 bg-amber-50/60'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{opt.title}</div>
                  <div className="text-xs text-slate-600">{opt.desc}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-extrabold text-slate-900 tabular-nums">
                    {cotiz ? formatARSCompact(cotiz.valor_venta) : 'Sin dato'}
                  </div>
                  {cotiz && (
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {isoToAR(cotiz.fecha)}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-2">
        <h3 className="text-sm font-extrabold text-slate-900">Cuenta y sincronización</h3>
        <p className="text-xs text-slate-600">
          Sesión iniciada como <strong>{user?.email}</strong>. Todos tus datos están protegidos por
          RLS en Supabase y se sincronizan automáticamente en tus dispositivos.
        </p>
        <div className="pt-1">
          <Link
            to="/mantenimientos"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 hover:text-amber-800"
          >
            <Wrench className="w-3.5 h-3.5" />
            Ir al historial de mantenimientos →
          </Link>
        </div>
      </div>
    </div>
  );
}
