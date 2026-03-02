import {create} from 'zustand';

export interface User {
  id: number;
  email: string;
  username: string;
  display_name: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  // True while the app is attempting an initial silent refresh on mount.
  // ProtectedRoute uses this to avoid a premature redirect to /login.
  isHydrating: boolean;
  setAuth: (token: string, user: User) => void;
  clearAuth: () => void;
  setHydrating: (value: boolean) => void;
}

// Token is intentionally NOT persisted — it lives in memory only.
// Session is restored on page load via the httpOnly refresh_token cookie
// (see App.tsx silent refresh on mount).
export const useAuthStore = create<AuthState>()(set => ({
  token: null,
  user: null,
  isHydrating: true,
  setAuth: (token, user) => set({token, user}),
  clearAuth: () => set({token: null, user: null}),
  setHydrating: value => set({isHydrating: value}),
}));
