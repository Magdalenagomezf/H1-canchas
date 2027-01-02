import type { BookingDetail, BookingStatus } from '../types';
import { argMinutesOf, timeToMinutes, toArgISO } from './dates';

const DAY_MINUTES = 24 * 60;

/** Whether the time of a booking has ended. Without an end time it lasts the whole day. */
function isOver({ booking_date, slot }: BookingDetail, today: string, nowMinutes: number): boolean {
  if (booking_date !== today) return booking_date < today;
  if (!slot.end_time) return false;
  const end = timeToMinutes(slot.end_time) || DAY_MINUTES; // midnight closes the day
  // A time that crosses midnight ends the next day
  const crosses = !!slot.start_time && end <= timeToMinutes(slot.start_time);
  return !crosses && end <= nowMinutes;
}

/** Whether the time to pay the deposit ran out. The API takes a couple of minutes to say so. */
const ranOut = ({ status, expires_at }: BookingDetail, now: Date) =>
  status === 'pending' && !!expires_at && new Date(expires_at) <= now;

const startOf = ({ slot }: BookingDetail) => (slot.start_time ? timeToMinutes(slot.start_time) : 0);

const byTime = (a: BookingDetail, b: BookingDetail) =>
  a.booking_date.localeCompare(b.booking_date) || startOf(a) - startOf(b);

/** What is still to come, the closest first, and everything else, the latest first. */
export function splitBookings(bookings: BookingDetail[], now: Date) {
  const today = toArgISO(now);
  const nowMinutes = argMinutesOf(now);
  const isUpcoming = (b: BookingDetail) =>
    (b.status === 'pending' || b.status === 'confirmed') && !ranOut(b, now) && !isOver(b, today, nowMinutes);
  return {
    upcoming: bookings.filter(isUpcoming).sort(byTime),
    past: bookings.filter((b) => !isUpcoming(b)).sort((a, b) => byTime(b, a)),
  };
}

/** How a past booking ended. The API never closes the ones that were used: they stay confirmed. */
export function pastStatus(status: BookingStatus): BookingStatus {
  if (status === 'confirmed') return 'completed';
  return status === 'pending' ? 'expired' : status;
}
