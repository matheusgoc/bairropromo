import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import SessionService, {
  SessionExpiredError,
} from '@/services/session.service';
import HttpService, { HttpError, retryUnlessClientError } from './http.service';

jest.mock('@/services/session.service', () => ({
  __esModule: true,
  ...jest.requireActual<object>('@/services/session.service'), // the real SessionExpiredError
  default: { getIdToken: jest.fn(), refresh: jest.fn() },
}));
// session.service imports them; keep Amplify and AsyncStorage out
jest.mock('@/services/auth.service', () => ({ __esModule: true, default: {} }));
jest.mock('@/stores/auth.store', () => ({}));

const mockGetIdToken = jest.mocked(SessionService.getIdToken);
const mockRefresh = jest.mocked(SessionService.refresh);
const mockFetch = jest.fn<typeof fetch>();
globalThis.fetch = mockFetch as unknown as typeof fetch;

const response = (status: number, body?: unknown) =>
  new Response(body === undefined ? '' : JSON.stringify(body), { status });

const authHeader = (call: number) =>
  (mockFetch.mock.calls[call][1]?.headers as Record<string, string>)[
    'Authorization'
  ];

beforeEach(() => {
  jest.clearAllMocks();
});

describe('HttpService', () => {
  it('sends the ID token as a Bearer token', async () => {
    mockGetIdToken.mockResolvedValueOnce('id');
    mockFetch.mockResolvedValueOnce(response(200, { ok: true }));

    await expect(HttpService.get('/profile')).resolves.toEqual({ ok: true });
    expect(authHeader(0)).toBe('Bearer id');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('renews a rejected token and retries once', async () => {
    mockGetIdToken.mockResolvedValueOnce('id');
    mockRefresh.mockResolvedValueOnce('new-id');
    mockFetch
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { ok: true }));

    await expect(HttpService.get('/profile')).resolves.toEqual({ ok: true });
    expect(mockRefresh).toHaveBeenCalledWith('id');
    expect(authHeader(1)).toBe('Bearer new-id');
  });

  it('throws the second 401', async () => {
    mockGetIdToken.mockResolvedValueOnce('id');
    mockRefresh.mockResolvedValueOnce('new-id');
    mockFetch
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(401));

    await expect(HttpService.get('/profile')).rejects.toMatchObject({
      status: 401,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 401 sent without a token', async () => {
    mockGetIdToken.mockResolvedValueOnce(undefined);
    mockFetch.mockResolvedValueOnce(response(401));

    await expect(HttpService.get('/profile')).rejects.toBeInstanceOf(HttpError);
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('makes no request when the session expired', async () => {
    mockGetIdToken.mockRejectedValueOnce(new SessionExpiredError());

    await expect(HttpService.get('/profile')).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('retryUnlessClientError', () => {
  it('retries network and server errors only', () => {
    expect(retryUnlessClientError(0, new Error('offline'))).toBe(true);
    expect(retryUnlessClientError(0, new HttpError(500, 'HTTP 500'))).toBe(
      true,
    );
    expect(retryUnlessClientError(0, new HttpError(404, 'HTTP 404'))).toBe(
      false,
    );
    expect(retryUnlessClientError(0, new SessionExpiredError())).toBe(false);
  });
});
