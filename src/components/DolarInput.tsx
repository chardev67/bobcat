import { RefreshCw } from 'lucide-react';
import type { TipoDolar } from '../types/database';
import { formatARSCompact } from '../utils/format';
import { isoToAR } from '../utils/dates';

interface DolarInputProps {
  tipoDolar: TipoDolar;
  onTipoDolarChange: (tipo: TipoDolar) => void;
  valorDolarText: string;
  onValorDolarTextChange: (val: string) => void;
  valorDolarNum: number;
  cotizacionFecha: string | null;
  onRefresh: () => void;
  syncing: boolean;
  loadingRate?: boolean;
  error?: string;
}

const TIPOS_SELECTOR: { value: TipoDolar; label: string }[] = [
  { value: 'blue', label: 'Blue' },
  { value: 'oficial', label: 'Oficial' },
  { value: 'mep', label: 'MEP' },
  { value: 'manual', label: 'Manual' },
];

export function DolarInput({
  tipoDolar,
  onTipoDolarChange,
  valorDolarText,
  onValorDolarTextChange,
  valorDolarNum,
  cotizacionFecha,
  onRefresh,
  syncing,
  loadingRate,
  error,
}: DolarInputProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-sm font-semibold text-slate-800">Cotización dólar (snapshot)</span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:opacity-50"
          title="Actualizar cotizaciones desde la API"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'Actualizando...' : 'Actualizar'}
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5 mb-2.5">
        {TIPOS_SELECTOR.map((opt) => {
          const active = tipoDolar === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onTipoDolarChange(opt.value)}
              className={`py-2 px-1 rounded-lg text-xs font-bold border transition-colors ${
                active
                  ? 'bg-slate-900 text-amber-400 border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-sm font-semibold text-slate-500">
          $
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={valorDolarText}
          onChange={(e) => onValorDolarTextChange(e.target.value)}
          placeholder="Ej. 1550"
          className={`w-full rounded-xl border bg-white pl-7 pr-16 py-2.5 text-slate-900 font-bold tabular-nums focus:outline-none focus:ring-2 ${
            error
              ? 'border-red-400 focus:ring-red-200'
              : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
          }`}
        />
        <span className="pointer-events-none absolute right-3.5 text-xs font-semibold text-slate-500">
          ARS
        </span>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="font-medium tabular-nums">
          {valorDolarNum > 0
            ? `1 USD = ${formatARSCompact(valorDolarNum)} ARS`
            : 'Ingresá una cotización mayor a 0'}
        </span>
        {loadingRate ? (
          <span className="text-slate-500">Buscando cotización...</span>
        ) : cotizacionFecha && tipoDolar !== 'manual' ? (
          <span className="text-slate-500">Ref. {isoToAR(cotizacionFecha)}</span>
        ) : (
          <span className="text-slate-500">Editable manualmente</span>
        )}
      </div>

      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
