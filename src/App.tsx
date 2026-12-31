import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './hooks/useToast';
import { ConfirmProvider } from './hooks/useConfirm';
import { DolarProvider } from './hooks/useDolar';
import { CatalogosProvider } from './hooks/useCatalogos';
import { Layout } from './components/Layout';
import { LoadingSpinner } from './components/LoadingSpinner';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { IngresosPage } from './pages/IngresosPage';
import { EgresosPage } from './pages/EgresosPage';
import { MovimientosPage } from './pages/MovimientosPage';
import { MantenimientosPage } from './pages/MantenimientosPage';
import { ConfiguracionPage } from './pages/ConfiguracionPage';

function AppRoutes() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F4F5F7]">
        <LoadingSpinner label="Iniciando Bobcat Finanzas..." />
      </div>
    );
  }

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/ingresos" element={<IngresosPage />} />
        <Route path="/egresos" element={<EgresosPage />} />
        <Route path="/movimientos" element={<MovimientosPage />} />
        <Route path="/mantenimientos" element={<MantenimientosPage />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
      </Route>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <DolarProvider>
              <CatalogosProvider>
                <AppRoutes />
              </CatalogosProvider>
            </DolarProvider>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
