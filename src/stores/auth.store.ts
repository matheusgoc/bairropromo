import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface AuthSession {
  accessToken: string; // authorization token
  idToken: string; // authentication token used to request API
  refreshToken: string; // refresh token
  expiresAt: number; // milliseconds, when the access or ID token expires (the earlier)
}

// renew the tokens this long before they expire, so none expires mid-request
export const SESSION_REFRESH_MARGIN_MS = 60_000;

export const isSessionExpiring = (session: AuthSession, now = Date.now()) =>
  session.expiresAt - SESSION_REFRESH_MARGIN_MS <= now;

interface AuthState {
  session: AuthSession | null;
  // the refresh token was rejected and the session dropped (not persisted)
  sessionExpired: boolean;
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setSession: (session: AuthSession) => void;
  signOut: () => void;
  expireSession: () => void;
  clearSessionExpired: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      sessionExpired: false,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      setSession: (session) => set({ session }),
      signOut: () => set({ session: null }),
      expireSession: () => set({ session: null, sessionExpired: true }),
      clearSessionExpired: () => set({ sessionExpired: false }),
    }),
    {
      name: '@auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ session }) => ({ session }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
