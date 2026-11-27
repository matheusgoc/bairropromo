import {
  autoSignIn,
  confirmSignUp,
  fetchAuthSession,
  resendSignUpCode,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito';

import type { AuthSession } from '@/stores/auth.store';

// Cognito exception names throw by amplify as error.name
export const USERNAME_EXISTS_ERROR = 'UsernameExistsException';
export const INVALID_PASSWORD_ERROR = 'InvalidPasswordException';
export const CODE_MISMATCH_ERROR = 'CodeMismatchException';
export const EXPIRED_CODE_ERROR = 'ExpiredCodeException';

export interface SignUpPayload {
  name: string;
  email: string;
  password: string;
}

export interface ConfirmSignUpPayload {
  email: string;
  code: string;
}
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
   * Restore the signed-in user's tokens from Amplify
   */
  getSession: async (): Promise<AuthSession> => {
    // restores accessToken, idToken and exp
    // fetchAuthSession do not provide refresh token
    const { tokens } = await fetchAuthSession();
    const accessToken = tokens?.accessToken;
    const idToken = tokens?.idToken;
    const exp = accessToken?.payload.exp;

    // restores refreshToken stored on Cognito provider
    const stored =
      await cognitoUserPoolsTokenProvider.authTokenStore.loadTokens();

    if (!accessToken || !idToken || !exp || !stored?.refreshToken) {
      throw new Error('Incomplete Cognito session.');
    }

    return {
      accessToken: accessToken.toString(),
      idToken: idToken.toString(),
      refreshToken: stored.refreshToken,
      expiresAt: exp * 1000,
    };
  },

  /**
   * Trigger Cognito's sign-out action
   */
  signOut: async (): Promise<void> => {
    await signOut();
  },
};

export default AuthService;
