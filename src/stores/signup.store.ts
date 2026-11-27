import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ProfileFormPayload } from '@/services/profile.service';

/**
 * Sign-up data kept until the API profile exists, so an interrupted
 * sign-up resumes with the form filled. Never holds the password.
 */
interface SignupState {
  form: ProfileFormPayload | null;
  pendingEmail: string | null; // cognito account email waiting for confirmation
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setForm: (form: ProfileFormPayload) => void;
  setPendingEmail: (email: string | null) => void;
  clear: () => void;
}

export const useSignupStore = create<SignupState>()(
  persist(
    (set) => ({
      form: null,
      pendingEmail: null,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      setForm: (form) => set({ form }),
      setPendingEmail: (pendingEmail) => set({ pendingEmail }),
      clear: () => set({ form: null, pendingEmail: null }),
    }),
    {
      name: '@signup',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ form, pendingEmail }) => ({ form, pendingEmail }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
