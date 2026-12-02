import AsyncStorage from '@react-native-async-storage/async-storage';
import Reactotron from 'reactotron-react-native';
import { StoreApi } from 'zustand';

import { useAppStore } from '@/stores/app.store';
import { useAuthStore } from '@/stores/auth.store';
import { useSubscriptionStore } from '@/stores/subscription.store';

function trackStore<T>(name: string, store: StoreApi<T>) {
  Reactotron.display({
    name: `ZUSTAND / ${name}`,
    value: store.getState() as Record<string, unknown>,
    preview: 'initial state',
  });
  store.subscribe((state) => {
    Reactotron.display({
      name: `ZUSTAND / ${name}`,
      value: state as Record<string, unknown>,
      preview: 'state update',
    });
  });
}

Reactotron.setAsyncStorageHandler(AsyncStorage)
  .configure({ name: 'BP' })
  .useReactNative({ asyncStorage: true, networking: true, editor: true })
  .connect();

// Add one line per store here
trackStore('auth', useAuthStore);
trackStore('app', useAppStore);
trackStore('subscription', useSubscriptionStore);

Reactotron.onCustomCommand({
  command: 'Reset First Launch',
  description:
    'Set isFirstLaunch=true so the onboard welcome shows on next reload',
  handler: () => useAppStore.getState().setIsFirstLaunch(true),
});

Reactotron.onCustomCommand({
  command: 'Sign Out',
  description: 'Clear the auth token',
  handler: () => useAuthStore.getState().signOut(),
});

// the next request renews the tokens with the refresh token
Reactotron.onCustomCommand({
  command: 'Expire Token',
  description: 'Set expiresAt=0 so the next request refreshes the tokens',
  handler: () => {
    const { session, setSession } = useAuthStore.getState();
    if (session) setSession({ ...session, expiresAt: 0 });
  },
});

// the API rejects the next request (401): renewed and retried once
Reactotron.onCustomCommand({
  command: 'Invalidate ID Token',
  description: 'Replace the ID token so the API answers 401 and it retries',
  handler: () => {
    const { session, setSession } = useAuthStore.getState();
    if (session) setSession({ ...session, idToken: 'invalid' });
  },
});

Reactotron.onCustomCommand({
  command: 'Reset Subscription',
  description: 'Clear subscription status (set to null)',
  handler: () => useSubscriptionStore.getState().reset(),
});
