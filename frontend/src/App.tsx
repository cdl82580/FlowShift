import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './hooks/useTheme';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewRunPage } from './pages/NewRunPage';
import { RunDetailPage } from './pages/RunDetailPage';
import { RecoverPage } from './pages/RecoverPage';
import { LoginLinkPage } from './pages/LoginLinkPage';
import { ChatPage } from './pages/ChatPage';
import { ChatWidget } from './components/ChatWidget';

function isAuthenticated(): boolean {
  try {
    const auth = JSON.parse(localStorage.getItem('flowshift_auth') || '{}');
    return !!(auth.apiKey && auth.userId);
  } catch {
    return false;
  }
}

function Guard({ children }: { children: React.ReactNode }) {
  return isAuthenticated() ? <>{children}</> : <Navigate to="/auth" replace />;
}

function AppRoutes() {
  const location = useLocation();
  return (
    <>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/recover" element={<RecoverPage />} />
        <Route path="/login" element={<LoginLinkPage />} />
        <Route path="/" element={<Guard><DashboardPage /></Guard>} />
        <Route path="/runs/new" element={<Guard><NewRunPage /></Guard>} />
        <Route path="/runs/:id" element={<Guard><RunDetailPage /></Guard>} />
        <Route path="/chat" element={<Guard><ChatPage /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {location.pathname !== '/chat' && <ChatWidget />}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  );
}
