import type { BookingDetail } from '../types';
import { amountDue } from './collect';
import { timeToMinutes } from './dates';

/** The ones without a time go last. */
const startOf = ({ slot }: BookingDetail) => (slot.start_time ? timeToMinutes(slot.start_time) : Infinity);

const byTime = (a: BookingDetail, b: BookingDetail) => {
  const [first, second] = [startOf(a), startOf(b)];
  return first === second ? a.id - b.id : first - second;
};

/** The bookings of a day for the staff, in the order they are played, and what is left to collect. */
export function dayAgenda(bookings: BookingDetail[]) {
  const isActive = ({ status }: BookingDetail) => status === 'pending' || status === 'confirmed';
  const active = bookings.filter(isActive).sort(byTime);
  return {
    active,
    closed: bookings.filter((b) => !isActive(b)).sort(byTime),
    due: active.reduce((sum, b) => sum + (amountDue(b)?.amount ?? 0), 0),
  };
}
