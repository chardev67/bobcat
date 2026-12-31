export type EquipoTipo = 'maquina' | 'camion' | 'carro' | 'otro';
export type EquipoEstado = 'activo' | 'en mantenimiento' | 'inactivo';
export type TipoDolar = 'oficial' | 'blue' | 'mep' | 'ccl' | 'tarjeta' | 'manual';
export type TipoDolarPreferido = 'blue' | 'oficial' | 'mep';
export type TipoCalculo = 'fijo' | 'por_hora';
export type EstadoPago = 'pendiente' | 'cobrado' | 'parcial';
export type TipoMantenimiento = 'preventivo' | 'correctivo';
export type TipoMovimiento = 'ingreso' | 'egreso';

export interface Equipo {
  id: string;
  user_id: string;
  nombre: string;
  tipo: EquipoTipo;
  patente_o_serie: string | null;
  estado: EquipoEstado;
  fecha_compra: string | null;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface CategoriaEgreso {
  id: string;
  user_id: string;
  nombre: string;
  es_fijo: boolean;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface Cliente {
  id: string;
  user_id: string;
  nombre_razon_social: string;
  telefono: string | null;
  cuit_o_dni: string | null;
  notas: string | null;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface Operador {
  id: string;
  user_id: string;
  nombre_completo: string;
  telefono: string | null;
  tarifa_hora_ars: number | null;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface CotizacionDolar {
  fecha: string;
  tipo_dolar: TipoDolar;
  valor_compra: number | null;
  valor_venta: number;
  fuente: string | null;
  actualizado_en: string;
}

export interface Ingreso {
  id: string;
  user_id: string;
  cliente_id: string | null;
  operador_id: string | null;
  nombre: string;
  descripcion: string | null;
  ubicacion: string | null;
  estado_pago: EstadoPago;
  fecha: string;
  tipo_calculo: TipoCalculo;
  monto_fijo_ars: number | null;
  valor_hora_ars: number | null;
  horas_trabajadas: number;
  monto_total_ars: number;
  valor_dolar_ars: number;
  tipo_dolar: TipoDolar;
  monto_usd: number;
  creado_en: string;
  actualizado_en: string;
  // Joins opcionales en frontend
  clientes?: { id: string; nombre_razon_social: string } | null;
  operadores?: { id: string; nombre_completo: string } | null;
  ingreso_equipos?: { equipo_id: string; equipos?: { id: string; nombre: string; tipo: EquipoTipo } | null }[];
}

export interface IngresoWritePayload {
  user_id?: string;
  cliente_id: string | null;
  operador_id: string | null;
  nombre: string;
  descripcion: string | null;
  ubicacion: string | null;
  estado_pago: EstadoPago;
  fecha: string;
  tipo_calculo: TipoCalculo;
  monto_fijo_ars: number | null;
  valor_hora_ars: number | null;
  horas_trabajadas: number;
  valor_dolar_ars: number;
  tipo_dolar: TipoDolar;
  // NUNCA incluir monto_total_ars ni monto_usd (GENERATED ALWAYS AS STORED)
}

export interface Egreso {
  id: string;
  user_id: string;
  equipo_id: string | null;
  categoria_id: string;
  ingreso_id: string | null;
  operador_id: string | null;
  nombre: string;
  descripcion: string | null;
  comprobante_nro: string | null;
  fecha: string;
  tipo_calculo: TipoCalculo;
  monto_fijo_ars: number | null;
  valor_hora_ars: number | null;
  horas_trabajadas: number;
  monto_total_ars: number;
  valor_dolar_ars: number;
  tipo_dolar: TipoDolar;
  monto_usd: number;
  creado_en: string;
  actualizado_en: string;
  // Joins opcionales
  equipos?: { id: string; nombre: string; tipo: EquipoTipo } | null;
  categorias_egreso?: { id: string; nombre: string; es_fijo: boolean } | null;
  operadores?: { id: string; nombre_completo: string } | null;
  ingresos?: { id: string; nombre: string; fecha: string } | null;
}

export interface EgresoWritePayload {
  user_id?: string;
  equipo_id: string | null;
  categoria_id: string;
  ingreso_id: string | null;
  operador_id: string | null;
  nombre: string;
  descripcion: string | null;
  comprobante_nro: string | null;
  fecha: string;
  tipo_calculo: TipoCalculo;
  monto_fijo_ars: number | null;
  valor_hora_ars: number | null;
  horas_trabajadas: number;
  valor_dolar_ars: number;
  tipo_dolar: TipoDolar;
  // NUNCA incluir monto_total_ars ni monto_usd (GENERATED ALWAYS AS STORED)
}

export interface Mantenimiento {
  id: string;
  user_id: string;
  equipo_id: string;
  egreso_id: string | null;
  fecha: string;
  tipo: TipoMantenimiento;
  lectura_horometro_o_km: number | null;
  proximo_service_en: number | null;
  detalle: string | null;
  creado_en: string;
  actualizado_en: string;
  equipos?: { id: string; nombre: string; tipo: EquipoTipo } | null;
  egresos?: { id: string; nombre: string; fecha: string; monto_total_ars: number } | null;
}

export interface ResumenMovimiento {
  id: string;
  user_id: string;
  tipo_movimiento: TipoMovimiento;
  fecha: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: string | null;
  categoria_nombre: string | null;
  es_fijo: boolean;
  equipo_id: string | null;
  equipos_ids: string[];
  equipos_nombres: string | null;
  cliente_id: string | null;
  cliente_nombre: string | null;
  operador_id: string | null;
  operador_nombre: string | null;
  estado_pago: EstadoPago | null;
  ubicacion: string | null;
  comprobante_nro: string | null;
  ingreso_id: string | null;
  tipo_calculo: TipoCalculo;
  horas_trabajadas: number;
  monto_fijo_ars: number | null;
  valor_hora_ars: number | null;
  monto_total_ars: number;
  valor_dolar_ars: number;
  tipo_dolar: TipoDolar;
  monto_usd: number;
  precio_hora_usd: number | null;
  creado_en: string;
}

export const TIPO_DOLAR_LABELS: Record<TipoDolar, string> = {
  blue: 'Blue',
  oficial: 'Oficial',
  mep: 'MEP',
  ccl: 'CCL',
  tarjeta: 'Tarjeta',
  manual: 'Manual',
};

export const EQUIPO_TIPO_LABELS: Record<EquipoTipo, string> = {
  maquina: 'Máquina',
  camion: 'Camión',
  carro: 'Carro de transporte',
  otro: 'Otro',
};

export const EQUIPO_ESTADO_LABELS: Record<EquipoEstado, string> = {
  activo: 'Activo',
  'en mantenimiento': 'En mantenimiento',
  inactivo: 'Inactivo',
};

export const ESTADO_PAGO_LABELS: Record<EstadoPago, string> = {
  cobrado: 'Cobrado',
  pendiente: 'Pendiente',
  parcial: 'Parcial',
};
