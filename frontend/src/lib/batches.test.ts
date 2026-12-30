import { describe, expect, it } from 'vitest';
import { batchTime, shortDates } from './batches';

describe('batchTime', () => {
  it('shows the time of a batch by type, or the whole day', () => {
    expect(batchTime({ start_time: '18:00:00', end_time: '19:00:00' })).toBe('18:00 a 19:00');
    expect(batchTime({})).toBe('Todo el día');
  });

  it('keeps the label of the old batches made for one space', () => {
    expect(batchTime({ slot: { id: 1, label: '18 a 19' } })).toBe('18 a 19');
  });
});

describe('shortDates', () => {
  it('shows each day once and in order', () => {
    expect(shortDates(['2027-01-11', '2027-01-04', '2027-01-11'])).toBe('4/1, 11/1');
    expect(shortDates([])).toBe('');
  });

  it('counts the ones that do not fit', () => {
    const days = Array.from({ length: 10 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
    expect(shortDates(days)).toBe('1/1, 2/1, 3/1, 4/1, 5/1, 6/1, 7/1, 8/1 y 2 más');
  });
});
