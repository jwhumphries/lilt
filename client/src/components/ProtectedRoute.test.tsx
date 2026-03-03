import {render, screen} from '@testing-library/react';
import {MemoryRouter, Routes, Route} from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import {useAuthStore} from '../store/authStore';

const renderWithRoute = (token: string | null) => {
  useAuthStore.setState({token, user: null, isHydrating: false});
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route
          path="/protected"
          element={
            <ProtectedRoute>
              <div>secret content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
};

test('renders children when authenticated', () => {
  renderWithRoute('valid-token');
  expect(screen.getByText('secret content')).toBeInTheDocument();
});

test('redirects to /login when unauthenticated', () => {
  renderWithRoute(null);
  expect(screen.getByText('login page')).toBeInTheDocument();
});

test('shows loading state while hydrating', () => {
  useAuthStore.setState({token: null, user: null, isHydrating: true});
  render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route
          path="/protected"
          element={
            <ProtectedRoute>
              <div>secret content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  expect(screen.queryByText('login page')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toBeInTheDocument();
});
