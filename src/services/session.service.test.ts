import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import AuthService from '@/services/auth.service';
import { AuthSession, useAuthStore } from '@/stores/auth.store';
import SessionService, { SessionExpiredError } from './session.service';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);
jest.mock('@/services/auth.service', () => ({
  __esModule: true,
  default: { refreshSession: jest.fn(), signOut: jest.fn() },
}));

const mockRefreshSession = jest.mocked(AuthService.refreshSession);
const mockSignOut = jest.mocked(AuthService.signOut);

const HOUR = 60 * 60 * 1000;

const sessionOf = (idToken: string, expiresAt: number): AuthSession => ({
  accessToken: `${idToken}-access`,
  idToken,
  refreshToken: 'refresh',
  expiresAt,
});

const fresh = () => sessionOf('id', Date.now() + HOUR);
const expired = () => sessionOf('id', Date.now() - 1000);
const renewed = () => sessionOf('new-id', Date.now() + HOUR);

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ session: null, sessionExpired: false });
});

describe('SessionService.getIdToken', () => {
  it('returns undefined when signed out, without calling Amplify', async () => {
    await expect(SessionService.getIdToken()).resolves.toBeUndefined();
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it('returns a fresh token as is', async () => {
    useAuthStore.setState({ session: fresh() });

    await expect(SessionService.getIdToken()).resolves.toBe('id');
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it('refreshes a token about to expire and stores the new session', async () => {
    useAuthStore.setState({ session: sessionOf('id', Date.now() + 30_000) });
    const session = renewed();
    mockRefreshSession.mockResolvedValueOnce(session);

    await expect(SessionService.getIdToken()).resolves.toBe('new-id');
    expect(useAuthStore.getState().session).toEqual(session);
  });

  it('shares one refresh between concurrent requests', async () => {
    useAuthStore.setState({ session: expired() });
    mockRefreshSession.mockResolvedValueOnce(renewed());

    const tokens = await Promise.all([
      SessionService.getIdToken(),
      SessionService.getIdToken(),
      SessionService.getIdToken(),
    ]);

    expect(tokens).toEqual(['new-id', 'new-id', 'new-id']);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
  });

  it('signs out when the refresh token is rejected', async () => {
    useAuthStore.setState({ session: expired() });
    mockRefreshSession.mockResolvedValueOnce(null);

    await expect(SessionService.getIdToken()).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({
      session: null,
      sessionExpired: true,
    });
  });

  it('keeps the session when it cannot refresh now (offline)', async () => {
    const session = expired();
    useAuthStore.setState({ session });
    mockRefreshSession.mockRejectedValueOnce(
      Object.assign(new Error('offline'), { name: 'NetworkError' }),
    );

    await expect(SessionService.getIdToken()).rejects.toMatchObject({
      name: 'NetworkError',
    });
    expect(useAuthStore.getState()).toMatchObject({
      session,
      sessionExpired: false,
    });
  });

  it('refreshes again after a failed refresh', async () => {
    useAuthStore.setState({ session: expired() });
    mockRefreshSession
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(renewed());

    await expect(SessionService.getIdToken()).rejects.toThrow('offline');
    await expect(SessionService.getIdToken()).resolves.toBe('new-id');
  });
});

describe('SessionService.refresh', () => {
  it('returns the stored token when another request already renewed it', async () => {
    useAuthStore.setState({ session: renewed() });

    await expect(SessionService.refresh('id')).resolves.toBe('new-id');
    expect(mockRefreshSession).not.toHaveBeenCalled();
  });

  it('renews the token a request was rejected with', async () => {
    useAuthStore.setState({ session: fresh() });
    mockRefreshSession.mockResolvedValueOnce(renewed());

    await expect(SessionService.refresh('id')).resolves.toBe('new-id');
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
  });

  it('does not restore a session signed out during the refresh', async () => {
    useAuthStore.setState({ session: expired() });
    mockRefreshSession.mockImplementationOnce(async () => {
      useAuthStore.getState().signOut();
      return renewed();
    });

    await expect(SessionService.refresh()).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(useAuthStore.getState().session).toBeNull();
  });
});
