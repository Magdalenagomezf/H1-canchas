import { describe, expect, it } from 'vitest';
import type { BookingDetail, BookingStatus } from '../types';
import { pastStatus, splitBookings } from './myBookings';

const TODAY = '2027-01-10';
const NOON = new Date('2027-01-10T12:00:00-03:00');

const booking = (
  id: number, booking_date: string, status: BookingStatus = 'confirmed', start?: string, end?: string,
) => ({ id, booking_date, status, slot: { id: 1, label: 'x', start_time: start, end_time: end } }) as BookingDetail;

const ids = (bookings: BookingDetail[]) => {
  const { upcoming, past } = splitBookings(bookings, NOON);
  return { upcoming: upcoming.map((b) => b.id), past: past.map((b) => b.id) };
};

describe('splitBookings', () => {
  it('puts the closest booking first and the latest past one first', () => {
    expect(ids([
      booking(1, '2027-01-20', 'confirmed', '10:00', '11:00'),
      booking(2, '2027-01-12', 'pending', '20:00', '21:00'),
      booking(3, '2027-01-12', 'confirmed', '09:00', '10:00'),
      booking(4, '2027-01-02'),
      booking(5, '2027-01-08'),
    ])).toEqual({ upcoming: [3, 2, 1], past: [5, 4] });
  });

  it('counts a booking of today as past once it ends', () => {
    expect(ids([
      booking(1, TODAY, 'confirmed', '10:00', '12:00'),
      booking(2, TODAY, 'confirmed', '11:30', '12:30'),
      booking(3, TODAY, 'confirmed', '23:00', '00:00'),
      booking(4, TODAY, 'confirmed', '23:00', '01:00'),
      booking(5, TODAY),
      booking(6, TODAY, 'confirmed', undefined, '09:00'),
    ])).toEqual({ upcoming: [5, 2, 3, 4], past: [1, 6] });
  });

  it('takes out of the next ones a booking whose time to pay the deposit ran out', () => {
    const unpaid = (id: number, expires_at: string) => ({ ...booking(id, '2027-01-12', 'pending'), expires_at });
    expect(ids([unpaid(1, '2027-01-10T15:00:00Z'), unpaid(2, '2027-01-10T15:01:00Z')]))
      .toEqual({ upcoming: [2], past: [1] });
    // Once confirmed, that time no longer counts
    expect(ids([{ ...unpaid(3, '2027-01-10T14:00:00Z'), status: 'confirmed' }])).toEqual({ upcoming: [3], past: [] });
  });

  it('never leaves out a booking, whatever its status', () => {
    expect(ids([booking(1, '2027-01-20', 'cancelled'), booking(2, '2027-01-19', 'expired')]))
      .toEqual({ upcoming: [], past: [1, 2] });
  });
});

describe('pastStatus', () => {
  it('says how a past booking ended', () => {
    expect(pastStatus('confirmed')).toBe('completed');
    expect(pastStatus('pending')).toBe('expired');
    expect(pastStatus('cancelled')).toBe('cancelled');
  });
});
