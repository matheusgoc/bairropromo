import CustomerOfferModel, {
  CustomerOfferCodeModel,
} from '@/models/customer-offer.model';
import ListModel from '@/models/list.model';
import HttpService from '@/services/http.service';

const PAGE_SIZE = 20;

const offerPath = (placeId: string, offerId: string) =>
  `/places/${encodeURIComponent(placeId)}/offers/${encodeURIComponent(offerId)}`;

/** The signed-in customer's offer applications. */
const CustomerOfferService = {
  /** Applications, open and used, newest applied first. */
  list: async (cursor?: string): Promise<ListModel<CustomerOfferModel>> => {
    const params = new URLSearchParams({ take: String(PAGE_SIZE) });
    if (cursor) params.set('cursor', cursor);
    return HttpService.get<ListModel<CustomerOfferModel>>(
      `/profile/offers?${params.toString()}`,
    );
  },

  /**
   * The application's current code. The API draws one on the first request and
   * returns it until `expiresAt` (1 minute); the next request draws a new one.
   * Needs an active subscription (402 otherwise).
   */
  getCode: async (id: string): Promise<CustomerOfferCodeModel> =>
    HttpService.get<CustomerOfferCodeModel>(
      `/profile/offers/${encodeURIComponent(id)}`,
    ),

  /** Needs an active subscription (402 otherwise). 409 if already applied. */
  apply: async (
    placeId: string,
    offerId: string,
  ): Promise<CustomerOfferModel> =>
    HttpService.patch<CustomerOfferModel>(
      `${offerPath(placeId, offerId)}/apply`,
    ),

  /** Withdraws the open application. 404 if there's none (e.g. just used). */
  unapply: async (
    placeId: string,
    offerId: string,
  ): Promise<{ id: string; offerId: string }> =>
    HttpService.patch<{ id: string; offerId: string }>(
      `${offerPath(placeId, offerId)}/unapply`,
    ),
};

export default CustomerOfferService;
