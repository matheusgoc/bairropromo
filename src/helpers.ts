import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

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
 * Turns DDMMYYYY date to YYYY-MM-DD format
 */
export function toIsoDate(ddmmyyyy: string): string | undefined {
  const date = dayjs(ddmmyyyy, 'DDMMYYYY', true);

  return date.isValid() ? date.format('YYYY-MM-DD') : undefined;
}
