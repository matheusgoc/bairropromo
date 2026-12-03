import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import PlaceModel, { PlaceStatus } from '@/models/place.model';
import HttpService, { HttpError } from '@/services/http.service';
import PlaceService from './place.service';

// Keep the network, the session and native modules out of these tests.
jest.mock('expo-file-system', () => ({ File: class {}, UploadType: {} }));
jest.mock('@/services/session.service', () => ({
  __esModule: true,
  SessionExpiredError: class extends Error {},
  default: { getIdToken: async () => undefined },
}));
jest.mock('@/services/http.service', () => ({
  __esModule: true,
  ...jest.requireActual<object>('@/services/http.service'), // the real HttpError
  default: { patch: jest.fn() },
}));

const mockPatch = jest.mocked(HttpService.patch);

const place = (data: Partial<PlaceModel> = {}): PlaceModel => ({
  id: 'p 1',
  name: 'Padaria',
  category: { id: 'c1' } as PlaceModel['category'],
  photo: 'photo.jpg',
  status: PlaceStatus.REVIEWING,
  reason: '',
  published: true,
  ...data,
});

const APPROVE_PHOTO = ['/places/p%201/images/photo/approve'];
const APPROVE_LOGO = ['/places/p%201/images/logo/approve'];
const UNPUBLISH = ['/places/p%201/unpublish'];
const review = (status: PlaceStatus, reason?: string) => [
  '/places/p%201/review',
  { status, reason },
];

beforeEach(() => {
  mockPatch.mockReset();
  mockPatch.mockResolvedValue(undefined);
});

describe('PlaceService.approve', () => {
  it.each([
    ['no draft', {}, []],
    ['a draft photo', { draftPhoto: 'draft.jpg' }, [APPROVE_PHOTO]],
    ['a draft logo', { draftLogo: 'draft.png' }, [APPROVE_LOGO]],
    [
      'both drafts',
      { draftPhoto: 'draft.jpg', draftLogo: 'draft.png' },
      [APPROVE_PHOTO, APPROVE_LOGO],
    ],
  ])(
    'approves the images, then the place: %s',
    async (_case, drafts, images) => {
      await PlaceService.approve(place(drafts));

      expect(mockPatch.mock.calls).toEqual([
        ...images,
        review(PlaceStatus.ACTIVE),
      ]);
    },
  );

  it('leaves the place as it is when an image fails', async () => {
    const error = new HttpError(400, 'HTTP 400');
    mockPatch.mockRejectedValueOnce(error);

    await expect(
      PlaceService.approve(place({ draftPhoto: 'draft.jpg' })),
    ).rejects.toBe(error);
    expect(mockPatch.mock.calls).toEqual([APPROVE_PHOTO]);
  });
});

describe('PlaceService.deny', () => {
  it('leaves the place pending with the trimmed reason', async () => {
    await PlaceService.deny(place(), {
      reason: '  Foto borrada ',
      blocked: false,
    });

    expect(mockPatch.mock.calls).toEqual([
      review(PlaceStatus.PENDING, 'Foto borrada'),
    ]);
  });

  it('unpublishes a published place before blocking it', async () => {
    await PlaceService.deny(place(), { reason: 'Impróprio', blocked: true });

    expect(mockPatch.mock.calls).toEqual([
      UNPUBLISH,
      review(PlaceStatus.BLOCKED, 'Impróprio'),
    ]);
  });

  it('only blocks a place that is not published', async () => {
    await PlaceService.deny(place({ published: false }), {
      reason: 'Impróprio',
      blocked: true,
    });

    expect(mockPatch.mock.calls).toEqual([
      review(PlaceStatus.BLOCKED, 'Impróprio'),
    ]);
  });
});
