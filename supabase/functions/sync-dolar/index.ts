// Supabase Edge Function: sync-dolar
// Obtiene las cotizaciones actuales del dólar en Argentina y hace UPSERT en
// public.cotizaciones_dolar usando SUPABASE_SERVICE_ROLE_KEY.
//
// Fuente por defecto: DolarApi (https://dolarapi.com/v1/dolares)
// NOTA: Antes de desplegar, verificar que el endpoint siga respondiendo un array
// JSON con objetos { casa, compra, venta, fechaActualizacion }.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

interface DolarApiItem {
  moneda?: string;
  casa?: string;
  nombre?: string;
  compra?: number | null;
  venta?: number | null;
  fechaActualizacion?: string;
}

const CASA_MAP: Record<string, 'oficial' | 'blue' | 'mep' | 'ccl' | 'tarjeta'> = {
  oficial: 'oficial',
  blue: 'blue',
  bolsa: 'mep',
  mep: 'mep',
  contadoconliqui: 'ccl',
  ccl: 'ccl',
  tarjeta: 'tarjeta',
};

function getArgentinaDateISO(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          error: 'Faltan variables de entorno SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const res = await fetch('https://dolarapi.com/v1/dolares', {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`DolarApi respondió HTTP ${res.status}`);
    }

    const payload = (await res.json()) as DolarApiItem[];
    if (!Array.isArray(payload)) {
      throw new Error('Formato inesperado desde DolarApi (se esperaba un array).');
    }

    const fecha = getArgentinaDateISO();
    const ahoraIso = new Date().toISOString();

    const rows = payload
      .map((item) => {
        const casaKey = (item.casa ?? '').toLowerCase();
        const tipoDolar = CASA_MAP[casaKey];
        if (!tipoDolar || !item.venta || Number(item.venta) <= 0) {
          return null;
        }
        return {
          fecha,
          tipo_dolar: tipoDolar,
          valor_compra: item.compra && Number(item.compra) > 0 ? Number(item.compra) : null,
          valor_venta: Number(item.venta),
          fuente: 'dolarapi.com',
          actualizado_en: ahoraIso,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (rows.length === 0) {
      throw new Error('No se encontraron cotizaciones válidas para guardar.');
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error } = await supabase
      .from('cotizaciones_dolar')
      .upsert(rows, { onConflict: 'fecha,tipo_dolar' });

    if (error) {
      console.error('Supabase upsert error:', error);
      return new Response(
        JSON.stringify({
          ok: false,
          error: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        fecha,
        actualizadas: rows.length,
        cotizaciones: rows,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('sync-dolar error:', err);
    const message =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : String(err);
    return new Response(
      JSON.stringify({ ok: false, error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
