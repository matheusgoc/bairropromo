import AuthService from '@/services/auth.service';
import { isSessionExpiring, useAuthStore } from '@/stores/auth.store';

// the refresh token was rejected: the user was signed out and must sign in again
export class SessionExpiredError extends Error {
  constructor() {
    super('Session expired.');
    this.name = 'SessionExpiredError';
  }
}

// one refresh at a time: concurrent requests wait for the same one
let inflight: Promise<string> | null = null;

const SessionService = {
  /**
   * The ID token to call the API with, renewed first when it's about to expire
   *
   * undefined when signed out (no Amplify call)
   */
  getIdToken: async (): Promise<string | undefined> => {
    const { session } = useAuthStore.getState();
    if (!session) return undefined;
    if (!isSessionExpiring(session)) return session.idToken;
    return SessionService.refresh();
  },

  /**
   * Renews the tokens with the refresh token and stores them
   *
   * `staleToken`: the token a request was rejected with; when the store already
   * holds another one, a concurrent refresh renewed it and that one is returned
   *
   * throws SessionExpiredError when the refresh token is rejected (signed out),
   * or Amplify's error when it can't refresh now (offline), keeping the session
   */
  refresh: (staleToken?: string): Promise<string> => {
    const current = useAuthStore.getState().session?.idToken;
    if (staleToken && current && current !== staleToken) {
      return Promise.resolve(current);
    }

    inflight ??= (async () => {
      try {
        const session = await AuthService.refreshSession();
        if (!session) {
          await SessionService.expire();
          throw new SessionExpiredError();
        }
        // signed out meanwhile: don't bring the session back
        if (!useAuthStore.getState().session) throw new SessionExpiredError();
        useAuthStore.getState().setSession(session);
        return session.idToken;
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  },

  /**
   * Signs out after the refresh token was rejected
   * the root layout then opens the sign-in screen
   */
  expire: async (): Promise<void> => {
    try {
      // Amplify has usually dropped its tokens already
      await AuthService.signOut();
    } catch {
      // the local session is cleared either way
    }
    useAuthStore.getState().expireSession();
  },
};

export default SessionService;
