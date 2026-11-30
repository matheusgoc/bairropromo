import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ProfileFormPayload } from '@/services/profile.service';

/**
 * Where an unfinished sign-up stopped:
 *
 * - password: form saved, the Cognito account isn't created yet
 * - confirmation: the account exists and waits for the email code
 * - profile: email confirmed, the API profile is missing (needs a sign-in)
 */
export type SignupStep = 'password' | 'confirmation' | 'profile';

/**
 * sign-up data kept until the API profile exists
 * so an interrupted sign-up resumes with the form filled
 * never holds the password
 */
interface SignupState {
  form: ProfileFormPayload | null;
  step: SignupStep | null;
  pendingEmail: string | null; // cognito account email, from confirmation on
  _hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  setForm: (form: ProfileFormPayload) => void;
  setStep: (step: SignupStep, email: string) => void;
  clear: () => void;
}

export const useSignupStore = create<SignupState>()(
  persist(
    (set) => ({
      form: null,
      step: null,
      pendingEmail: null,
      _hasHydrated: false,
      setHasHydrated: (v) => set({ _hasHydrated: v }),
      // editing the form again doesn't undo a later step
      setForm: (form) =>
        set(({ step }) => ({ form, step: step ?? 'password' })),
      setStep: (step, pendingEmail) => set({ step, pendingEmail }),
      clear: () => set({ form: null, step: null, pendingEmail: null }),
    }),
    {
      name: '@signup',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ form, step, pendingEmail }) => ({
        form,
        step,
        pendingEmail,
      }),
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
