import { Clock } from 'lucide-react';
import { decimalToHM, hmToDecimal } from '../utils/hours';

interface HoursInputProps {
  value: number; // decimal guardado en DB (ej. 1.50)
  onChange: (decimal: number) => void;
  label?: string;
  helperText?: string;
  showQuickChips?: boolean;
}

const QUICK_OPTIONS = [
  { label: '30m', h: 0, m: 30 },
  { label: '1h', h: 1, m: 0 },
  { label: '1h 30m', h: 1, m: 30 },
  { label: '2h', h: 2, m: 0 },
  { label: '4h', h: 4, m: 0 },
  { label: '8h', h: 8, m: 0 },
];

export function HoursInput({
  value,
  onChange,
  label = 'Horas trabajadas',
  helperText,
  showQuickChips = true,
}: HoursInputProps) {
  const { hours, minutes } = decimalToHM(value);

  const handleHours = (raw: string) => {
    const h = raw === '' ? 0 : Math.max(0, Math.min(9999, parseInt(raw, 10) || 0));
    onChange(hmToDecimal(h, minutes));
  };

  const handleMinutes = (raw: string) => {
    let m = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    if (m >= 60) {
      const extraH = Math.floor(m / 60);
      m = m % 60;
      onChange(hmToDecimal(hours + extraH, m));
      return;
    }
    onChange(hmToDecimal(hours, m));
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <Clock className="w-4 h-4 text-slate-500" />
          {label}
        </label>
        <span className="text-xs font-semibold text-slate-600 tabular-nums bg-slate-100 px-2 py-0.5 rounded-md">
          {value.toFixed(2).replace('.', ',')} h decimal
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="relative">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            value={hours === 0 ? '' : hours}
            placeholder="0"
            onChange={(e) => handleHours(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-12 py-2.5 text-slate-900 font-semibold tabular-nums focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
            hs
          </span>
        </div>

        <div className="relative">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={59}
            step={5}
            value={minutes === 0 ? '' : minutes}
            placeholder="0"
            onChange={(e) => handleMinutes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-12 py-2.5 text-slate-900 font-semibold tabular-nums focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
            min
          </span>
        </div>
      </div>

      {showQuickChips && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_OPTIONS.map((opt) => {
            const dec = hmToDecimal(opt.h, opt.m);
            const active = Math.abs(value - dec) < 0.005;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => onChange(dec)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-slate-900 text-amber-400 border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {helperText && <p className="mt-1.5 text-xs text-slate-500">{helperText}</p>}
    </div>
  );
}
