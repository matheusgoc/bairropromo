import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { retryUnlessClientError } from '@/services/http.service';
import ProfileService from '@/services/profile.service';
import { useAuthStore } from '@/stores/auth.store';
import { useSignupStore } from '@/stores/signup.store';

// the signed-in user's profile - GET /profile
export const profileQuery = queryOptions({
  queryKey: ['profile'],
  queryFn: ProfileService.get,
  retry: retryUnlessClientError,
});

export function useProfile() {
  const { isSignedIn } = useAuth();
  return useQuery({ ...profileQuery, enabled: isSignedIn });
}

// the signed-in owner's places and offers counts - GET /profile/summary
// under the profile's key, so removing the profile on sign-out drops it too
export const profileSummaryQuery = queryOptions({
  queryKey: ['profile', 'summary'],
  queryFn: ProfileService.summary,
  retry: retryUnlessClientError,
});

/**
 * the summary, requested only for an owner or an admin: the API answers 403 to any other role
 * the session is checked too, since the cached profile outlives the sign-out for a render
 */
export function useProfileSummary() {
  const { isSignedIn } = useAuth();
  const { data: profile } = useProfile();
  const canSummarize = profile?.role === 'owner' || profile?.role === 'admin';
  return useQuery({
    ...profileSummaryQuery,
    enabled: isSignedIn && canSummarize,
  });
}

/**
 * finishes a sign-up of the signed-in user that stopped before API call - POST /profile
 * decided by the signup store, which keeps the sign-up until then: with no stored sign-up, it makes no request
 */
export function useCompletePendingSignup() {
  const queryClient = useQueryClient();
  const { isSignedIn } = useAuth();
  const hasSignup = useSignupStore((s) => !!s.form || !!s.pendingEmail);

  const { mutate, isIdle } = useMutation({
    mutationFn: ProfileService.completePendingSignup,
    onSuccess: (profile) => {
      if (profile) queryClient.setQueryData(profileQuery.queryKey, profile);
    },
  });

  // the stores hydrate after the first render, so this waits for them
  useEffect(() => {
    if (isSignedIn && hasSignup && isIdle) mutate();
  }, [isSignedIn, hasSignup, isIdle, mutate]);
}

/**
 * saves the ID token's email on the profile when they differ - PATCH /profile/email
 * e.g. the app closed between an email change's confirmation and its `PATCH /profile/email`
 *
 * checks once per ID token, once the profile is loaded: a token renewal checks again,
 * a profile saved by the email change screen doesn't (its old token would make a useless request)
 * with matching emails, it makes no request
 */
export function useSyncProfileEmail() {
  const queryClient = useQueryClient();
  const idToken = useAuthStore((s) => s.session?.idToken);
  const { data: profile } = useProfile();
  const checkedToken = useRef<string | null>(null);

  const { mutate } = useMutation({
    mutationFn: ProfileService.syncEmail,
    onSuccess: (synced) => {
      if (synced) queryClient.setQueryData(profileQuery.queryKey, synced);
    },
  });

  useEffect(() => {
    if (!idToken || !profile || checkedToken.current === idToken) return;
    checkedToken.current = idToken;
    mutate(profile);
  }, [idToken, profile, mutate]);
}
