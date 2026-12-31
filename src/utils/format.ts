const arsFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const arsIntFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatARS(value: number | null | undefined, showSign = false): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0,00';
  const abs = Math.abs(num);
  const formatted = arsFormatter.format(abs);
  if (num < 0) return `-$${formatted}`;
  if (showSign && num > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatARSCompact(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0';
  const abs = Math.abs(num);
  const hasDecimals = Math.abs(abs - Math.round(abs)) >= 0.01;
  const formatted = hasDecimals ? arsFormatter.format(abs) : arsIntFormatter.format(abs);
  return num < 0 ? `-$${formatted}` : `$${formatted}`;
}

export function formatUSD(value: number | null | undefined, showSign = false): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 'US$ 0,00';
  const abs = Math.abs(num);
  const formatted = arsFormatter.format(abs);
  if (num < 0) return `-US$ ${formatted}`;
  if (showSign && num > 0) return `+US$ ${formatted}`;
  return `US$ ${formatted}`;
}

export function formatNumberAR(value: number | null | undefined, decimals = 2): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

/**
 * Parsea un número ingresado por usuario argentino o estándar:
 * Soporta "1550", "1550,50", "1550.50", "1.550,50", "$ 155.000,00".
 */
export function parseARNumber(raw: string): number {
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized = cleaned;
  if (hasComma && hasDot) {
    // Si la última coma está después del último punto: formato AR (1.550,50)
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato US (1,550.50)
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  } else if (hasDot) {
    // Si hay más de un punto o 3 dígitos exactos después de un único punto (ej "155.000"), tratar como miles
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export function formatChartAxis(value: number, currency: 'ARS' | 'USD'): string {
  const prefix = currency === 'ARS' ? '$' : 'US$';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${prefix}${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (abs >= 1_000) return `${prefix}${Math.round(value / 1_000)}k`;
  return `${prefix}${Math.round(value)}`;
}
