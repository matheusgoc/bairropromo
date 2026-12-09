import OfferModel from '@/models/offer.model';

/**
 * A customer's application for an offer: the offer's current fields, plus the
 * application's own `id`. `status` is `used` once the place validated its code,
 * otherwise the offer's own status.
 */
interface CustomerOfferModel extends Omit<OfferModel, 'id' | 'applied'> {
  /** The application's id (`GET /profile/offers/{id}`), not the offer's. */
  id: string;
  offerId: string;
  appliedAt: string;
  usedAt?: string;
}

/** `GET /profile/offers/{id}`: the application's current code. */
export interface CustomerOfferCodeModel {
  /** 6 digits, valid until `expiresAt`. */
  code: string;
  expiresAt: string;
  offer: CustomerOfferModel;
}

/** `PATCH /places/{id}/codes/validate`: the code the place just accepted. */
export interface CustomerOfferValidationModel {
  code: string;
  customer: { id: string; name: string };
  // The customer's application, now `used`
  offer: CustomerOfferModel;
}

export default CustomerOfferModel;
