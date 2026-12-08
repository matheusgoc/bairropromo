import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';

import { useAuth } from '@/hooks/use-auth';
import CustomerOfferService from '@/services/customer-offer.service';
import { retryUnlessClientError } from '@/services/http.service';

/**
 * the signed-in customer's offer applications - GET /profile/offers
 * its own key: `['offers', placeId]` is the owner's offer list of a place
 */
export const customerOffersQuery = infiniteQueryOptions({
  queryKey: ['customer-offers'],
  queryFn: ({ pageParam: cursor }) => CustomerOfferService.list(cursor),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) =>
    lastPage.meta.hasNextPage
      ? (lastPage.meta.nextCursor ?? undefined)
      : undefined,
  retry: retryUnlessClientError,
});

/** Only requested while signed in: the list belongs to the session's user. */
export function useCustomerOffers() {
  const { isSignedIn } = useAuth();
  return useInfiniteQuery({ ...customerOffersQuery, enabled: isSignedIn });
}
