import {
  type AuthTokens,
  autoSignIn,
  confirmResetPassword,
  confirmSignUp,
  confirmUserAttribute,
  fetchAuthSession,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updatePassword,
  updateUserAttribute,
  updateUserAttributes,
} from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';

import type { AuthSession } from '@/stores/auth.store';

// Cognito exception names throw by amplify as error.name
export const USERNAME_EXISTS_ERROR = 'UsernameExistsException';
export const INVALID_PASSWORD_ERROR = 'InvalidPasswordException';
export const CODE_MISMATCH_ERROR = 'CodeMismatchException';
export const EXPIRED_CODE_ERROR = 'ExpiredCodeException';
export const NOT_AUTHORIZED_ERROR = 'NotAuthorizedException';
export const USER_NOT_FOUND_ERROR = 'UserNotFoundException';
export const TOO_MANY_REQUESTS_ERROR = 'TooManyRequestsException';
export const LIMIT_EXCEEDED_ERROR = 'LimitExceededException';
export const TOO_MANY_FAILED_ATTEMPTS_ERROR = 'TooManyFailedAttemptsException';
export const INVALID_PARAMETER_ERROR = 'InvalidParameterException';
// the email belongs to another account
export const ALIAS_EXISTS_ERROR = 'AliasExistsException';
export const USER_ALREADY_AUTHENTICATED_ERROR =
  'UserAlreadyAuthenticatedException';
// thrown by Amplify itself when it holds no tokens (e.g. the refresh token expired)
export const USER_UNAUTHENTICATED_ERROR = 'UserUnAuthenticatedException';

// too many requests or attempts: wait before trying again
export const TOO_MANY_ATTEMPTS_ERRORS = [
  TOO_MANY_REQUESTS_ERROR,
  LIMIT_EXCEEDED_ERROR,
  TOO_MANY_FAILED_ATTEMPTS_ERROR,
];

/**
 * Too many requests or attempts: wait before trying again
 *
 * a sign-in with too many wrong passwords is a NotAuthorizedException
 * ("Password attempts exceeded"), not a limit error
 */
export const isTooManyAttemptsError = (error: Error): boolean =>
  TOO_MANY_ATTEMPTS_ERRORS.includes(error.name) ||
  (error.name === NOT_AUTHORIZED_ERROR &&
    /attempts exceeded/i.test(error.message));

/**
 * The signed-in session is over, for a request that needs it (e.g. a password change):
 * Amplify has no tokens left, or Cognito revoked the access token
 * (e.g. a global sign-out), which is also a NotAuthorizedException
 */
export const isSessionEndedError = (error: Error): boolean =>
  error.name === USER_UNAUTHENTICATED_ERROR ||
  (error.name === NOT_AUTHORIZED_ERROR && /revoked/i.test(error.message));

export interface ErrorMessage {
  title: string;
  message?: string;
}

/**
 * What to tell the user when an email change fails, on its request or its confirmation
 *
 * check `isSessionEndedError` first: it needs the session expired flow, not a message
 * an expired code is handled by the code screen, which sends a new one
 */
export const describeEmailChangeError = (error: Error): ErrorMessage => {
  if (isTooManyAttemptsError(error)) {
    return {
      title: 'Muitas tentativas.',
      message: 'Aguarde alguns minutos e tente novamente.',
    };
  }
  switch (error.name) {
    case ALIAS_EXISTS_ERROR:
      return { title: 'Este e-mail já está em uso por outra conta.' };
    case INVALID_PARAMETER_ERROR:
      return { title: 'E-mail inválido.' };
    case CODE_MISMATCH_ERROR:
      return { title: 'Código inválido. Verifique e tente novamente.' };
    default:
      return {
        title: 'Não foi possível alterar seu e-mail.',
        message: 'Tente novamente.',
      };
  }
};

// errors thrown on a token refresh that ended the session: Amplify clears its tokens
// (an expired refresh token is NotAuthorizedException, which Amplify returns as no tokens)
// mirrors `isAuthenticationError` in Amplify's TokenOrchestrator
export const SESSION_ENDED_ERRORS = [
  NOT_AUTHORIZED_ERROR,
  'TokenRevokedException',
  USER_NOT_FOUND_ERROR,
  'PasswordResetRequiredException',
  'UserNotConfirmedException',
  'RefreshTokenReuseException',
];

