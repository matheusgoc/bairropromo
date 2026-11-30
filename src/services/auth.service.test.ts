import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fetchAuthSession, signIn, signOut } from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';

import AuthService from './auth.service';

jest.mock('aws-amplify/auth', () => ({
  autoSignIn: jest.fn(),
  confirmSignUp: jest.fn(),
  fetchAuthSession: jest.fn(),
  resendSignUpCode: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  signUp: jest.fn(),
}));
jest.mock('aws-amplify/auth/cognito', () => ({
  cognitoUserPoolsTokenProvider: { authTokenStore: { loadTokens: jest.fn() } },
}));

const cognitoError = (name: string) =>
  Object.assign(new Error(`${name} message`), { name });

const mockSignIn = jest.mocked(signIn);
const mockSignOut = jest.mocked(signOut);
const mockFetchAuthSession = jest.mocked(fetchAuthSession);
const mockLoadTokens = jest.mocked(
  cognitoUserPoolsTokenProvider.authTokenStore.loadTokens,
);

const credentials = { email: ' ana@example.com ', password: 'secret123' };

const mockTokens = (idPayload: Record<string, unknown>) =>
  mockFetchAuthSession.mockResolvedValue({
    tokens: {
      accessToken: { toString: () => 'access', payload: { exp: 100 } },
      idToken: { toString: () => 'id', payload: idPayload },
    },
  } as unknown as Awaited<ReturnType<typeof fetchAuthSession>>);

beforeEach(() => {
  jest.clearAllMocks();
  mockTokens({ name: 'Ana Souza', email: 'ana@example.com' });
  mockLoadTokens.mockResolvedValue({ refreshToken: 'refresh' } as Awaited<
    ReturnType<typeof mockLoadTokens>
  >);
});

describe('AuthService.signIn', () => {
  it('signs in with SRP and returns the session', async () => {
    mockSignIn.mockResolvedValueOnce({
      isSignedIn: true,
      nextStep: { signInStep: 'DONE' },
    });

    await expect(AuthService.signIn(credentials)).resolves.toEqual({
      isSignedIn: true,
      session: {
        accessToken: 'access',
        idToken: 'id',
        refreshToken: 'refresh',
        expiresAt: 100_000,
      },
    });
    expect(mockSignIn).toHaveBeenCalledWith({
      username: 'ana@example.com',
      password: 'secret123',
      options: { authFlowType: 'USER_SRP_AUTH' },
    });
  });

  it('reports an account whose email is not confirmed', async () => {
    mockSignIn.mockResolvedValueOnce({
      isSignedIn: false,
      nextStep: { signInStep: 'CONFIRM_SIGN_UP' },
    });

    await expect(AuthService.signIn(credentials)).resolves.toEqual({
      isSignedIn: false,
      nextStep: 'CONFIRM_SIGN_UP',
    });
  });

  it('drops stale Amplify tokens and signs in again', async () => {
    mockSignIn
      .mockRejectedValueOnce(cognitoError('UserAlreadyAuthenticatedException'))
      .mockResolvedValueOnce({
        isSignedIn: true,
        nextStep: { signInStep: 'DONE' },
      });

    await expect(AuthService.signIn(credentials)).resolves.toMatchObject({
      isSignedIn: true,
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignIn).toHaveBeenCalledTimes(2);
  });

  it('throws a wrong email or password as is', async () => {
    mockSignIn.mockRejectedValueOnce(cognitoError('NotAuthorizedException'));

    await expect(AuthService.signIn(credentials)).rejects.toMatchObject({
      name: 'NotAuthorizedException',
    });
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('throws on a sign-in step the app does not support', async () => {
    mockSignIn.mockResolvedValueOnce({
      isSignedIn: false,
      nextStep: { signInStep: 'RESET_PASSWORD' },
    });

    await expect(AuthService.signIn(credentials)).rejects.toThrow(
      'Unsupported sign-in step: RESET_PASSWORD',
    );
  });
});

describe('AuthService.getIdentity', () => {
  it("returns the ID token's name and email", async () => {
    await expect(AuthService.getIdentity()).resolves.toEqual({
      name: 'Ana Souza',
      email: 'ana@example.com',
    });
  });

  it('throws when a claim is missing', async () => {
    mockTokens({ email: 'ana@example.com' });

    await expect(AuthService.getIdentity()).rejects.toThrow();
  });
});
