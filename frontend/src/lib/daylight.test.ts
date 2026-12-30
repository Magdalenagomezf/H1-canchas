import { describe, expect, it } from 'vitest';
import { daylightAt, hourOf, NIGHT_HOUR } from './daylight';

describe('hourOf', () => {
  it('reads the start time of a turn', () => {
    expect(hourOf('10:00:00')).toBe(10);
    expect(hourOf('18:30')).toBe(18.5);
  });

  it('is at night when there is no time', () => {
    expect(hourOf(null)).toBe(NIGHT_HOUR);
    expect(hourOf(undefined)).toBe(NIGHT_HOUR);
    expect(hourOf('')).toBe(NIGHT_HOUR);
  });

  it('keeps the small hours as night', () => {
    expect(hourOf('00:00:00')).toBe(23);
    expect(hourOf('03:15:00')).toBe(23);
  });
});

describe('daylightAt', () => {
  it('is full day at noon and full night at 21', () => {
    expect(daylightAt(12)).toEqual({ day: 1, dusk: 0 });
    expect(daylightAt(21)).toEqual({ day: 0, dusk: 0 });
  });

  it('has the sunset in between', () => {
    const { day, dusk } = daylightAt(19.3);
    expect(dusk).toBe(1);
    expect(day).toBeGreaterThan(0);
    expect(day).toBeLessThan(0.5);
  });
});
