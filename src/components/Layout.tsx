import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  BookOpen,
  Wrench,
  Settings,
  LogOut,
  WifiOff,
  RefreshCw,
  DollarSign,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useDolar } from '../hooks/useDolar';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useToast } from '../hooks/useToast';
import { formatARSCompact } from '../utils/format';
import { TIPO_DOLAR_LABELS } from '../types/database';

const SIDEBAR_ITEMS = [
  { to: '/', label: 'Inicio', icon: LayoutDashboard, end: true },
  { to: '/ingresos', label: 'Ingresos', icon: TrendingUp },
  { to: '/egresos', label: 'Egresos', icon: TrendingDown },
  { to: '/movimientos', label: 'Movimientos', icon: BookOpen },
  { to: '/mantenimientos', label: 'Mantenimientos', icon: Wrench },
  { to: '/configuracion', label: 'Configuración', icon: Settings },
];

const MOBILE_NAV_ITEMS = [
  { to: '/', label: 'Inicio', icon: LayoutDashboard, end: true },
  { to: '/ingresos', label: 'Ingresos', icon: TrendingUp },
  { to: '/egresos', label: 'Egresos', icon: TrendingDown },
  { to: '/movimientos', label: 'Libro', icon: BookOpen },
  { to: '/configuracion', label: 'Config', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Panel financiero',
  '/ingresos': 'Ingresos / Trabajos',
  '/egresos': 'Egresos / Gastos',
  '/movimientos': 'Libro de movimientos',
  '/mantenimientos': 'Mantenimientos',
  '/configuracion': 'Catálogos y configuración',
};

export function Layout() {
  const { user, signOut, defaultTipoDolar } = useAuth();
  const { latestByTipo, syncing, syncFromApi } = useDolar();
  const isOnline = useOnlineStatus();
  const toast = useToast();
  const location = useLocation();

  const currentCotiz = latestByTipo[defaultTipoDolar];
  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Bobcat Finanzas';

  const handleSync = async () => {
    const res = await syncFromApi();
    if (res.ok) toast.success(res.message);
    else toast.error(res.message);
  };

  const userName =
    (user?.user_metadata?.full_name as string | undefined) ??
    (user?.user_metadata?.name as string | undefined) ??
    user?.email ??
    'Usuario';
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  return (
    <div className="min-h-dvh flex bg-[#F4F5F7] text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
          <img
            src="/icon.svg"
            alt="Bobcat Finanzas"
            className="w-10 h-10 rounded-xl shrink-0 shadow-sm"
          />
          <div className="min-w-0">
            <div className="font-extrabold tracking-tight text-white leading-tight truncate">
              Bobcat Finanzas
            </div>
            <div className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">
              Control de Equipos
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {SIDEBAR_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-800/70">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={userName}
                className="w-8 h-8 rounded-full object-cover border border-slate-600 shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">
                {userName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{userName}</div>
              <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/80 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-50">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Sin conexión a internet. Podés ver datos en caché, pero guardar requiere red.</span>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-safe">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/icon.svg"
                alt="Bobcat"
                className="w-8 h-8 rounded-lg md:hidden shrink-0"
              />
              <h1 className="text-base sm:text-xl font-extrabold text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Chip discreto de cotización del dólar */}
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing || !isOnline}
                title="Tocar para actualizar la cotización del dólar"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-bold text-slate-800 transition-colors disabled:opacity-60"
              >
                <DollarSign className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="tabular-nums whitespace-nowrap">
                  {TIPO_DOLAR_LABELS[defaultTipoDolar]}:{' '}
                  {currentCotiz ? formatARSCompact(currentCotiz.valor_venta) : 's/d'}
                </span>
                <RefreshCw className={`w-3 h-3 text-slate-500 ${syncing ? 'animate-spin' : ''}`} />
              </button>

              {/* Logout rápido en móvil */}
              <button
                type="button"
                onClick={() => void signOut()}
                className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Bottom Navigation Mobile */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
                  isActive ? 'text-amber-700' : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`px-3 py-1 rounded-full transition-colors ${
                      isActive ? 'bg-amber-100 text-amber-800' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="leading-none">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
