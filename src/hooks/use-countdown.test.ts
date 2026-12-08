import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useCountdownTo } from './use-countdown';

const NOW = new Date(2026, 11, 7, 12, 0, 0).getTime();

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useCountdownTo', () => {
  it('counts nothing without an end', () => {
    const { result } = renderHook(() => useCountdownTo(undefined));

    expect(result.current).toEqual({ remaining: null, isDone: false });
  });

  it('counts down to the end, then is done', () => {
    const { result } = renderHook(() => useCountdownTo(NOW + 3_000));

    expect(result.current).toEqual({ remaining: 3, isDone: false });

    act(() => jest.advanceTimersByTime(2_000));
    expect(result.current).toEqual({ remaining: 1, isDone: false });

    act(() => jest.advanceTimersByTime(1_000));
    expect(result.current).toEqual({ remaining: 0, isDone: true });
  });

  it('follows the clock, so time spent in the background counts', () => {
    const { result } = renderHook(() => useCountdownTo(NOW + 60_000));

    // the clock moves on while timers don't fire, as in the background
    jest.setSystemTime(NOW + 59_000);
    act(() => jest.advanceTimersByTime(1_000));

    expect(result.current).toEqual({ remaining: 0, isDone: true });
  });

  it('never reads a new end as the previous one being done', () => {
    const renders: ReturnType<typeof useCountdownTo>[] = [];
    const { rerender } = renderHook(
      ({ endsAt }: { endsAt: number }) => {
        const countdown = useCountdownTo(endsAt);
        renders.push(countdown);
        return countdown;
      },
      { initialProps: { endsAt: NOW + 1_000 } },
    );

    act(() => jest.advanceTimersByTime(1_000));
    expect(renders.at(-1)).toEqual({ remaining: 0, isDone: true });

    renders.length = 0;
    rerender({ endsAt: NOW + 61_000 });

    expect(renders.some((countdown) => countdown.isDone)).toBe(false);
    expect(renders.at(-1)).toEqual({ remaining: 60, isDone: false });
  });
});
