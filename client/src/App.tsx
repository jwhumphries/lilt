import {useEffect} from 'react';
import {Routes, Route, Navigate} from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DocumentsPage from './pages/DocumentsPage';
import EditorPage from './pages/EditorPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import ProtectedRoute from './components/ProtectedRoute';
import {useAuthStore} from './store/authStore';
import {refreshToken} from './api/auth';

export default function App() {
  const setAuth = useAuthStore(s => s.setAuth);
  const setHydrating = useAuthStore(s => s.setHydrating);

  // Attempt a silent token refresh on mount so sessions survive page reloads.
  // The httpOnly refresh_token cookie is sent automatically; if it is absent or
  // expired this call simply fails and the user stays logged out.
  // isHydrating stays true until this resolves so ProtectedRoute doesn't
  // immediately redirect to /login before we know the auth state.
  useEffect(() => {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('refresh timeout')), 5000),
    );
    Promise.race([refreshToken(), timeout])
      .then(({token, user}) => setAuth(token, user))
      .catch(() => {
        /* no valid refresh cookie or timeout — user is logged out */
      })
      .finally(() => setHydrating(false));
  }, [setAuth, setHydrating]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route
        path="/documents"
        element={
          <ProtectedRoute>
            <DocumentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/documents/:id"
        element={
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Navigate to="/documents" replace />} />
    </Routes>
  );
}
