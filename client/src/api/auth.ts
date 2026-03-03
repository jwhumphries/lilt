import client, {refreshClient} from './client';
import type {User} from '../store/authStore';

export interface AuthResponse {
  token: string;
  user: User;
}

export const signup = (data: {
  email: string;
  password: string;
  username: string;
  display_name: string;
}): Promise<AuthResponse> =>
  client.post('/auth/signup', data).then(r => r.data);

export const login = (data: {
  email: string;
  password: string;
}): Promise<AuthResponse> => client.post('/auth/login', data).then(r => r.data);

export const logout = (): Promise<void> =>
  client.delete('/auth/logout').then(() => undefined);

// Silently attempts to restore an in-memory token from the httpOnly refresh cookie.
// Called on app mount to re-hydrate sessions across page reloads.
export const refreshToken = (): Promise<AuthResponse> =>
  refreshClient.post('/auth/refresh').then(r => r.data);

// Exchanges a short-lived one-time OAuth code (from the redirect URL) for a JWT.
export const exchangeOAuthCode = (code: string): Promise<AuthResponse> =>
  client.post('/auth/exchange', {code}).then(r => r.data);
