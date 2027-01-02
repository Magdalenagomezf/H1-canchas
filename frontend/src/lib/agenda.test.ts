import { describe, expect, it } from 'vitest';
import type { BookingDetail } from '../types';
import { dayAgenda } from './agenda';

const booking = (id: number, start_time: string | null, extra: Partial<BookingDetail> = {}) =>
  ({
    id, status: 'confirmed', slot: { id: 1, label: 'x', start_time },
    deposit_amount: 100, deposit_status: 'unpaid', balance_amount: 900, balance_status: 'unpaid', ...extra,
  }) as BookingDetail;

describe('dayAgenda', () => {
  it('orders the day by time, and by booking when two are at the same time', () => {
    const { active } = dayAgenda([booking(1, '20:00:00'), booking(5, null), booking(3, '18:00:00'), booking(2, '18:00:00')]);
    expect(active.map((b) => b.id)).toEqual([2, 3, 1, 5]);
  });

  it('sets apart every booking that is no longer active', () => {
    const { active, closed } = dayAgenda([
      booking(1, '20:00:00', { status: 'cancelled' }),
      booking(2, '10:00:00', { status: 'expired' }),
      booking(3, '12:00:00', { status: 'pending' }),
    ]);
    expect(active.map((b) => b.id)).toEqual([3]);
    expect(closed.map((b) => b.id)).toEqual([2, 1]);
  });

  it('adds up what is left to collect', () => {
    const { due } = dayAgenda([
      booking(1, '18:00:00'),
      booking(2, '19:00:00', { deposit_status: 'paid' }),
      booking(3, '20:00:00', { status: 'pending' }),
      booking(4, '21:00:00', { batch: { id: 1, type: 'maintenance', reason: 'x' } }),
    ]);
    expect(due).toBe(1900);
  });
});
