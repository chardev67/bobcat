/**
 * Utilidades para convertir entre horas/minutos amigables y decimal NUMERIC(8,2)
 * Ej: 1 h 30 min -> 1.50 | 2 h 15 min -> 2.25
 */

export function hmToDecimal(hours: number, minutes: number): number {
  const h = Math.max(0, Math.floor(Number.isFinite(hours) ? hours : 0));
  const m = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  return Math.round((h + m / 60) * 100) / 100;
}

export function decimalToHM(decimal: number | null | undefined): { hours: number; minutes: number } {
  const val = Math.max(0, Number(decimal ?? 0));
  if (!Number.isFinite(val)) return { hours: 0, minutes: 0 };
  let hours = Math.floor(val);
  let minutes = Math.round((val - hours) * 60);
  if (minutes >= 60) {
    hours += Math.floor(minutes / 60);
    minutes = minutes % 60;
  }
  return { hours, minutes };
}

export function formatHoursHM(decimal: number | null | undefined): string {
  const { hours, minutes } = decimalToHM(decimal);
  if (hours === 0 && minutes === 0) return '0 min';
  if (minutes === 0) return `${hours} h`;
  if (hours === 0) return `${minutes} min`;
  return `${hours} h ${minutes} min`;
}

export function formatHoursFull(decimal: number | null | undefined): string {
  const val = Number(decimal ?? 0);
  const hm = formatHoursHM(val);
  const decStr = val.toFixed(2).replace('.', ',');
  if (val <= 0) return '0 h (0,00)';
  return `${hm} (${decStr} h)`;
}

export function formatHoursDecimal(decimal: number | null | undefined): string {
  const val = Number(decimal ?? 0);
  return `${val.toFixed(2).replace('.', ',')} h`;
}
