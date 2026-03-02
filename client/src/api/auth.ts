import client from './client';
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
