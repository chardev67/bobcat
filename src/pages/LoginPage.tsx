import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { isSupabaseConfigured } from '../lib/supabase';

export function LoginPage() {
  const { signInWithGoogle } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    const res = await signInWithGoogle();
    if (res.error) {
      setError(res.error);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-[#F4F5F7] px-4 py-8">
      <div className="w-full max-w-md mx-auto">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
          {/* Header visual industrial */}
          <div className="bg-slate-900 px-6 py-8 text-center relative overflow-hidden">
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-amber-500" />
            <img
              src="/icon.svg"
              alt="Bobcat Finanzas"
              className="w-20 h-20 mx-auto rounded-2xl shadow-lg mb-4"
            />
            <h1 className="text-2xl font-extrabold text-white tracking-tight">Bobcat Finanzas</h1>
            <p className="mt-1.5 text-sm text-slate-300 max-w-xs mx-auto">
              Seguimiento financiero de tus equipos, trabajos, horas y gastos en ARS y USD.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {!isSupabaseConfigured && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 text-left">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-950 space-y-1">
                    <p className="font-bold">Falta configurar la conexión a Supabase</p>
                    <p>
                      Completá <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code>{' '}
                      en <code className="font-mono bg-amber-100 px-1 rounded">.env.local</code> y
                      reiniciá el servidor de desarrollo.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting || !isSupabaseConfigured}
              className="w-full flex items-center justify-center gap-3 rounded-2xl border-2 border-slate-900 bg-white hover:bg-slate-50 active:scale-[0.99] px-5 py-3.5 text-base font-bold text-slate-900 shadow-xs transition-all disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              )}
              {submitting ? 'Conectando...' : 'Continuar con Google'}
            </button>

            <div className="pt-2 space-y-2.5 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Tus datos son privados y están 100% aislados en tu cuenta personal.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>Sincronizado entre tu celular iOS/Android y tu PC Windows.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>Al ingresar por primera vez se cargan Bobcat, Camión, Carro y categorías base.</span>
              </div>
            </div>
          </div>
        </div>
        <p className="text-center text-xs text-slate-500 mt-4">
          PWA con actualización automática · Formato Argentina (DD/MM/YYYY · ARS / USD)
        </p>
      </div>
    </div>
  );
}
