import ListModel from '@/models/list.model';
import OfferModel from '@/models/offer.model';
import HttpService from '@/services/http.service';

export interface OfferPayload {
  title: string;
  discount?: number;
  /** ISO 8601 date-time with a timezone offset, e.g. 2026-10-31T23:59:59-03:00 */
  start?: string;
  /** ISO 8601 date-time with a timezone offset; must be after `start`. */
  end?: string;
  /** Sent as the `?location=` query param on add only: the API fixes it at creation. */
  locationId?: string;
}

const PAGE_SIZE = 20;

const offersPath = (placeId: string, offerId?: string) =>
  `/places/${encodeURIComponent(placeId)}/offers${
    offerId ? `/${encodeURIComponent(offerId)}` : ''
  }`;

const OfferService = {
  /** The place's offers, every status, newest first (owner/admin only). */
  list: async (
    placeId: string,
    cursor?: string,
  ): Promise<ListModel<OfferModel>> => {
    const params = new URLSearchParams({ take: String(PAGE_SIZE) });
    if (cursor) params.set('cursor', cursor);
    return HttpService.get<ListModel<OfferModel>>(
      `${offersPath(placeId)}?${params.toString()}`,
    );
  },

  get: async (placeId: string, offerId: string): Promise<OfferModel> =>
    HttpService.get<OfferModel>(offersPath(placeId, offerId)),

  add: async (placeId: string, data: OfferPayload): Promise<OfferModel> => {
    const { locationId, ...body } = data;
    const query = locationId
      ? `?location=${encodeURIComponent(locationId)}`
      : '';
    return HttpService.post<OfferModel>(`${offersPath(placeId)}${query}`, body);
  },

  /** Full replacement of title/discount/start/end; the location can't change. */
  update: async (
    placeId: string,
    offerId: string,
    data: OfferPayload,
  ): Promise<OfferModel> => {
    const { locationId: _locationId, ...body } = data;
    return HttpService.put<OfferModel>(offersPath(placeId, offerId), body);
  },

  /** Cancels the offer (the API never deletes offers). */
  disable: async (placeId: string, offerId: string): Promise<OfferModel> =>
    HttpService.delete<OfferModel>(offersPath(placeId, offerId)),

  /**
   * Reactivates a canceled offer; its other fields are left untouched. The API
   * derives `expired` from `end`, so an offer whose end has passed comes back
   * expired.
   */
  enable: async (placeId: string, offerId: string): Promise<OfferModel> =>
    HttpService.patch<OfferModel>(offersPath(placeId, offerId)),
};

export default OfferService;
