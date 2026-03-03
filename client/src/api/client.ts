import axios from 'axios';
import {useAuthStore, type User} from '../store/authStore';

const client = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

client.interceptors.request.use(config => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Use a plain axios instance (no interceptors) to perform the token refresh,
// avoiding infinite retry loops if the refresh endpoint itself returns 401.
export const refreshClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
});

let isRefreshing = false;
type PendingResolver = (token: string) => void;
type PendingRejecter = (error: unknown) => void;
const pendingRequests: Array<{
  resolve: PendingResolver;
  reject: PendingRejecter;
}> = [];

const flushPending = (token: string) => {
  pendingRequests.splice(0).forEach(({resolve}) => resolve(token));
};

const rejectPending = (error: unknown) => {
  pendingRequests.splice(0).forEach(({reject}) => reject(error));
};

client.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config;

    if (error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // If a refresh is already in-flight, queue this request to retry after it
    // resolves instead of immediately rejecting.
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        pendingRequests.push({
          resolve: (token: string) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            resolve(client(originalRequest));
          },
          reject,
        });
      });
    }

    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const {data} = await refreshClient.post<{token: string; user: User}>(
        '/auth/refresh',
      );
      const {token, user} = data;
      useAuthStore.getState().setAuth(token, user);
      originalRequest.headers.Authorization = `Bearer ${token}`;
      flushPending(token);
      isRefreshing = false;
      return client(originalRequest);
    } catch (refreshError) {
      // Refresh failed — clear in-memory auth. ProtectedRoute will redirect
      // to /login on the next render cycle.
      useAuthStore.getState().clearAuth();
      rejectPending(refreshError);
      isRefreshing = false;
      return Promise.reject(error);
    }
  },
);

export default client;
