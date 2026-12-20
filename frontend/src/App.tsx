import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { homePath, useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import type { Role } from './api/types';
import LoginPage from './pages/LoginPage';

// 화면별로 코드를 나눠 첫 로딩을 가볍게 한다
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const OrderDetailPage = lazy(() => import('./pages/OrderDetailPage'));
const EquipmentPage = lazy(() => import('./pages/EquipmentPage'));
const WorkOrdersPage = lazy(() => import('./pages/WorkOrdersPage'));
const WorkOrderDetailPage = lazy(() => import('./pages/WorkOrderDetailPage'));
const WorkstationPage = lazy(() => import('./pages/WorkstationPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const QualityPage = lazy(() => import('./pages/QualityPage'));
const TracePage = lazy(() => import('./pages/TracePage'));
const MasterDataPage = lazy(() => import('./pages/MasterDataPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const AuditPage = lazy(() => import('./pages/AuditPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function FullScreenLoader() {
  return (
    <Box sx={{ height: '100vh', display: 'grid', placeItems: 'center' }}>
      <CircularProgress />
    </Box>
  );
}

/** 로그인 안 했으면 로그인 화면으로, 역할이 안 맞으면 자기 첫 화면으로 */
function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homePath(user.role)} replace />;
  return <>{children}</>;
}

const MGR: Role[] = ['ADMIN', 'MANAGER'];

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homePath(user.role)} replace /> : <LoginPage />} />
      <Route
        element={
          <Guard>
            <Layout />
          </Guard>
        }
      >
        <Route
          index
          element={
            user?.role === 'WORKER' ? <Navigate to="/workstation" replace /> : <Suspense fallback={null}><DashboardPage /></Suspense>
          }
        />
        <Route path="orders" element={<Guard roles={MGR}><Lazy><OrdersPage /></Lazy></Guard>} />
        <Route path="orders/:id" element={<Guard roles={MGR}><Lazy><OrderDetailPage /></Lazy></Guard>} />
        <Route path="work-orders" element={<Lazy><WorkOrdersPage /></Lazy>} />
        <Route path="work-orders/:id" element={<Lazy><WorkOrderDetailPage /></Lazy>} />
        <Route path="workstation" element={<Lazy><WorkstationPage /></Lazy>} />
        <Route path="equipment" element={<Lazy><EquipmentPage /></Lazy>} />
        <Route path="inventory" element={<Lazy><InventoryPage /></Lazy>} />
        <Route path="quality" element={<Guard roles={MGR}><Lazy><QualityPage /></Lazy></Guard>} />
        <Route path="trace" element={<Lazy><TracePage /></Lazy>} />
        <Route path="master" element={<Lazy><MasterDataPage /></Lazy>} />
        <Route path="admin/users" element={<Guard roles={['ADMIN']}><Lazy><UsersPage /></Lazy></Guard>} />
        <Route path="admin/audit" element={<Guard roles={['ADMIN']}><Lazy><AuditPage /></Lazy></Guard>} />
        <Route path="*" element={<Lazy><NotFoundPage /></Lazy>} />
      </Route>
    </Routes>
  );
}

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <Box sx={{ py: 10, display: 'grid', placeItems: 'center' }}>
          <CircularProgress size={28} />
        </Box>
      }
    >
      {children}
    </Suspense>
  );
}
