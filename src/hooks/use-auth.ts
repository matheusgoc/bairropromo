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