export interface SignUpPayload {
  name: string;
  email: string;
  password: string;
}

export interface ConfirmSignUpPayload {
  email: string;
  code: string;
}

export interface SignInPayload {
  email: string;
  password: string;
}

export interface ConfirmResetPasswordPayload {
  email: string;
  code: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export type SignInResult =
  | { isSignedIn: true; session: AuthSession }
  | { isSignedIn: false; nextStep: 'CONFIRM_SIGN_UP' }; // the password is right but the email was never confirmed

// name and email claims of the signed-in user's ID token
export interface AuthIdentity {
  name: string;
  email: string;
}

/**
 * The app's session from Amplify's tokens
 *
 * fetchAuthSession does not provide the refresh token,
 * so it's read from the Cognito token store
 */
const toSession = async (tokens?: AuthTokens): Promise<AuthSession> => {
  const accessToken = tokens?.accessToken;
  const idToken = tokens?.idToken;
  const accessExp = accessToken?.payload.exp;
  const idExp = idToken?.payload.exp;

  const stored =
    await cognitoUserPoolsTokenProvider.authTokenStore.loadTokens();

  if (
    !accessToken ||
    !idToken ||
    !accessExp ||
    !idExp ||
    !stored?.refreshToken
  ) {
    throw new Error('Incomplete Cognito session.');
  }

  return {
    accessToken: accessToken.toString(),
    idToken: idToken.toString(),
    refreshToken: stored.refreshToken,
    // the API checks the ID token, so the earlier expiry counts
    expiresAt: Math.min(accessExp, idExp) * 1000,
  };
};

const AuthService = {
  /**
   * Creates the Cognito account (UNCONFIRMED) and emails the confirmation code
   * Only the name, email and password go to Cognito
   *
   * autoSignIn: true makes Amplify hold the credentials in memory (for 3 minutes)
   * so autoSignIn() can sign in right after the code is confirmed
   */
  signUp: async ({ name, email, password }: SignUpPayload): Promise<void> => {
    await signUp({
      username: email,
      password,
      options: { userAttributes: { email, name }, autoSignIn: true },
    });
  },

  /**
   * Confirms the email
   *
   * autoSignIn is false when Amplify's auto sign-in is gone
   * confirmed after 3 minutes, or the app restarted since `signUp`
   * the user must then sign in with their password otherwise
   */
  confirmSignUp: async ({
    email,
    code,
  }: ConfirmSignUpPayload): Promise<{ autoSignIn: boolean }> => {
    const { nextStep } = await confirmSignUp({
      username: email,
      confirmationCode: code,
    });
    return { autoSignIn: nextStep.signUpStep === 'COMPLETE_AUTO_SIGN_IN' };
  },

  /**
   * Resend sign-up confirmation code to user's email
   */
  resendSignUpCode: async (email: string): Promise<void> => {
    await resendSignUpCode({ username: email });
  },

  /**
   * Signs in after confirmSignUp and returns the new session
   */
  autoSignIn: async (): Promise<AuthSession> => {
    const { isSignedIn } = await autoSignIn();
    if (!isSignedIn) throw new Error('Auto sign-in did not complete.');
    return AuthService.getSession();
  },

  /**
   * Signs in with email and password (Cognito USER_SRP_AUTH)
   *
   * An unconfirmed account is not an error:
   * Amplify returns the CONFIRM_SIGN_UP step, and only after checking the password
   */
  signIn: async ({ email, password }: SignInPayload): Promise<SignInResult> => {
    const attempt = () =>
      signIn({
        username: email.trim(),
        password,
        options: { authFlowType: 'USER_SRP_AUTH' },
      });

    let result: Awaited<ReturnType<typeof attempt>>;
    try {
      result = await attempt();
    } catch (error) {
      if ((error as Error).name !== USER_ALREADY_AUTHENTICATED_ERROR) {
        throw error;
      }
      // stale Amplify tokens (e.g. the app's session was cleared): start over
      await signOut();
      result = await attempt();
    }

    if (result.isSignedIn) {
      return { isSignedIn: true, session: await AuthService.getSession() };
    }
    if (result.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
      return { isSignedIn: false, nextStep: 'CONFIRM_SIGN_UP' };
    }
    // MFA, new password, reset password... the pool doesn't use them
    throw new Error(`Unsupported sign-in step: ${result.nextStep.signInStep}`);
  },

  /**
   * Emails a 6-digit code to reset the password
   *
   * the pool hides whether the account exists (preventUserExistenceErrors):
   * an unknown email also succeeds, with no email sent
   * an email never confirmed may throw InvalidParameterException instead
   */
  resetPassword: async (email: string): Promise<void> => {
    await resetPassword({ username: email.trim() });
  },

  /**
   * Checks the code and sets the new password, in one call:
   * Cognito can't check the code alone
   *
   * an unknown email throws CodeMismatchException, like a wrong code
   * the user is not signed in afterwards
   */
  confirmResetPassword: async ({
    email,
    code,
    password,
  }: ConfirmResetPasswordPayload): Promise<void> => {
    await confirmResetPassword({
      username: email.trim(),
      confirmationCode: code,
      newPassword: password,
    });
  },

  /**
   * Changes the signed-in user's password (Cognito ChangePassword)
   *
   * Cognito checks the current password: a wrong one throws NotAuthorizedException,
   * and repeated wrong ones LimitExceededException
   * the user stays signed in, here and on other devices
   */
  changePassword: async ({
    currentPassword,
    newPassword,
  }: ChangePasswordPayload): Promise<void> => {
    await updatePassword({ oldPassword: currentPassword, newPassword });
  },

  /**
   * Name and email of the signed-in user, from the ID token (no network call)
   */
  getIdentity: async (): Promise<AuthIdentity> => {
    const { tokens } = await fetchAuthSession();
    const { name, email } = tokens?.idToken?.payload ?? {};
    if (typeof name !== 'string' || typeof email !== 'string') {
      throw new Error('ID token has no name or email.');
    }
    return { name, email };
  },

  /**
   * Updates the signed-in user's name in Cognito
   *
   * the current ID token keeps the old name until it's renewed
   */
  updateName: async (name: string): Promise<void> => {
    await updateUserAttributes({ userAttributes: { name } });
  },

  /**
   * Requests a change of the signed-in user's email: Cognito emails a 6-digit code to the new one
   *
   * the pool keeps the original email (keepOriginal): the current email stays the active one,
   * for sign-in and every message, until the new one is confirmed. An unconfirmed change never
   * takes effect, so nothing is stored about it
   *
   * calling it again with the same email sends a new code to it; with another email, it replaces the change
   */
  requestEmailChange: async (email: string): Promise<void> => {
    await updateUserAttribute({
      userAttribute: { attributeKey: 'email', value: email.trim() },
    });
  },

  /**
   * Confirms the email change with the code sent to the new email, which becomes the account's
   *
   * the current ID token keeps the old email until it's renewed
   */
  confirmEmailChange: async (code: string): Promise<void> => {
    await confirmUserAttribute({
      userAttributeKey: 'email',
      confirmationCode: code,
    });
  },

  /**
   * Restore the signed-in user's tokens from Amplify
   */
  getSession: async (): Promise<AuthSession> => {
    const { tokens } = await fetchAuthSession();
    return toSession(tokens);
  },

  /**
   * Renews the tokens with the refresh token
   *
   * forced: Amplify alone only refreshes within 5 seconds of the expiry
   *
   * null when the session is over (refresh token expired or revoked, user gone):
   * Amplify has then dropped its tokens
   * throws otherwise (offline, throttled), when the session is still good
   */
  refreshSession: async (): Promise<AuthSession | null> => {
    let tokens: AuthTokens | undefined;
    try {
      ({ tokens } = await fetchAuthSession({ forceRefresh: true }));
    } catch (error) {
      if (SESSION_ENDED_ERRORS.includes((error as Error).name)) return null;
      throw error;
    }
    // an expired refresh token comes back as no tokens, not as an error
    if (!tokens?.accessToken || !tokens.idToken) return null;
    return toSession(tokens);
  },

  /**
   * Trigger Cognito's sign-out action
   */
  signOut: async (): Promise<void> => {
    await signOut();
  },
};

export default AuthService;
