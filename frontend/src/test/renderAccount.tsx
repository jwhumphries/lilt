import {QueryClientProvider} from '@tanstack/react-query';
import {render} from '@testing-library/react';
import {Fragment, StrictMode} from 'react';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router';
import {createQueryClient} from '../api/queryClient';
import {AccountRoute} from '../pages/AccountRoute';

function Address() {
  const {pathname, search} = useLocation();
  return <output aria-label="Address">{pathname + search}</output>;
}

export function newClient() {
  const client = createQueryClient();
  client.setDefaultOptions({queries: {retry: false, staleTime: 60_000}});
  return client;
}

/** The account pages as in the app; every other page is only its address. */
export function renderAccount(
  route: string,
  // happy-dom closes a dialog for good when StrictMode runs its effects twice.
  {client = newClient(), strict = false} = {},
) {
  const Mode = strict ? StrictMode : Fragment;
  render(
    <Mode>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[route]}>
          <Address />
          <Routes>
            <Route path="login" element={<AccountRoute page="LoginPage" />} />
            <Route path="signup" element={<AccountRoute page="SignupPage" />} />
            <Route path="reset" element={<AccountRoute page="ResetPage" />} />
            <Route
              path="reset/confirm"
              element={<AccountRoute page="NewPasswordPage" />}
            />
            <Route path="verify" element={<AccountRoute page="VerifyPage" />} />
            <Route
              path="settings"
              element={<AccountRoute page="SettingsPage" />}
            />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Mode>,
  );
  return client;
}
