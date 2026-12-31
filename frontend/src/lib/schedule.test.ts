import { describe, expect, it } from 'vitest';
import { firstDay, uniqueTypes, restoreSelection, slotText, slugOfType, timeRange, typeOfSlug } from './schedule';

const slot = (start_time: string, end_time: string, available = true) => ({
  label: 'x', start_time, end_time, available,
});

describe('type slugs', () => {
  it('goes from the type to its address and back', () => {
    expect(slugOfType('cancha_padel')).toBe('padel');
    expect(typeOfSlug('quincho')).toBe('quincho');
    expect(typeOfSlug(slugOfType('cancha_beach_voley'))).toBe('cancha_beach_voley');
  });

  it('does not know old addresses by space id or anything else', () => {
    expect(typeOfSlug('12')).toBeNull();
    expect(typeOfSlug('toString')).toBeNull();
    expect(typeOfSlug(undefined)).toBeNull();
  });
});

describe('timeRange', () => {
  it('shows hours and minutes only, and midnight as 00:00', () => {
    expect(timeRange({ start_time: '18:00:00', end_time: '19:30:00' })).toBe('18:00 a 19:30');
    expect(timeRange({ start_time: '23:00:00', end_time: '24:00:00' })).toBe('23:00 a 00:00');
  });
});

describe('firstDay', () => {
  const slots = [slot('12:00:00', '13:00:00'), slot('22:00:00', '23:00:00')];

  it('is today while a time is still ahead', () => {
    expect(firstDay(slots, '2026-12-30', 21 * 60)).toBe('2026-12-30');
  });

  it('is tomorrow once every time of today has started', () => {
    expect(firstDay(slots, '2026-12-31', 22 * 60)).toBe('2027-01-01');
  });

  it('is today when there are no times at all', () => {
    expect(firstDay([], '2026-12-30', 23 * 60)).toBe('2026-12-30');
  });
});

describe('restoreSelection', () => {
  const pending = { date: '2026-12-31', start_time: '18:00:00', end_time: '19:00:00' };

  it('keeps a selection inside the days on offer', () => {
    expect(restoreSelection(pending, '2026-12-30', 14)).toEqual(pending);
  });

  it('drops a missing, past or too distant one', () => {
    expect(restoreSelection(undefined, '2026-12-30', 14)).toBeNull();
    expect(restoreSelection(pending, '2027-01-01', 14)).toBeNull();
    expect(restoreSelection({ ...pending, date: '2027-01-13' }, '2026-12-30', 14)).toBeNull();
  });
});

describe('uniqueTypes', () => {
  it('lists each type once, in a fixed order', () => {
    expect(uniqueTypes(['quincho', 'cancha_padel', 'quincho'])).toEqual(['cancha_padel', 'quincho']);
    expect(uniqueTypes(undefined)).toEqual([]);
  });
});

describe('slotText', () => {
  it('says the time, or the name of a slot without one', () => {
    expect(slotText({ id: 1, label: 'Noche', start_time: '20:00:00', end_time: '21:00:00' })).toBe('20:00 a 21:00');
    expect(slotText({ id: 1, label: 'Noche', start_time: null })).toBe('Noche');
  });
});
