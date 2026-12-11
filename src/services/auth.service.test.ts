import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  confirmResetPassword,
  confirmUserAttribute,
  fetchAuthSession,
  resetPassword,
  signIn,
  signOut,
  updatePassword,
  updateUserAttribute,
  updateUserAttributes,
} from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';

import AuthService, {
  describeEmailChangeError,
  isSessionEndedError,
  isTooManyAttemptsError,
} from './auth.service';

jest.mock('aws-amplify/auth', () => ({
  autoSignIn: jest.fn(),
  confirmResetPassword: jest.fn(),
  confirmSignUp: jest.fn(),
  confirmUserAttribute: jest.fn(),
  fetchAuthSession: jest.fn(),
  resendSignUpCode: jest.fn(),
  resetPassword: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  signUp: jest.fn(),
  updatePassword: jest.fn(),
  updateUserAttribute: jest.fn(),
  updateUserAttributes: jest.fn(),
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

type FetchAuthSessionResult = Awaited<ReturnType<typeof fetchAuthSession>>;

const tokensOf = (
  idPayload: Record<string, unknown>,
  accessExp = 100,
  access = 'access',
  id = 'id',
) => ({
  tokens: {
    accessToken: { toString: () => access, payload: { exp: accessExp } },
    idToken: { toString: () => id, payload: { exp: 100, ...idPayload } },
  },
});

const mockTokens = (idPayload: Record<string, unknown>) =>
  mockFetchAuthSession.mockResolvedValue(
    tokensOf(idPayload) as unknown as FetchAuthSessionResult,
  );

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

describe('AuthService.resetPassword', () => {
  const mockReset = jest.mocked(resetPassword);

  it('requests a code for the trimmed email', async () => {
    await AuthService.resetPassword(' ana@example.com ');

    expect(mockReset).toHaveBeenCalledWith({ username: 'ana@example.com' });
  });

  it('throws Cognito errors as is', async () => {
    mockReset.mockRejectedValueOnce(cognitoError('InvalidParameterException'));

    await expect(
      AuthService.resetPassword('ana@example.com'),
    ).rejects.toMatchObject({ name: 'InvalidParameterException' });
  });
});

describe('AuthService.confirmResetPassword', () => {
  const mockConfirm = jest.mocked(confirmResetPassword);
  const payload = {
    email: ' ana@example.com ',
    code: '123456',
    password: 'Secret123',
  };

  it('sends the code and the new password together', async () => {
    await AuthService.confirmResetPassword(payload);

    expect(mockConfirm).toHaveBeenCalledWith({
      username: 'ana@example.com',
      confirmationCode: '123456',
      newPassword: 'Secret123',
    });
  });

  it('throws Cognito errors as is', async () => {
    mockConfirm.mockRejectedValueOnce(cognitoError('CodeMismatchException'));

    await expect(
      AuthService.confirmResetPassword(payload),
    ).rejects.toMatchObject({ name: 'CodeMismatchException' });
  });
});

describe('AuthService.changePassword', () => {
  const mockUpdatePassword = jest.mocked(updatePassword);
  const payload = { currentPassword: 'Old12345', newPassword: 'New12345!' };

  it('sends the current and the new password', async () => {
    await AuthService.changePassword(payload);

    expect(mockUpdatePassword).toHaveBeenCalledWith({
      oldPassword: 'Old12345',
      newPassword: 'New12345!',
    });
  });

  it('throws a wrong current password as is', async () => {
    mockUpdatePassword.mockRejectedValueOnce(
      cognitoError('NotAuthorizedException'),
    );

    await expect(AuthService.changePassword(payload)).rejects.toMatchObject({
      name: 'NotAuthorizedException',
    });
  });
});

describe('isTooManyAttemptsError', () => {
  it.each([
    'TooManyRequestsException',
    'LimitExceededException',
    'TooManyFailedAttemptsException',
  ])('is true for %s', (name) => {
    expect(isTooManyAttemptsError(cognitoError(name))).toBe(true);
  });

  it('is true for a sign-in with too many wrong passwords', () => {
    const error = Object.assign(new Error('Password attempts exceeded'), {
      name: 'NotAuthorizedException',
    });
    expect(isTooManyAttemptsError(error)).toBe(true);
  });

  it('is false for a wrong password or another error', () => {
    expect(isTooManyAttemptsError(cognitoError('NotAuthorizedException'))).toBe(
      false,
    );
    expect(isTooManyAttemptsError(cognitoError('NetworkError'))).toBe(false);
  });
});

describe('isSessionEndedError', () => {
  it('is true when Amplify holds no tokens', () => {
    expect(
      isSessionEndedError(cognitoError('UserUnAuthenticatedException')),
    ).toBe(true);
  });

  it('is true for a revoked access token', () => {
    const error = Object.assign(new Error('Access Token has been revoked'), {
      name: 'NotAuthorizedException',
    });
    expect(isSessionEndedError(error)).toBe(true);
  });

  it('is false for a wrong password', () => {
    const error = Object.assign(new Error('Incorrect username or password.'), {
      name: 'NotAuthorizedException',
    });
    expect(isSessionEndedError(error)).toBe(false);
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

describe('AuthService.updateName', () => {
  const mockUpdate = jest.mocked(updateUserAttributes);

  it('updates only the name attribute', async () => {
    await AuthService.updateName('Ana Lima');

    expect(mockUpdate).toHaveBeenCalledWith({
      userAttributes: { name: 'Ana Lima' },
    });
  });

  it('throws Cognito errors as is', async () => {
    mockUpdate.mockRejectedValueOnce(cognitoError('NotAuthorizedException'));

    await expect(AuthService.updateName('Ana Lima')).rejects.toMatchObject({
      name: 'NotAuthorizedException',
    });
  });
});

describe('AuthService.requestEmailChange', () => {
  const mockUpdate = jest.mocked(updateUserAttribute);

  it('requests the trimmed email for the email attribute', async () => {
    await AuthService.requestEmailChange(' ana.lima@example.com ');

    expect(mockUpdate).toHaveBeenCalledWith({
      userAttribute: { attributeKey: 'email', value: 'ana.lima@example.com' },
    });
  });

  it('throws Cognito errors as is', async () => {
    mockUpdate.mockRejectedValueOnce(cognitoError('AliasExistsException'));

    await expect(
      AuthService.requestEmailChange('ana.lima@example.com'),
    ).rejects.toMatchObject({ name: 'AliasExistsException' });
  });
});

describe('AuthService.confirmEmailChange', () => {
  const mockConfirm = jest.mocked(confirmUserAttribute);

  it('confirms the email attribute with the code', async () => {
    await AuthService.confirmEmailChange('123456');

    expect(mockConfirm).toHaveBeenCalledWith({
      userAttributeKey: 'email',
      confirmationCode: '123456',
    });
  });

  it('throws Cognito errors as is', async () => {
    mockConfirm.mockRejectedValueOnce(cognitoError('CodeMismatchException'));

    await expect(
      AuthService.confirmEmailChange('000000'),
    ).rejects.toMatchObject({ name: 'CodeMismatchException' });
  });
});

describe('describeEmailChangeError', () => {
  it.each([
    ['TooManyRequestsException', 'Muitas tentativas.'],
    ['LimitExceededException', 'Muitas tentativas.'],
    ['AliasExistsException', 'Este e-mail já está em uso por outra conta.'],
    ['InvalidParameterException', 'E-mail inválido.'],
    ['CodeMismatchException', 'Código inválido. Verifique e tente novamente.'],
    ['NetworkError', 'Não foi possível alterar seu e-mail.'],
  ])('describes %s', (name, title) => {
    expect(describeEmailChangeError(cognitoError(name)).title).toBe(title);
  });

  it('asks to wait after too many attempts', () => {
    expect(
      describeEmailChangeError(cognitoError('LimitExceededException')),
    ).toEqual({
      title: 'Muitas tentativas.',
      message: 'Aguarde alguns minutos e tente novamente.',
    });
  });
});

describe('AuthService.refreshSession', () => {
  it('forces a refresh and returns the renewed session', async () => {
    mockFetchAuthSession.mockResolvedValueOnce(
      tokensOf(
        { exp: 200 },
        200,
        'new-access',
        'new-id',
      ) as unknown as FetchAuthSessionResult,
    );

    await expect(AuthService.refreshSession()).resolves.toEqual({
      accessToken: 'new-access',
      idToken: 'new-id',
      refreshToken: 'refresh',
      expiresAt: 200_000,
    });
    expect(mockFetchAuthSession).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it('expires at the earlier of the access and ID token expiries', async () => {
    mockFetchAuthSession.mockResolvedValueOnce(
      tokensOf({ exp: 150 }, 300) as unknown as FetchAuthSessionResult,
    );

    await expect(AuthService.refreshSession()).resolves.toMatchObject({
      expiresAt: 150_000,
    });
  });

  it('returns null when the refresh token expired (no tokens)', async () => {
    mockFetchAuthSession.mockResolvedValueOnce({
      tokens: undefined,
    } as FetchAuthSessionResult);

    await expect(AuthService.refreshSession()).resolves.toBeNull();
  });

  it('returns null when the refresh token was revoked', async () => {
    mockFetchAuthSession.mockRejectedValueOnce(
      cognitoError('TokenRevokedException'),
    );

    await expect(AuthService.refreshSession()).resolves.toBeNull();
  });

  it('throws when it cannot refresh now (offline)', async () => {
    mockFetchAuthSession.mockRejectedValueOnce(cognitoError('NetworkError'));

    await expect(AuthService.refreshSession()).rejects.toMatchObject({
      name: 'NetworkError',
    });
  });
});
