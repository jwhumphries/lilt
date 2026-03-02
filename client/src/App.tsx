import {Routes, Route, Navigate} from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route
        path="/documents/*"
        element={
          <ProtectedRoute>
            <div>Documents (coming soon)</div>
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<Navigate to="/documents" replace />} />
    </Routes>
  );
}
