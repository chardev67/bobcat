-- ============================================================================
-- Bobcat Finanzas - Cron diario opcional para sincronizar cotización dólar
-- Archivo: supabase/migrations/002_cron_dolar.sql
-- ============================================================================
-- IMPORTANTE:
-- 1. Este archivo es OPCIONAL. No se ejecuta solo si querés configurar el cron
--    desde el Dashboard de Supabase o después de desplegar la Edge Function.
-- 2. Reemplazá <PROJECT_REF> y <ANON_O_SERVICE_ROLE_JWT> (recomendado usar
--    Supabase Vault en vez de hardcodear la clave).
-- 3. Además de actualizar cotizaciones_dolar automáticamente, este cron diario
--    ayuda a mantener activo el proyecto gratuito de Supabase y evitar la pausa
--    automática por 7 días de inactividad.
-- ============================================================================

-- Habilitar extensiones requeridas (solo la primera vez):
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;

-- Guardar secretos en Vault (opcional, más seguro):
-- SELECT vault.create_secret('https://ppmohjgrgzrkwmtgpzga.supabase.co', 'project_url');
-- SELECT vault.create_secret('TU_SERVICE_ROLE_KEY_O_ANON_KEY', 'sync_dolar_key');

-- Programar ejecución todos los días a las 13:30 UTC (~10:30 hora Argentina)
-- y opcionalmente otra a las 20:30 UTC (~17:30 hora Argentina):
/*
SELECT cron.schedule(
  'sync-dolar-diario-manana',
  '30 13 * * 1-5',
  $$
  SELECT
    net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
             || '/functions/v1/sync-dolar',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'sync_dolar_key')
      ),
      body := '{}'::jsonb
    ) AS request_id;
  $$
);

SELECT cron.schedule(
  'sync-dolar-diario-tarde',
  '30 20 * * 1-5',
  $$
  SELECT
    net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url')
             || '/functions/v1/sync-dolar',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'sync_dolar_key')
      ),
      body := '{}'::jsonb
    ) AS request_id;
  $$
);
*/

-- Para ver jobs activos:
-- SELECT * FROM cron.job;

-- Para eliminar un job:
-- SELECT cron.unschedule('sync-dolar-diario-manana');
