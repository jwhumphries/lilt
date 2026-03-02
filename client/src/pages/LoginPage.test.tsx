import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router-dom';
import {vi} from 'vitest';
import LoginPage from './LoginPage';
import * as authApi from '../api/auth';

vi.mock('../api/auth');

const renderPage = () =>
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );

test('renders email and password fields', () => {
  renderPage();
  expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
});

test('shows error message on failed login', async () => {
  vi.mocked(authApi.login).mockRejectedValue(new Error('Unauthorized'));
  renderPage();

  await userEvent.type(screen.getByLabelText(/email/i), 'bad@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'wrongpass');
  await userEvent.click(screen.getByRole('button', {name: /sign in/i}));

  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      /invalid email or password/i,
    ),
  );
});

test('calls login with form values on submit', async () => {
  vi.mocked(authApi.login).mockResolvedValue({
    token: 'tok',
    user: {id: 1, email: 'a@b.com', username: 'ab', display_name: 'AB'},
  });
  renderPage();

  await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'password123');
  await userEvent.click(screen.getByRole('button', {name: /sign in/i}));

  await waitFor(() =>
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'a@b.com',
      password: 'password123',
    }),
  );
});
