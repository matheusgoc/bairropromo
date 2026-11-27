import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface AuthSession {
  accessToken: string; // authorization token
  idToken: string; // authentication token used to request API
  refreshToken: string; // refresh token
  expiresAt: number; // milliseconds
}

interface AuthState {
  session: AuthSession | null;
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setSession: (session: AuthSession) => void;
  signOut: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      setSession: (session) => set({ session }),
      signOut: () => set({ session: null }),
    }),
    {
      name: '@auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ session }) => ({ session }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);

export const getAuthToken = () => useAuthStore.getState().session?.idToken;
