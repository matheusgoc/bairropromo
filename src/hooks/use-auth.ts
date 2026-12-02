import { router } from 'expo-router';
import { useEffect } from 'react';

import ToastService from '@/services/toast.service';
import { useAuthStore } from '@/stores/auth.store';

export function useAuth() {
  const session = useAuthStore((s) => s.session);
  const hydrated = useAuthStore((s) => s._hasHydrated);
  const setSession = useAuthStore((s) => s.setSession);
  const signOut = useAuthStore((s) => s.signOut);
  return {
    isSignedIn: !!session,
    isHydrating: !hydrated,
    session,
    setSession,
    signOut,
  };
}

/**
 * Opens the sign-in sheet over the current screen when the session expired
 * (refresh token rejected); dismissing it leaves the user browsing signed out
 */
export function useSessionExpiredRedirect() {
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const clearSessionExpired = useAuthStore((s) => s.clearSessionExpired);

  useEffect(() => {
    if (!sessionExpired) return;
    clearSessionExpired();
    ToastService.warn('Sessão expirada', 'Entre novamente para continuar.');
    router.push('/onboard/onboard-signin');
  }, [sessionExpired, clearSessionExpired]);
}
