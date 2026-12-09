import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { retryUnlessClientError } from '@/services/http.service';
import ProfileService from '@/services/profile.service';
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
