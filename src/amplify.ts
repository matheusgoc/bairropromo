// Safeguard only: Amplify loads this crypto.getRandomValues polyfill itself (Cognito's SRP sign-in needs it)
// Importing it first guarantees it's there.
import 'react-native-get-random-values';

import { Amplify } from 'aws-amplify';

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID ?? '',
      userPoolClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID ?? '',
      loginWith: { email: true },
      signUpVerificationMethod: 'code',
    },
  },
});
