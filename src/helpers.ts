import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

import type OfferModel from '@/models/offer.model';
import type PlaceModel from '@/models/place.model';
import type { TimeOfDay } from '@/types';

dayjs.extend(customParseFormat);

/**
 * Extract a given name initials
 * e.g. Somebody Else - SE
 */
export function extractInitials(name?: string) {
  if (!name?.trim()) {
    return '';
  }

  const names = name.split(' ');
  if (name.length === 1) {
    const letters = names[0].split('');
    return letters[0].toUpperCase() + letters[1].toUpperCase();
  }

  return names[0][0].toUpperCase() + names[names.length - 1][0].toUpperCase();
}

/**
 * Turns a time of day into date
 */
export function withTime(date: Date, { hours, minutes, seconds }: TimeOfDay) {
  return dayjs(date)
    .hour(hours)
    .minute(minutes)
    .second(seconds)
    .millisecond(0)
    .toDate();
}

/**
 * Retrieves a day time of a given date
 */
export function timeOf(date: Date): TimeOfDay {
  return {
    hours: date.getHours(),
    minutes: date.getMinutes(),
    seconds: date.getSeconds(),
  };
}

/**
 * Retrieves the date ISO 8601 with the device's offset as required by the API
 * e.g. `2026-11-16T18:30:00-03:00`
 */
export function toIsoDateTime(date?: Date | null): string | undefined {
  return date ? dayjs(date).format() : undefined;
}

/**
 * Seconds as `m:ss` for countdowns (e.g. `60` → `1:00`, `9` → `0:09`).
 */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The place with the offer's `applied` flag set, whether it's a place offer or
 * a location offer. Other offers keep their objects.
 */
export function withOfferApplied(
  place: PlaceModel,
  offerId: string,
  applied: boolean,
): PlaceModel {
  const mark = (offers?: OfferModel[]) =>
    offers?.map((offer) =>
      offer.id === offerId ? { ...offer, applied } : offer,
    );

  return {
    ...place,
    offers: mark(place.offers),
    locations: place.locations?.map((location) => ({
      ...location,
      offers: mark(location.offers),
    })),
  };
}

// required criteria mirror the Cognito pool's password policy.
export const PASSWORD_CRITERIA = [
  {
    label: 'Mínimo de 8 caracteres (obrigatório)',
    test: (v: string) => v.length >= 8,
    required: true,
  },
  {
    label: 'Uma letra maiúscula (A-Z)',
    test: (v: string) => /[A-Z]/.test(v),
    required: false,
  },
  {
    label: 'Uma letra minúscula (a-z) (obrigatório)',
    test: (v: string) => /[a-z]/.test(v),
    required: true,
  },
  {
    label: 'Um número (0-9)',
    test: (v: string) => /[0-9]/.test(v),
    required: false,
  },
  {
    label: 'Um caractere especial (!@#$%...)',
    test: (v: string) => /[^A-Za-z0-9]/.test(v),
    required: false,
  },
] as const;

// Minimum criteria met to accept a password, beyond the required ones
const PASSWORD_MIN_CRITERIA = 4;

/**
 * Which password criteria are met, and whether the password is accepted:
 * every required criterion, and at least 4 criteria in all
 */
export function getPasswordStrength(password: string) {
  const criteria = PASSWORD_CRITERIA.map((c) => ({
    label: c.label,
    met: c.test(password),
    required: c.required,
  }));
  const metCount = criteria.filter((c) => c.met).length;
  const requiredMet = criteria.every((c) => c.met || !c.required);

  return {
    criteria,
    metCount,
    canSubmit: requiredMet && metCount >= PASSWORD_MIN_CRITERIA,
  };
}

/**
 * Turns DDMMYYYY date to YYYY-MM-DD format
 */
export function toIsoDate(ddmmyyyy: string): string | undefined {
  const date = dayjs(ddmmyyyy, 'DDMMYYYY', true);

  return date.isValid() ? date.format('YYYY-MM-DD') : undefined;
}
