import type { EstadoPago, EquipoEstado, TipoMantenimiento } from '../types/database';
import { ESTADO_PAGO_LABELS, EQUIPO_ESTADO_LABELS } from '../types/database';

export function EstadoPagoBadge({ estado }: { estado: EstadoPago }) {
  const styles: Record<EstadoPago, string> = {
    cobrado: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    pendiente: 'bg-amber-50 text-amber-800 border-amber-300',
    parcial: 'bg-sky-50 text-sky-800 border-sky-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${styles[estado]}`}
    >
      {ESTADO_PAGO_LABELS[estado]}
    </span>
  );
}

export function FijoVariableBadge({ esFijo }: { esFijo: boolean }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
        esFijo
          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
          : 'bg-teal-50 text-teal-800 border-teal-200'
      }`}
    >
      {esFijo ? 'Fijo' : 'Variable'}
    </span>
  );
}

export function EquipoEstadoBadge({ estado }: { estado: EquipoEstado }) {
  const styles: Record<EquipoEstado, string> = {
    activo: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    'en mantenimiento': 'bg-amber-50 text-amber-800 border-amber-300',
    inactivo: 'bg-slate-100 text-slate-600 border-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${styles[estado]}`}
    >
      {EQUIPO_ESTADO_LABELS[estado]}
    </span>
  );
}

export function MantenimientoTipoBadge({ tipo }: { tipo: TipoMantenimiento }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
        tipo === 'preventivo'
          ? 'bg-sky-50 text-sky-800 border-sky-200'
          : 'bg-orange-50 text-orange-800 border-orange-200'
      }`}
    >
      {tipo === 'preventivo' ? 'Preventivo' : 'Correctivo'}
    </span>
  );
}
