export type PeriodPreset = 'este_mes' | 'mes_anterior' | 'este_anio' | 'personalizado';

export interface DateRange {
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Devuelve la fecha actual local (YYYY-MM-DD) sin desfasajes UTC.
 */
export function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Convierte "YYYY-MM-DD" a "DD/MM/YYYY" sin pasar por Date() UTC.
 */
export function isoToAR(iso: string | null | undefined): string {
  if (!iso) return '';
  const clean = iso.slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Convierte "DD/MM/YYYY" a "YYYY-MM-DD" validando fecha real.
 */
export function arToISO(ar: string): string | null {
  const trimmed = ar.trim();
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const test = new Date(year, month - 1, day);
  if (
    test.getFullYear() !== year ||
    test.getMonth() !== month - 1 ||
    test.getDate() !== day
  ) {
    return null;
  }

  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Formatea una entrada de usuario añadiendo barras automáticas mientras escribe DD/MM/YYYY.
 */
export function maskDateAR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function getMonthShortLabel(yearMonth: string): string {
  const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const match = yearMonth.match(/^(\d{4})-(\d{2})$/);
  if (!match) return yearMonth;
  const idx = Number(match[2]) - 1;
  return `${meses[idx] ?? match[2]} ${match[1].slice(2)}`;
}

export function getPeriodRange(preset: Exclude<PeriodPreset, 'personalizado'>): DateRange {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed

  if (preset === 'este_mes') {
    const lastDay = new Date(y, m + 1, 0).getDate();
    return {
      from: `${y}-${pad2(m + 1)}-01`,
      to: `${y}-${pad2(m + 1)}-${pad2(lastDay)}`,
    };
  }

  if (preset === 'mes_anterior') {
    const prevDate = new Date(y, m - 1, 1);
    const py = prevDate.getFullYear();
    const pm = prevDate.getMonth();
    const lastDay = new Date(py, pm + 1, 0).getDate();
    return {
      from: `${py}-${pad2(pm + 1)}-01`,
      to: `${py}-${pad2(pm + 1)}-${pad2(lastDay)}`,
    };
  }

  // este_anio
  return {
    from: `${y}-01-01`,
    to: `${y}-12-31`,
  };
}

export const PERIOD_PRESET_LABELS: Record<PeriodPreset, string> = {
  este_mes: 'Este mes',
  mes_anterior: 'Mes anterior',
  este_anio: 'Este año',
  personalizado: 'Personalizado',
};
