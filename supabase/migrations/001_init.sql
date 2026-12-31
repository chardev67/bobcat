-- ============================================================================
-- Bobcat Finanzas - Migración Inicial Multiusuario (001_init.sql)
-- Arquitectura con aislamiento estricto por usuario (auth.uid() + RLS)
-- ============================================================================
-- IMPORTANTE:
-- Si antes existían tablas preliminares sin user_id/RLS (como categorias_gasto,
-- trabajos_ingresos o gastos_egresos), verificá y limpiá esas tablas antes de
-- ejecutar este script (ver instrucciones en README.md).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Función y helper para updated_at (actualizado_en)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_actualizado_en()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.actualizado_en = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tabla: equipos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.equipos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre          TEXT NOT NULL,
  tipo            TEXT NOT NULL DEFAULT 'otro'
                  CHECK (tipo IN ('maquina', 'camion', 'carro', 'otro')),
  patente_o_serie TEXT,
  estado          TEXT NOT NULL DEFAULT 'activo'
                  CHECK (estado IN ('activo', 'en mantenimiento', 'inactivo')),
  fecha_compra    DATE,
  activo          BOOLEAN NOT NULL DEFAULT true,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_equipos_user_nombre UNIQUE (user_id, nombre)
);

CREATE TRIGGER trg_equipos_actualizado_en
  BEFORE UPDATE ON public.equipos
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 3. Tabla: categorias_egreso
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categorias_egreso (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre         TEXT NOT NULL,
  es_fijo        BOOLEAN NOT NULL DEFAULT false,
  activo         BOOLEAN NOT NULL DEFAULT true,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_categorias_egreso_user_nombre UNIQUE (user_id, nombre)
);

CREATE TRIGGER trg_categorias_egreso_actualizado_en
  BEFORE UPDATE ON public.categorias_egreso
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 4. Tabla: clientes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clientes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre_razon_social TEXT NOT NULL,
  telefono            TEXT,
  cuit_o_dni          TEXT,
  notas               TEXT,
  activo              BOOLEAN NOT NULL DEFAULT true,
  creado_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_clientes_actualizado_en
  BEFORE UPDATE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 5. Tabla: operadores
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operadores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre_completo TEXT NOT NULL,
  telefono        TEXT,
  tarifa_hora_ars NUMERIC(14, 2) CHECK (tarifa_hora_ars IS NULL OR tarifa_hora_ars >= 0),
  activo          BOOLEAN NOT NULL DEFAULT true,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_operadores_actualizado_en
  BEFORE UPDATE ON public.operadores
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 6. Tabla: cotizaciones_dolar (compartida, escritura solo con service_role)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cotizaciones_dolar (
  fecha          DATE NOT NULL,
  tipo_dolar     TEXT NOT NULL
                 CHECK (tipo_dolar IN ('oficial', 'blue', 'mep', 'ccl', 'tarjeta', 'manual')),
  valor_compra   NUMERIC(12, 2) CHECK (valor_compra IS NULL OR valor_compra > 0),
  valor_venta    NUMERIC(12, 2) NOT NULL CHECK (valor_venta > 0),
  fuente         TEXT,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (fecha, tipo_dolar)
);

