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
