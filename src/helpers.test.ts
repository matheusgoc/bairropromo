import { describe, expect, it } from '@jest/globals';

import OfferModel from '@/models/offer.model';
import PlaceLocationModel from '@/models/place-location.model';
import PlaceModel, { PlaceStatus } from '@/models/place.model';
import { END_OF_DAY, START_OF_DAY } from './constants';
import {
  formatCountdown,
  getPasswordStrength,
  timeOf,
  toIsoDate,
  toIsoDateTime,
  withOfferApplied,
  withTime,
} from './helpers';

// 18/11/2026 14:37:12.345, local time.
const DATE = new Date(2026, 10, 18, 14, 37, 12, 345);

describe('withTime', () => {
  it('applies the start of the day', () => {
    expect(withTime(DATE, START_OF_DAY)).toEqual(new Date(2026, 10, 18));
  });

  it('applies the end of the day', () => {
    expect(withTime(DATE, END_OF_DAY)).toEqual(
      new Date(2026, 10, 18, 23, 59, 59, 0),
    );
  });

  it('applies a picked time with milliseconds zeroed', () => {
    expect(withTime(DATE, { hours: 9, minutes: 5, seconds: 0 })).toEqual(
      new Date(2026, 10, 18, 9, 5, 0, 0),
    );
  });

  it('does not mutate the given date', () => {
    withTime(DATE, START_OF_DAY);
    expect(DATE).toEqual(new Date(2026, 10, 18, 14, 37, 12, 345));
  });
});

describe('timeOf', () => {
  it('returns the local time-of-day', () => {
    expect(timeOf(DATE)).toEqual({ hours: 14, minutes: 37, seconds: 12 });
  });
});

describe('toIsoDateTime', () => {
  it('is undefined without a date', () => {
    expect(toIsoDateTime(null)).toBeUndefined();
    expect(toIsoDateTime(undefined)).toBeUndefined();
  });

  it('formats local time with the device offset', () => {
    const iso = toIsoDateTime(withTime(DATE, END_OF_DAY));
    expect(iso).toMatch(/^2026-11-18T23:59:59[+-]\d{2}:\d{2}$/);
    expect(new Date(iso!).getTime()).toBe(
      new Date(2026, 10, 18, 23, 59, 59).getTime(),
    );
  });
});

describe('formatCountdown', () => {
  it('formats whole minutes', () => {
    expect(formatCountdown(60)).toBe('1:00');
  });

  it('pads seconds to two digits', () => {
    expect(formatCountdown(9)).toBe('0:09');
    expect(formatCountdown(75)).toBe('1:15');
  });

  it('never goes below zero', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(-5)).toBe('0:00');
  });

  it('rounds partial seconds up', () => {
    expect(formatCountdown(59.2)).toBe('1:00');
  });
});

describe('toIsoDate', () => {
  it('converts DDMMYYYY to YYYY-MM-DD', () => {
    expect(toIsoDate('15051990')).toBe('1990-05-15');
    expect(toIsoDate('01012000')).toBe('2000-01-01');
  });

  it('rejects incomplete input', () => {
    expect(toIsoDate('')).toBeUndefined();
    expect(toIsoDate('1505199')).toBeUndefined();
    expect(toIsoDate('15/05/1990')).toBeUndefined();
  });

  it('rejects dates that do not exist', () => {
    expect(toIsoDate('31022000')).toBeUndefined();
    expect(toIsoDate('29022001')).toBeUndefined();
  });

  it('accepts leap days', () => {
    expect(toIsoDate('29022000')).toBe('2000-02-29');
  });
});

describe('getPasswordStrength', () => {
  it('meets nothing for an empty password', () => {
    expect(getPasswordStrength('')).toMatchObject({
      metCount: 0,
      canSubmit: false,
    });
  });

  it('refuses a password with only the required criteria', () => {
    // 8+ characters and a lowercase letter
    expect(getPasswordStrength('abcdefgh')).toMatchObject({
      metCount: 2,
      canSubmit: false,
    });
  });

  it('refuses 4 criteria without a required one', () => {
    // uppercase, lowercase, number, special, but only 6 characters
    expect(getPasswordStrength('Ab1!cd')).toMatchObject({
      metCount: 4,
      canSubmit: false,
    });
  });

  it('accepts the required criteria and 4 in all', () => {
    expect(getPasswordStrength('abcdefg1A')).toMatchObject({
      metCount: 4,
      canSubmit: true,
    });
  });

  it('accepts every criterion', () => {
    const { criteria, metCount, canSubmit } = getPasswordStrength('Abcdef1!');
    expect(metCount).toBe(5);
    expect(canSubmit).toBe(true);
    expect(criteria.every((c) => c.met)).toBe(true);
  });
});

describe('withOfferApplied', () => {
  const offer = (id: string, applied?: boolean): OfferModel => ({
    id,
    title: `Offer ${id}`,
    status: 'active',
    applied,
  });
  const location = (id: string, offers: OfferModel[]) =>
    ({ id, name: `Location ${id}`, offers }) as PlaceLocationModel;
  const place = (data: Partial<PlaceModel>): PlaceModel => ({
    id: 'p1',
    name: 'Padaria',
    category: { id: 'c1' } as PlaceModel['category'],
    photo: 'photo.jpg',
    status: PlaceStatus.ACTIVE,
    reason: '',
    published: true,
    ...data,
  });

  it('marks a place offer and keeps the other offers', () => {
    const other = offer('o2', false);
    const lOffer = offer('o3');
    const result = withOfferApplied(
      place({
        offers: [offer('o1', false), other],
        locations: [location('l1', [lOffer])],
      }),
      'o1',
      true,
    );

    expect(result.offers).toEqual([offer('o1', true), other]);
    expect(result.offers?.[1]).toBe(other);
    expect(result.locations?.[0].offers?.[0]).toBe(lOffer);
  });

  it('marks a location offer', () => {
    const result = withOfferApplied(
      place({
        offers: [offer('o1')],
        locations: [
          location('l1', [offer('o2', true)]),
          location('l2', [offer('o3')]),
        ],
      }),
      'o2',
      false,
    );

    expect(result.locations?.[0].offers).toEqual([offer('o2', false)]);
    expect(result.locations?.[1].offers).toEqual([offer('o3')]);
    expect(result.offers).toEqual([offer('o1')]);
  });

  it('keeps a place without offers or locations as it is', () => {
    const result = withOfferApplied(place({}), 'o1', true);

    expect(result.offers).toBeUndefined();
    expect(result.locations).toBeUndefined();
  });
});
