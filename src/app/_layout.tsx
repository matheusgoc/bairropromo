// Configures Amplify (Cognito) before anything can call it.
import '@/amplify';

import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
  Stack,
  ThemeProvider,
} from 'expo-router';
import { FC, ReactNode, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { adaptNavigationTheme, PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useAuth, useSessionExpiredRedirect } from '@/hooks/use-auth';
import { customerOffersQuery } from '@/hooks/use-customer-offers';
import { profileQuery, useProfile } from '@/hooks/use-profile';
import { useSubscription } from '@/hooks/use-subscription';
import { DARK_THEME, LIGHT_THEME } from '@/theme';

if (__DEV__) {
  void import('../ReactotronConfig');
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1 * 60 * 1000, // 1 minute
    },
  },
});

const AppBootstrap: FC<{ children: ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const { isSignedIn } = useAuth();
  const { setStatus, reset } = useSubscription();

  const { data: profile } = useProfile();

  // refresh token rejected: sign in again
  useSessionExpiredRedirect();

  useEffect(() => {
    if (profile?.subscriptionStatus) setStatus(profile.subscriptionStatus);
  }, [profile?.subscriptionStatus, setStatus]);

  // signed out, drop the profile and the offers applied for, so the next account never sees them
  useEffect(() => {
    if (isSignedIn) return;
    reset();
    queryClient.removeQueries({ queryKey: profileQuery.queryKey });
    queryClient.removeQueries({ queryKey: customerOffersQuery.queryKey });
  }, [isSignedIn, reset, queryClient]);

  // a place's offers carry `applied` for the signed-in user only, so reload them for the new one
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['place'] });
  }, [isSignedIn, queryClient]);

  return <>{children}</>;
};

const Router: FC = () => (
  <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="(tabs)" />
    <Stack.Screen
      name="onboard/onboard-welcome"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-call"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-gate"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-signin"
      options={{
        title: 'Entrar',
        presentation: 'formSheet',
        sheetGrabberVisible: true,
        sheetAllowedDetents: [0.7],
      }}
    />
    <Stack.Screen
      name="onboard/onboard-reset"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-new-password"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-signup"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-password"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-confirmation"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-apply"
      options={{ headerShown: false }}
    />
    <Stack.Screen
      name="onboard/onboard-success"
      options={{ headerShown: false }}
    />
  </Stack>
);

// expo-router types theme colors as ColorValue while Paper expects strings;
// the default navigation themes only contain plain color strings
type PaperNavigationTheme = Parameters<
  typeof adaptNavigationTheme
>[0]['reactNavigationLight'];

export default function RootLayout() {
  const colorScheme = useColorScheme();

  // paper theme
  const paperTheme = colorScheme === 'dark' ? DARK_THEME : LIGHT_THEME;

  // nav theme adaptation
  const { LightTheme, DarkTheme } = adaptNavigationTheme({
    reactNavigationLight: NavigationDefaultTheme as PaperNavigationTheme,
    reactNavigationDark: NavigationDarkTheme as PaperNavigationTheme,
  });
  const navTheme =
    colorScheme === 'dark'
      ? {
          ...DarkTheme,
          fonts: NavigationDarkTheme.fonts,
          colors: { ...DarkTheme.colors, ...paperTheme.colors },
        }
      : {
          ...LightTheme,
          fonts: NavigationDefaultTheme.fonts,
          colors: { ...LightTheme.colors, ...paperTheme.colors },
        };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <PaperProvider theme={paperTheme}>
          <QueryClientProvider client={queryClient}>
            <AppBootstrap>
              <KeyboardProvider>
                <Router />
              </KeyboardProvider>
            </AppBootstrap>
          </QueryClientProvider>
        </PaperProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
