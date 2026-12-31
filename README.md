# Bobcat Finanzas — PWA de Seguimiento Financiero

Aplicación web progresiva (**PWA**) mobile-first para el seguimiento financiero de un emprendimiento de servicios con **Bobcat** y equipos asociados (**Camión**, **Carro de transporte** y cualquier otro equipo adicional).

Pensada para **uso personal e individual multiusuario** (cada persona entra con su cuenta de Google/Gmail y sus datos quedan 100% aislados mediante **Row Level Security (RLS)** en Supabase).

---

## Stack técnico

- **Frontend:** Vite + React 19 + TypeScript + Tailwind CSS v4 + `lucide-react` + `recharts`
- **PWA:** `vite-plugin-pwa` (`registerType: "autoUpdate"`, `display: "standalone"`, iconos 192×192, 512×512 y `apple-touch-icon`)
- **Backend / DB / Auth:** Supabase (`@supabase/supabase-js`) con Google OAuth + PostgreSQL + RLS + Edge Function (`sync-dolar`)

---

## Formato regional (Argentina)

- Idioma: **Español (Argentina)**.
- Fechas: almacenadas en PostgreSQL como `DATE` ISO (`YYYY-MM-DD`) y mostradas en toda la app y CSV como **`DD/MM/YYYY`**.
- Monedas: formato argentino (`$155.000,00` ARS y `US$ 100,00` USD).
- Horas trabajadas: carga amigable en `hh` / `mm` (ej. `1 h 30 min` → `1.50`), editable incluso en trabajos de monto fijo para medir desgaste real.

---

## Estructura del proyecto

```
bobcat/
├── .env.example
├── supabase/
│   ├── migrations/
│   │   ├── 001_init.sql          # Esquema multiusuario, vistas, RLS y seed automático
│   │   └── 002_cron_dolar.sql    # Snippet opcional de pg_cron + pg_net
│   └── functions/
│       └── sync-dolar/
│           └── index.ts          # Edge Function para actualizar cotizaciones
├── public/                       # Iconos PWA (192, 512, apple-touch-icon, svg)
└── src/
    ├── lib/                      # Cliente Supabase y preferencias
    ├── types/                    # Tipos TypeScript del esquema
    ├── utils/                    # Formateo ARS/USD, fechas DD/MM/YYYY, horas, CSV
    ├── hooks/                    # Auth, dólar, catálogos, estado online, confirmaciones
    ├── components/               # Layout, modales, inputs reutilizables y formularios
    └── pages/                    # Login, Dashboard, Ingresos, Egresos, Movimientos, Mantenimientos, Configuración
```

---

## Paso 1: Configurar variables de entorno

1. Copiá `.env.example` a `.env.local` (ya está incluido en `.gitignore`):
   ```bash
   cp .env.example .env.local
   ```
2. Completá `VITE_SUPABASE_ANON_KEY` con tu **anon public key** de Supabase (*Project Settings → API*).
   > **Seguridad:** NUNCA pongas la `service_role` key en el frontend ni en `.env.local`.

---

## Paso 2: Verificar/limpiar tablas viejas y ejecutar `001_init.sql`

> **IMPORTANTE:** Si en tu proyecto de Supabase se probó antes un esquema preliminar sin `user_id` ni RLS (por ejemplo tablas como `categorias_gasto`, `trabajos_ingresos` o `gastos_egresos`), verificalas antes de correr la migración definitiva para evitar confusiones o conflictos.

1. Entrá a **Supabase Dashboard → SQL Editor → New query**.
2. Para revisar qué tablas existen actualmente en `public`:
   ```sql
   SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
   ```
3. Si existen las tablas viejas de prueba y ya no necesitás sus datos (o después de hacer backup), eliminálas manualmente:
   ```sql
   -- ⚠️ ¡Solo si estás seguro de descartar los datos de prueba viejos!
   DROP TABLE IF EXISTS public.gastos_egresos CASCADE;
   DROP TABLE IF EXISTS public.trabajos_ingresos CASCADE;
   DROP TABLE IF EXISTS public.categorias_gasto CASCADE;
   ```
4. Copiá y pegá el contenido completo de [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) en el **SQL Editor** y ejecutalo (**Run**).
5. **Si ya te habías registrado con Google antes de ejecutar `001_init.sql`**, ejecutá esta línea una sola vez para cargarte los equipos y categorías iniciales:
   ```sql
   SELECT public.seed_datos_usuario_por_id(id) FROM auth.users;
   ```
   Los usuarios nuevos que se registren después recibirán los datos iniciales automáticamente mediante el trigger `on_auth_user_created`.

