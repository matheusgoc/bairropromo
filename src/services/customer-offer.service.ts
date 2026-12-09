import CustomerOfferModel, {
  CustomerOfferCodeModel,
  CustomerOfferValidationModel,
} from '@/models/customer-offer.model';
import ListModel from '@/models/list.model';
import HttpService, { HttpError, isHttpStatus } from '@/services/http.service';
import { SessionExpiredError } from '@/services/session.service';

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

  /**
   * Validate Customer Offer Code
   *
   * The place's owner (or an admin) accepts the code a customer shows, which marks the application as used.
   * Only a live code is accepted:
   * drawn at this place in the last minute, not validated yet, and still its application's current one
   *
   * 404 unknown, expired or replaced code (or a withdrawn application)
   * 409 already used
   * 400 OFFER_NOT_AVAILABLE | CUSTOMER_NOT_SUBSCRIBED | FIELD_INVALID
   * 403 not the place's owner
   */
  validate: async (
    placeId: string,
    code: string,
  ): Promise<CustomerOfferValidationModel> =>
    HttpService.patch<CustomerOfferValidationModel>(
      `/places/${encodeURIComponent(placeId)}/codes/validate`,
      { code },
    ),
};

/**
 * Descrive Code Validation Error
 *
 * What to tell the place's owner when a code is refused, and what to do next.
 * `null` for an expired session: `useSessionExpiredRedirect` handles it.
 */
export function describeCodeValidationError(
  error: unknown,
): { title: string; message: string } | null {
  if (error instanceof SessionExpiredError) return null;

  if (isHttpStatus(error, 404)) {
    return {
      title: 'Código não encontrado',
      message:
        'O código expirou ou foi trocado por um novo. Peça ao cliente o código que aparece na tela dele agora.',
    };
  }
  if (isHttpStatus(error, 409)) {
    return {
      title: 'Código já utilizado',
      message:
        'Este código já foi validado. Para usar a promoção de novo, o cliente precisa participar dela outra vez.',
    };
  }
  if (isHttpStatus(error, 400)) {
    switch ((error as HttpError).code) {
      case 'OFFER_NOT_AVAILABLE':
        return {
          title: 'Promoção indisponível',
          message:
            'A promoção ou o local não aceita mais códigos. Confira se o local está publicado e se a promoção está ativa e dentro do período.',
        };
      case 'CUSTOMER_NOT_SUBSCRIBED':
        return {
          title: 'Assinatura inativa',
          message:
            'A assinatura do cliente não está ativa. Ele precisa regularizá-la para usar a promoção.',
        };
      case 'FIELD_INVALID':
        return {
          title: 'Código inválido',
          message: 'O código tem 6 números. Confira e tente novamente.',
        };
    }
  }
  if (isHttpStatus(error, 403)) {
    return {
      title: 'Acesso negado',
      message: 'Só os responsáveis pelo local podem validar os códigos dele.',
    };
  }
  return {
    title: 'Não foi possível validar o código',
    message: 'Verifique sua conexão e tente novamente.',
  };
}

export default CustomerOfferService;
