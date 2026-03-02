import {Navigate} from 'react-router-dom';
import {useAuthStore} from '../store/authStore';

interface Props {
  children: React.ReactNode;
}

export default function ProtectedRoute({children}: Props) {
  const token = useAuthStore(s => s.token);
  const isHydrating = useAuthStore(s => s.isHydrating);

  if (isHydrating) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-gray-50 flex items-center justify-center"
      >
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    );
  }

  return token ? <>{children}</> : <Navigate to="/login" replace />;
}
