import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import HttpService from '@/services/http.service';
import CustomerOfferService from './customer-offer.service';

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
