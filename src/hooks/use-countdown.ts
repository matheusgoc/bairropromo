import { useEffect, useState } from 'react';

const secondsUntil = (endsAt: number) =>
  Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

/**
 * Countdown from `seconds`, started on mount. Counts against an end
 * timestamp, so it stays right after the app returns from the background.
 */
export function useCountdown(seconds: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + seconds * 1000);
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    const tick = () => {
      const left = secondsUntil(endsAt);
      setRemaining(left);
      if (left === 0) clearInterval(interval);
    };
    const interval = setInterval(tick, 1000);
    tick();
    return () => clearInterval(interval);
  }, [endsAt]);

  const restart = () => setEndsAt(Date.now() + seconds * 1000);

  return { remaining, isDone: remaining === 0, restart };
}

/**
 * Seconds left until `endsAt` (epoch ms), counted every second against the
 * clock, so it stays right after the app returns from the background.
 *
 * `remaining` is `null` until it's counted for the current `endsAt`: a new end
 * never reads as the previous one's 0, not even for one render.
 */
export function useCountdownTo(endsAt?: number) {
  const [counted, setCounted] = useState<{
    endsAt: number;
    remaining: number;
  }>();

  useEffect(() => {
    if (endsAt === undefined) return;
    const tick = () => {
      const left = secondsUntil(endsAt);
      setCounted({ endsAt, remaining: left });
      if (left === 0) clearInterval(interval);
    };
    const interval = setInterval(tick, 1000);
    tick();
    return () => clearInterval(interval);
  }, [endsAt]);

  const remaining =
    counted && counted.endsAt === endsAt ? counted.remaining : null;

  return { remaining, isDone: remaining === 0 };
}