CREATE TRIGGER trg_cotizaciones_dolar_actualizado_en
  BEFORE UPDATE ON public.cotizaciones_dolar
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 7. Tabla: ingresos (trabajos y cobros)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ingresos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  cliente_id       UUID REFERENCES public.clientes(id) ON DELETE SET NULL,
  operador_id      UUID REFERENCES public.operadores(id) ON DELETE SET NULL,
  nombre           TEXT NOT NULL,
  descripcion      TEXT,
  ubicacion        TEXT,
  estado_pago      TEXT NOT NULL DEFAULT 'cobrado'
                   CHECK (estado_pago IN ('pendiente', 'cobrado', 'parcial')),
  fecha            DATE NOT NULL,
  tipo_calculo     TEXT NOT NULL DEFAULT 'por_hora'
                   CHECK (tipo_calculo IN ('fijo', 'por_hora')),
  monto_fijo_ars   NUMERIC(14, 2) CHECK (monto_fijo_ars IS NULL OR monto_fijo_ars >= 0),
  valor_hora_ars   NUMERIC(14, 2) CHECK (valor_hora_ars IS NULL OR valor_hora_ars >= 0),
  horas_trabajadas NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (horas_trabajadas >= 0),
  monto_total_ars  NUMERIC(14, 2) GENERATED ALWAYS AS (
    CASE
      WHEN tipo_calculo = 'por_hora'
        THEN ROUND(COALESCE(valor_hora_ars, 0) * horas_trabajadas, 2)
      ELSE ROUND(COALESCE(monto_fijo_ars, 0), 2)
    END
  ) STORED,
  valor_dolar_ars  NUMERIC(12, 2) NOT NULL CHECK (valor_dolar_ars > 0),
  tipo_dolar       TEXT NOT NULL DEFAULT 'blue'
                   CHECK (tipo_dolar IN ('oficial', 'blue', 'mep', 'ccl', 'tarjeta', 'manual')),
  monto_usd        NUMERIC(14, 2) GENERATED ALWAYS AS (
    ROUND(
      (CASE
        WHEN tipo_calculo = 'por_hora'
          THEN ROUND(COALESCE(valor_hora_ars, 0) * horas_trabajadas, 2)
        ELSE ROUND(COALESCE(monto_fijo_ars, 0), 2)
      END) / NULLIF(valor_dolar_ars, 0),
      2
    )
  ) STORED,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_ingresos_valores CHECK (
    (tipo_calculo = 'fijo' AND monto_fijo_ars IS NOT NULL)
    OR (tipo_calculo = 'por_hora' AND valor_hora_ars IS NOT NULL)
  )
);

CREATE TRIGGER trg_ingresos_actualizado_en
  BEFORE UPDATE ON public.ingresos
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 8. Tabla puente N:M: ingreso_equipos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ingreso_equipos (
  ingreso_id UUID NOT NULL REFERENCES public.ingresos(id) ON DELETE CASCADE,
  equipo_id  UUID NOT NULL REFERENCES public.equipos(id) ON DELETE RESTRICT,
  PRIMARY KEY (ingreso_id, equipo_id)
);

