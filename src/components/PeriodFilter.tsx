import { DateInput } from './DateInput';
import { PERIOD_PRESET_LABELS, type DateRange, type PeriodPreset } from '../utils/dates';

interface PeriodFilterProps {
  preset: PeriodPreset;
  onPresetChange: (preset: PeriodPreset) => void;
  range: DateRange;
  onRangeChange: (range: DateRange) => void;
}

const PRESETS: PeriodPreset[] = ['este_mes', 'mes_anterior', 'este_anio', 'personalizado'];

export function PeriodFilter({
  preset,
  onPresetChange,
  range,
  onRangeChange,
}: PeriodFilterProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => {
          const active = preset === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => onPresetChange(p)}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {PERIOD_PRESET_LABELS[p]}
            </button>
          );
        })}
      </div>

      {preset === 'personalizado' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-3 rounded-xl border border-slate-200">
          <DateInput
            label="Desde"
            value={range.from}
            onChange={(iso) => onRangeChange({ ...range, from: iso })}
          />
          <DateInput
            label="Hasta"
            value={range.to}
            onChange={(iso) => onRangeChange({ ...range, to: iso })}
          />
        </div>
      )}
    </div>
  );
}
