import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import DashboardReportPage from './pages/DashboardReportPage';
import DashboardVisualPage from './pages/DashboardVisualPage';
import ExplorerPage from './pages/ExplorerPage';
import ExplorerVisualPage from './pages/ExplorerVisualPage';
import LoginPage from './pages/LoginPage';
import TraceReportPage from './pages/TraceReportPage';
import AuditLogPage from './pages/AuditLogPage';
import MiningAnalyticsPage from './pages/MiningAnalyticsPage';
import BlockchainHealthPage from './pages/BlockchainHealthPage';
import TransactionVerificationPage from './pages/TransactionVerificationPage';

function Protected({ children, admin = false }: { children: JSX.Element; admin?: boolean }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  return children;
}

function GuestOnly({ children }: { children: JSX.Element }) {
  const { user } = useAuth();
  return user ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/trace" replace />} />
        <Route path="/trace" element={<TraceReportPage />} />
        <Route path="/trace/:batchCode" element={<TraceReportPage />} />
        <Route path="/verify-transaction" element={<TransactionVerificationPage />} />
        <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="/dashboard" element={<Protected><DashboardVisualPage /></Protected>} />
        <Route path="/dashboard-full" element={<Protected><DashboardReportPage /></Protected>} />
        <Route path="/legacy-dashboard" element={<Protected><DashboardPage /></Protected>} />
        <Route path="/explorer" element={<Protected admin><ExplorerVisualPage /></Protected>} />
        <Route path="/audit-logs" element={<Protected admin><AuditLogPage /></Protected>} />
        <Route path="/mining-analytics" element={<Protected admin><MiningAnalyticsPage /></Protected>} />
        <Route path="/blockchain-health" element={<Protected admin><BlockchainHealthPage /></Protected>} />
        <Route path="/legacy-explorer" element={<Protected admin><ExplorerPage /></Protected>} />
        <Route path="*" element={<Navigate to="/trace" replace />} />
      </Route>
    </Routes>
  );
}
