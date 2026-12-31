import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { arToISO, isoToAR, maskDateAR } from '../utils/dates';

interface DateInputProps {
  value: string; // ISO YYYY-MM-DD
  onChange: (iso: string) => void;
  label?: string;
  required?: boolean;
  id?: string;
  error?: string;
}

/**
 * Input de fecha con visualización y escritura estricta DD/MM/YYYY
 * y selector de calendario nativo superpuesto para comodidad móvil.
 */
export function DateInput({ value, onChange, label, required, id, error }: DateInputProps) {
  const [text, setText] = useState<string>(() => isoToAR(value));
  const [localError, setLocalError] = useState<string | null>(null);
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const formatted = isoToAR(value);
    if (formatted !== text) {
      setText(formatted);
      setLocalError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleTextChange = (raw: string) => {
    const masked = maskDateAR(raw);
    setText(masked);
    if (masked.length === 0) {
      setLocalError(null);
      if (!required) onChange('');
      return;
    }
    if (masked.length === 10) {
      const iso = arToISO(masked);
      if (iso) {
        setLocalError(null);
        onChange(iso);
      } else {
        setLocalError('Fecha inválida (usar DD/MM/YYYY)');
      }
    } else {
      setLocalError(null);
    }
  };

  const handleBlur = () => {
    if (text.length === 0) {
      if (required) setLocalError('La fecha es obligatoria');
      return;
    }
    const iso = arToISO(text);
    if (!iso) {
      setLocalError('Usá formato DD/MM/YYYY válido');
    } else {
      setLocalError(null);
      onChange(iso);
    }
  };

  const openPicker = () => {
    const el = nativeRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
      } catch {
        el.click();
      }
    } else {
      el.click();
    }
  };

  const shownError = error ?? localError;

  return (
    <div>
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-slate-800 mb-1">
          {label} {required && <span className="text-red-600">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="DD/MM/YYYY"
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          maxLength={10}
          className={`w-full rounded-xl border bg-white pl-3.5 pr-11 py-2.5 text-slate-900 font-medium tabular-nums shadow-xs focus:outline-none focus:ring-2 ${
            shownError
              ? 'border-red-400 focus:ring-red-200'
              : 'border-slate-300 focus:border-amber-500 focus:ring-amber-200'
          }`}
        />
        <button
          type="button"
          onClick={openPicker}
          className="absolute right-1.5 p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          aria-label="Abrir calendario"
          tabIndex={-1}
        >
          <Calendar className="w-4 h-4" />
        </button>
        <input
          ref={nativeRef}
          type="date"
          value={value || ''}
          onChange={(e) => {
            if (e.target.value) {
              setLocalError(null);
              setText(isoToAR(e.target.value));
              onChange(e.target.value);
            }
          }}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>
      {shownError && <p className="mt-1 text-xs font-medium text-red-600">{shownError}</p>}
    </div>
  );
}
