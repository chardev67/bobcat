import type { ResumenMovimiento } from '../types/database';
import { ESTADO_PAGO_LABELS, TIPO_DOLAR_LABELS } from '../types/database';
import { isoToAR } from './dates';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDecimalAR(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '';
  return Number(val).toFixed(2).replace('.', ',');
}

export function exportMovimientosCSV(movimientos: ResumenMovimiento[], filenamePrefix = 'movimientos_bobcat'): void {
  const headers = [
    'Fecha',
    'Tipo',
    'Concepto / Referencia',
    'Categoría',
    'Clasificación',
    'Equipos',
    'Cliente',
    'Operador',
    'Estado Pago',
    'Tipo Cálculo',
    'Horas Trabajadas',
    'Total ARS',
    'Tipo Dólar',
    'Valor Dólar (ARS)',
    'Total USD',
    'Precio Hora USD',
    'Comprobante',
    'Ubicación',
    'Descripción',
  ];

  const rows = movimientos.map((m) => [
    isoToAR(m.fecha),
    m.tipo_movimiento === 'ingreso' ? 'Ingreso' : 'Egreso',
    m.nombre,
    m.categoria_nombre ?? (m.tipo_movimiento === 'ingreso' ? 'Ingreso / Trabajo' : ''),
    m.tipo_movimiento === 'egreso' ? (m.es_fijo ? 'Fijo' : 'Variable') : 'Ingreso',
    m.equipos_nombres ?? (m.tipo_movimiento === 'egreso' ? 'General / Sin equipo' : ''),
    m.cliente_nombre ?? '',
    m.operador_nombre ?? '',
    m.estado_pago ? ESTADO_PAGO_LABELS[m.estado_pago] : '',
    m.tipo_calculo === 'por_hora' ? 'Por hora' : 'Fijo',
    formatDecimalAR(m.horas_trabajadas),
    formatDecimalAR(m.monto_total_ars),
    TIPO_DOLAR_LABELS[m.tipo_dolar] ?? m.tipo_dolar,
    formatDecimalAR(m.valor_dolar_ars),
    formatDecimalAR(m.monto_usd),
    m.precio_hora_usd !== null ? formatDecimalAR(m.precio_hora_usd) : '',
    m.comprobante_nro ?? '',
    m.ubicacion ?? '',
    m.descripcion ?? '',
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(';'),
    ...rows.map((row) => row.map(escapeCsvCell).join(';')),
  ];

  // BOM UTF-8 para compatibilidad total con Microsoft Excel en Windows
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const hoy = new Date();
  const stamp = `${String(hoy.getDate()).padStart(2, '0')}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${hoy.getFullYear()}`;
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