-- ----------------------------------------------------------------------------
-- 9. Tabla: egresos (gastos y costos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.egresos (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  equipo_id        UUID REFERENCES public.equipos(id) ON DELETE RESTRICT,
  categoria_id     UUID NOT NULL REFERENCES public.categorias_egreso(id) ON DELETE RESTRICT,
  ingreso_id       UUID REFERENCES public.ingresos(id) ON DELETE SET NULL,
  operador_id      UUID REFERENCES public.operadores(id) ON DELETE SET NULL,
  nombre           TEXT NOT NULL,
  descripcion      TEXT,
  comprobante_nro  TEXT,
  fecha            DATE NOT NULL,
  tipo_calculo     TEXT NOT NULL DEFAULT 'fijo'
                   CHECK (tipo_calculo IN ('fijo', 'por_hora')),
  monto_fijo_ars   NUMERIC(14, 2) CHECK (monto_fijo_ars IS NULL OR monto_fijo_ars >= 0),
  valor_hora_ars   NUMERIC(14, 2) CHECK (valor_hora_ars IS NULL OR valor_hora_ars >= 0),
  horas_trabajadas NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (horas_trabajadas >= 0),
  monto_total_ars  NUMERIC(14, 2) GENERATED ALWAYS AS (
    CASE
      WHEN tipo_calculo = 'por_hora'
        THEN ROUND(COALESCE(valor_hora_ars, 0) * horas_trabajadas, 2)
      ELSE ROUND(COALESCE(monto_fijo_ars, 0), 2)
    END
  ) STORED,
  valor_dolar_ars  NUMERIC(12, 2) NOT NULL CHECK (valor_dolar_ars > 0),
  tipo_dolar       TEXT NOT NULL DEFAULT 'blue'
                   CHECK (tipo_dolar IN ('oficial', 'blue', 'mep', 'ccl', 'tarjeta', 'manual')),
  monto_usd        NUMERIC(14, 2) GENERATED ALWAYS AS (
    ROUND(
      (CASE
        WHEN tipo_calculo = 'por_hora'
          THEN ROUND(COALESCE(valor_hora_ars, 0) * horas_trabajadas, 2)
        ELSE ROUND(COALESCE(monto_fijo_ars, 0), 2)
      END) / NULLIF(valor_dolar_ars, 0),
      2
    )
  ) STORED,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_egresos_valores CHECK (
    (tipo_calculo = 'fijo' AND monto_fijo_ars IS NOT NULL)
    OR (tipo_calculo = 'por_hora' AND valor_hora_ars IS NOT NULL)
  )
);

CREATE TRIGGER trg_egresos_actualizado_en
  BEFORE UPDATE ON public.egresos
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 10. Tabla: mantenimientos (control técnico por horómetro o km)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mantenimientos (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  equipo_id              UUID NOT NULL REFERENCES public.equipos(id) ON DELETE RESTRICT,
  egreso_id              UUID REFERENCES public.egresos(id) ON DELETE SET NULL,
  fecha                  DATE NOT NULL,
  tipo                   TEXT NOT NULL CHECK (tipo IN ('preventivo', 'correctivo')),
  lectura_horometro_o_km NUMERIC(12, 2) CHECK (lectura_horometro_o_km IS NULL OR lectura_horometro_o_km >= 0),
  proximo_service_en     NUMERIC(12, 2) CHECK (proximo_service_en IS NULL OR proximo_service_en >= 0),
  detalle                TEXT,
  creado_en              TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_mantenimientos_actualizado_en
  BEFORE UPDATE ON public.mantenimientos
  FOR EACH ROW EXECUTE FUNCTION public.set_actualizado_en();

-- ----------------------------------------------------------------------------
-- 11. Índices de rendimiento
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_equipos_user ON public.equipos (user_id);
CREATE INDEX IF NOT EXISTS idx_categorias_egreso_user ON public.categorias_egreso (user_id);
CREATE INDEX IF NOT EXISTS idx_clientes_user ON public.clientes (user_id);
CREATE INDEX IF NOT EXISTS idx_operadores_user ON public.operadores (user_id);

CREATE INDEX IF NOT EXISTS idx_ingresos_user_fecha ON public.ingresos (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_ingresos_cliente ON public.ingresos (cliente_id);
CREATE INDEX IF NOT EXISTS idx_ingresos_operador ON public.ingresos (operador_id);
CREATE INDEX IF NOT EXISTS idx_ingresos_estado_pago ON public.ingresos (user_id, estado_pago);

CREATE INDEX IF NOT EXISTS idx_ingreso_equipos_equipo ON public.ingreso_equipos (equipo_id);

CREATE INDEX IF NOT EXISTS idx_egresos_user_fecha ON public.egresos (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_egresos_equipo ON public.egresos (equipo_id);
CREATE INDEX IF NOT EXISTS idx_egresos_categoria ON public.egresos (categoria_id);
CREATE INDEX IF NOT EXISTS idx_egresos_ingreso ON public.egresos (ingreso_id);
CREATE INDEX IF NOT EXISTS idx_egresos_operador ON public.egresos (operador_id);

CREATE INDEX IF NOT EXISTS idx_mantenimientos_user_fecha ON public.mantenimientos (user_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_mantenimientos_equipo ON public.mantenimientos (equipo_id);
CREATE INDEX IF NOT EXISTS idx_mantenimientos_egreso ON public.mantenimientos (egreso_id);

-- ----------------------------------------------------------------------------
-- 12. Vista unificada: resumen_movimientos (security_invoker = true)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.resumen_movimientos
WITH (security_invoker = true) AS
SELECT
  i.id,
  i.user_id,
  'ingreso'::TEXT AS tipo_movimiento,
  i.fecha,
  i.nombre,
  i.descripcion,
  NULL::UUID AS categoria_id,
  'Ingreso / Trabajo'::TEXT AS categoria_nombre,
  false AS es_fijo,
  NULL::UUID AS equipo_id,
  COALESCE(eq.equipos_ids, ARRAY[]::UUID[]) AS equipos_ids,
  eq.equipos_nombres,
  i.cliente_id,
  c.nombre_razon_social AS cliente_nombre,
  i.operador_id,
  o.nombre_completo AS operador_nombre,
  i.estado_pago,
  i.ubicacion,
  NULL::TEXT AS comprobante_nro,
  NULL::UUID AS ingreso_id,
  i.tipo_calculo,
  i.horas_trabajadas,
  i.monto_fijo_ars,
  i.valor_hora_ars,
  i.monto_total_ars,
  i.valor_dolar_ars,
  i.tipo_dolar,
  i.monto_usd,
  CASE
    WHEN i.tipo_calculo = 'por_hora' AND i.valor_hora_ars IS NOT NULL
      THEN ROUND(i.valor_hora_ars / NULLIF(i.valor_dolar_ars, 0), 2)
    WHEN i.horas_trabajadas > 0
      THEN ROUND(i.monto_usd / NULLIF(i.horas_trabajadas, 0), 2)
    ELSE NULL
  END AS precio_hora_usd,
  i.creado_en
FROM public.ingresos i
LEFT JOIN public.clientes c ON c.id = i.cliente_id
LEFT JOIN public.operadores o ON o.id = i.operador_id
LEFT JOIN LATERAL (
  SELECT
    ARRAY_AGG(e.id ORDER BY e.nombre) AS equipos_ids,
    STRING_AGG(e.nombre, ', ' ORDER BY e.nombre) AS equipos_nombres
  FROM public.ingreso_equipos ie
  JOIN public.equipos e ON e.id = ie.equipo_id
  WHERE ie.ingreso_id = i.id
) eq ON true

UNION ALL

SELECT
  g.id,
  g.user_id,
  'egreso'::TEXT AS tipo_movimiento,
  g.fecha,
  g.nombre,
  g.descripcion,
  g.categoria_id,
  cat.nombre AS categoria_nombre,
  COALESCE(cat.es_fijo, false) AS es_fijo,
  g.equipo_id,
  CASE WHEN g.equipo_id IS NOT NULL THEN ARRAY[g.equipo_id] ELSE ARRAY[]::UUID[] END AS equipos_ids,
  e.nombre AS equipos_nombres,
  NULL::UUID AS cliente_id,
  NULL::TEXT AS cliente_nombre,
  g.operador_id,
  o.nombre_completo AS operador_nombre,
  NULL::TEXT AS estado_pago,
  NULL::TEXT AS ubicacion,
  g.comprobante_nro,
  g.ingreso_id,
  g.tipo_calculo,
  g.horas_trabajadas,
  g.monto_fijo_ars,
  g.valor_hora_ars,
  g.monto_total_ars,
  g.valor_dolar_ars,
  g.tipo_dolar,
  g.monto_usd,
  CASE
    WHEN g.tipo_calculo = 'por_hora' AND g.valor_hora_ars IS NOT NULL
      THEN ROUND(g.valor_hora_ars / NULLIF(g.valor_dolar_ars, 0), 2)
    WHEN g.horas_trabajadas > 0
      THEN ROUND(g.monto_usd / NULLIF(g.horas_trabajadas, 0), 2)
    ELSE NULL
  END AS precio_hora_usd,
  g.creado_en
FROM public.egresos g
LEFT JOIN public.categorias_egreso cat ON cat.id = g.categoria_id
LEFT JOIN public.equipos e ON e.id = g.equipo_id
LEFT JOIN public.operadores o ON o.id = g.operador_id;

-- ----------------------------------------------------------------------------
-- 13. Row Level Security (RLS) en TODAS las tablas
-- ----------------------------------------------------------------------------
ALTER TABLE public.equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias_egreso ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cotizaciones_dolar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingresos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingreso_equipos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.egresos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mantenimientos ENABLE ROW LEVEL SECURITY;

-- Políticas de aislamiento por usuario
CREATE POLICY "equipos_user_isolation" ON public.equipos
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "categorias_egreso_user_isolation" ON public.categorias_egreso
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "clientes_user_isolation" ON public.clientes
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "operadores_user_isolation" ON public.operadores
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "ingresos_user_isolation" ON public.ingresos
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "egresos_user_isolation" ON public.egresos
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "mantenimientos_user_isolation" ON public.mantenimientos
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Tabla puente ingreso_equipos: verifica propiedad del ingreso y del equipo
CREATE POLICY "ingreso_equipos_user_isolation" ON public.ingreso_equipos
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ingresos i
      WHERE i.id = ingreso_id AND i.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.ingresos i
      WHERE i.id = ingreso_id AND i.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.equipos e
      WHERE e.id = equipo_id AND e.user_id = auth.uid()
    )
  );

-- Cotizaciones dólar: lectura pública para usuarios autenticados (escritura solo service_role)
CREATE POLICY "cotizaciones_dolar_read_authenticated" ON public.cotizaciones_dolar
  FOR SELECT TO authenticated
  USING (true);

-- Permisos explícitos de rol (necesario en proyectos Supabase con privilegios restringidos)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.equipos,
  public.categorias_egreso,
  public.clientes,
  public.operadores,
  public.ingresos,
  public.ingreso_equipos,
  public.egresos,
  public.mantenimientos
TO authenticated;

GRANT SELECT ON public.cotizaciones_dolar TO authenticated;
GRANT SELECT ON public.resumen_movimientos TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cotizaciones_dolar TO service_role;

-- ----------------------------------------------------------------------------
-- 14. Seed automático al registrarse un usuario nuevo
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_datos_usuario_por_id(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Equipos iniciales
  INSERT INTO public.equipos (user_id, nombre, tipo, estado, activo)
  VALUES
    (target_user_id, 'Bobcat', 'maquina', 'activo', true),
    (target_user_id, 'Camión', 'camion', 'activo', true),
    (target_user_id, 'Carro de transporte', 'carro', 'activo', true)
  ON CONFLICT (user_id, nombre) DO NOTHING;

  -- Categorías de egreso iniciales
  INSERT INTO public.categorias_egreso (user_id, nombre, es_fijo, activo)
  VALUES
    (target_user_id, 'Combustible', false, true),
    (target_user_id, 'Aceite / Lubricantes', false, true),
    (target_user_id, 'Repuestos', false, true),
    (target_user_id, 'Mecánica', false, true),
    (target_user_id, 'Equipo', false, true),
    (target_user_id, 'Operador', false, true),
    (target_user_id, 'Seguro / Patente', true, true),
    (target_user_id, 'Gasto Fijo', true, true),
    (target_user_id, 'Otros', false, true)
  ON CONFLICT (user_id, nombre) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.seed_datos_usuario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.seed_datos_usuario_por_id(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.seed_datos_usuario();

-- Nota: Si ya existían usuarios creados en auth.users ANTES de correr esta migración,
-- podés cargarles los datos iniciales ejecutando manualmente:
--   SELECT public.seed_datos_usuario_por_id(id) FROM auth.users;
