import {useEffect} from 'react';
import {Route, Routes} from 'react-router';
import {Layout} from './components/Layout';
import {whenIdle} from './lib/whenIdle';
import {AccountRoute} from './pages/AccountRoute';
import {AdminRoute} from './pages/AdminRoute';
import {DocumentPage} from './pages/DocumentPage';
import {DocumentsPage} from './pages/DocumentsPage';
import {HomePage} from './pages/HomePage';
import {loadAccountPages} from './pages/loadAccountPages';
import {NotFoundPage} from './pages/NotFoundPage';

export function App() {
  // So that opening one of these has nothing to wait for.
  useEffect(() => whenIdle(() => void loadAccountPages().catch(() => {})), []);

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="documents/:id" element={<DocumentPage />} />
        <Route path="login" element={<AccountRoute page="LoginPage" />} />
        <Route path="signup" element={<AccountRoute page="SignupPage" />} />
        <Route path="reset" element={<AccountRoute page="ResetPage" />} />
        <Route
          path="reset/confirm"
          element={<AccountRoute page="NewPasswordPage" />}
        />
        <Route path="verify" element={<AccountRoute page="VerifyPage" />} />
        <Route path="settings" element={<AccountRoute page="SettingsPage" />} />
        <Route path="admin" element={<AdminRoute />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