---

## Paso 3: Configurar Google OAuth en Supabase

1. En [Google Cloud Console](https://console.cloud.google.com/):
   - Creá (o elegí) un proyecto.
   - Configurá **OAuth consent screen** (External, agregá tu email y los de las 3-4 personas si lo dejás en modo Testing, o publicalo).
   - En **Credentials → Create Credentials → OAuth client ID → Web application**:
     - **Authorized JavaScript origins:**
       - `http://localhost:5173`
       - Tu URL final de producción (ej. `https://bobcat-finanzas.vercel.app`)
     - **Authorized redirect URIs:**
       - `https://ppmohjgrgzrkwmtgpzga.supabase.co/auth/v1/callback`
2. Copiá el **Client ID** y **Client Secret**.
3. En **Supabase Dashboard → Authentication → Providers → Google**:
   - Activá Google.
   - Pegá el **Client ID** y **Client Secret**.
   - Guardá cambios.
4. En **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL:** tu URL de producción (o `http://localhost:5173` mientras desarrollás).
   - **Redirect URLs:** agregá `http://localhost:5173`, `http://localhost:5173/**` y `https://TU-DOMINIO.vercel.app/**`.

---

## Paso 4: Desplegar la Edge Function `sync-dolar` y cron opcional

1. Verificá que el endpoint público `https://dolarapi.com/v1/dolares` siga devolviendo un array JSON con `{ casa, compra, venta, fechaActualizacion }`.
   (Si cambiara, ajustá el mapeo en [`supabase/functions/sync-dolar/index.ts`](supabase/functions/sync-dolar/index.ts)).
2. Con **Supabase CLI** instalado:
   ```bash
   supabase login
   supabase link --project-ref ppmohjgrgzrkwmtgpzga
   supabase functions deploy sync-dolar
   ```
   > `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` se inyectan automáticamente en el runtime de las Edge Functions de Supabase.
3. Probá la función manualmente con el botón **Actualizar cotización** dentro de la app (o desde **Supabase Dashboard → Edge Functions → sync-dolar → Invoke**).
4. *(Opcional recomendado)* Para actualizar el dólar automáticamente todos los días y **evitar la pausa automática del plan gratuito de Supabase por 7 días de inactividad**, revisá y ejecutá los pasos comentados en [`supabase/migrations/002_cron_dolar.sql`](supabase/migrations/002_cron_dolar.sql).

---

## Paso 5: Desarrollo local

```bash
npm install
npm run dev
```

Abrí `http://localhost:5173` en tu navegador.

Para probar la compilación de producción:

```bash
npm run build
npm run preview
```

---

## Paso 6: Deploy en Vercel o Netlify (y uso como PWA)

### Vercel
1. Subí este repositorio a GitHub.
2. En [Vercel](https://vercel.com), importá el repositorio (detecta Vite automáticamente).
3. Agregá las **Environment Variables**:
   - `VITE_SUPABASE_URL` = `https://ppmohjgrgzrkwmtgpzga.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = *(tu anon key)*
4. Deploy.
5. Actualizá **Redirect URLs** en Supabase y Google Cloud Console con el dominio final de Vercel.

### Netlify
1. Build command: `npm run build`
2. Publish directory: `dist`
3. Agregá las mismas variables de entorno (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
4. El archivo `public/_redirects` ya está incluido (`/* /index.html 200`) para soportar correctamente las rutas SPA en Netlify (`vercel.json` cumple la misma función en Vercel).

### Instalación en celulares y PC
- **iOS (Safari):** Abrir la URL → botón **Compartir** → **Agregar a pantalla de inicio**.
- **Android (Chrome):** Abrir la URL → menú `⋮` → **Instalar aplicación**.
- **Windows (Chrome / Edge):** Abrir la URL → icono de instalar en la barra de direcciones.

Las actualizaciones se descargan y aplican automáticamente (`registerType: "autoUpdate"`).

---

## Regla importante para columnas generadas

`monto_total_ars` y `monto_usd` son columnas `GENERATED ALWAYS AS ... STORED` en PostgreSQL. El frontend **nunca** las envía en `INSERT` ni `UPDATE`; las calcula automáticamente la base de datos a partir de `tipo_calculo`, `monto_fijo_ars`, `valor_hora_ars`, `horas_trabajadas` y `valor_dolar_ars`.
