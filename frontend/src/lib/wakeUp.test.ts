import { describe, expect, it } from 'vitest';
import { retryWhileWakingUp, wakeUpDelay } from './wakeUp';

describe('retryWhileWakingUp', () => {
  it.each([undefined, 502, 503, 504])('keeps trying while the server wakes up (status %s)', (status) => {
    expect(retryWhileWakingUp(0, { status })).toBe(true);
    expect(retryWhileWakingUp(8, { status })).toBe(true);
    expect(retryWhileWakingUp(9, { status })).toBe(false);
  });

  it.each([400, 404, 429, 500])('retries any other error only once (status %s)', (status) => {
    expect(retryWhileWakingUp(0, { status })).toBe(true);
    expect(retryWhileWakingUp(1, { status })).toBe(false);
  });
});

describe('wakeUpDelay', () => {
  it('waits longer each time, up to 8 seconds, for about a minute in all', () => {
    const delays = Array.from({ length: 9 }, (_, i) => wakeUpDelay(i));
    expect(delays.slice(0, 5)).toEqual([1_000, 2_000, 4_000, 8_000, 8_000]);
    expect(delays.reduce((a, b) => a + b)).toBe(55_000);
  });
});
