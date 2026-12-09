import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import HttpService, { HttpError } from '@/services/http.service';
import { SessionExpiredError } from '@/services/session.service';
import CustomerOfferService, {
  describeCodeValidationError,
} from './customer-offer.service';

// Keep the network and the session out of these tests.
jest.mock('@/services/session.service', () => ({
  __esModule: true,
  SessionExpiredError: class extends Error {},
  default: { getIdToken: async () => undefined },
}));
jest.mock('@/services/http.service', () => ({
  __esModule: true,
  ...jest.requireActual<object>('@/services/http.service'),
  default: { get: jest.fn(), patch: jest.fn() },
}));

const mockGet = jest.mocked(HttpService.get);
const mockPatch = jest.mocked(HttpService.patch);

beforeEach(() => {
  mockGet.mockReset();
  mockPatch.mockReset();
  mockGet.mockResolvedValue(undefined);
  mockPatch.mockResolvedValue(undefined);
});

describe('CustomerOfferService.list', () => {
  it('requests the first page', async () => {
    await CustomerOfferService.list();

    expect(mockGet).toHaveBeenCalledWith('/profile/offers?take=20');
  });

  it('requests the page after the cursor', async () => {
    await CustomerOfferService.list('abc=');

    expect(mockGet).toHaveBeenCalledWith(
      '/profile/offers?take=20&cursor=abc%3D',
    );
  });
});

describe('CustomerOfferService.getCode', () => {
  it("requests the application's code by the application id", async () => {
    await CustomerOfferService.getCode('a 1');

    expect(mockGet).toHaveBeenCalledWith('/profile/offers/a%201');
  });
});

describe('CustomerOfferService.apply / unapply', () => {
  it('applies for the place offer', async () => {
    await CustomerOfferService.apply('p 1', 'o/1');

    expect(mockPatch).toHaveBeenCalledWith('/places/p%201/offers/o%2F1/apply');
  });

  it('withdraws the application', async () => {
    await CustomerOfferService.unapply('p 1', 'o/1');

    expect(mockPatch).toHaveBeenCalledWith(
      '/places/p%201/offers/o%2F1/unapply',
    );
  });
});

describe('CustomerOfferService.validate', () => {
  it("sends the code to the place's validation", async () => {
    await CustomerOfferService.validate('p 1', '012345');

    expect(mockPatch).toHaveBeenCalledWith('/places/p%201/codes/validate', {
      code: '012345',
    });
  });
});

describe('describeCodeValidationError', () => {
  const titleOf = (error: unknown) => describeCodeValidationError(error)?.title;
  const badRequest = (code: string) => new HttpError(400, 'HTTP 400', { code });

  it('asks for the current code when it is unknown, expired or replaced', () => {
    expect(titleOf(new HttpError(404, 'HTTP 404'))).toBe(
      'Código não encontrado',
    );
  });

  it('tells a used code apart', () => {
    expect(titleOf(new HttpError(409, 'HTTP 409'))).toBe('Código já utilizado');
  });

  it('explains an offer that takes no codes anymore', () => {
    expect(titleOf(badRequest('OFFER_NOT_AVAILABLE'))).toBe(
      'Promoção indisponível',
    );
  });

  it("explains the customer's inactive subscription", () => {
    expect(titleOf(badRequest('CUSTOMER_NOT_SUBSCRIBED'))).toBe(
      'Assinatura inativa',
    );
  });

  it('explains a code that is not 6 digits', () => {
    expect(titleOf(badRequest('FIELD_INVALID'))).toBe('Código inválido');
  });

  it('explains a place the user does not manage', () => {
    expect(titleOf(new HttpError(403, 'HTTP 403'))).toBe('Acesso negado');
  });

  it('falls back to a general error', () => {
    const general = 'Não foi possível validar o código';
    expect(titleOf(new HttpError(500, 'HTTP 500'))).toBe(general);
    expect(titleOf(badRequest('SOMETHING_ELSE'))).toBe(general);
    expect(titleOf(new TypeError('Network request failed'))).toBe(general);
  });

  it('says nothing about an expired session, which is handled elsewhere', () => {
    expect(describeCodeValidationError(new SessionExpiredError())).toBeNull();
  });
});
