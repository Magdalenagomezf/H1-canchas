import type { BookingSlotInfo, SpaceType, TypeSlot } from '../types';
import { isSlotPast, shiftDate, timeToMinutes } from './dates';

/** A day and time chosen before logging in, kept to restore it on the way back. */
export interface PendingBooking {
  date: string;
  start_time: string;
  end_time: string;
}

const TYPE_SLUG: Record<SpaceType, string> = {
  cancha_padel: 'padel',
  cancha_futbol: 'futbol',
  cancha_padbol: 'padbol',
  cancha_beach_voley: 'beach-voley',
  quincho: 'quincho',
};

/** How a type of space is written in the address: /canchas/padel. */
export const slugOfType = (type: SpaceType): string => TYPE_SLUG[type];

export function typeOfSlug(slug: string | undefined): SpaceType | null {
  const found = Object.entries(TYPE_SLUG).find(([, s]) => s === slug);
  return found ? (found[0] as SpaceType) : null;
}

function clock(time: string): string {
  const minutes = timeToMinutes(time) % (24 * 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** "18:00 a 19:00" */
export const timeRange = (slot: { start_time: string; end_time: string }): string =>
  `${clock(slot.start_time)} a ${clock(slot.end_time)}`;

/** The time of a booked slot, or its name when it has no time. */
export const slotText = ({ label, start_time, end_time }: BookingSlotInfo): string =>
  start_time && end_time ? timeRange({ start_time, end_time }) : label;

/** The day to open on: today, or tomorrow once every time of today has started. */
export function firstDay(todaySlots: TypeSlot[], today: string, nowMinutes: number): string {
  const over = todaySlots.length > 0 && todaySlots.every((s) => isSlotPast(s.start_time, today, today, nowMinutes));
  return over ? shiftDate(today, 1) : today;
}

/** The selection saved before logging in, or null when its day is no longer on offer. */
export function restoreSelection(
  pending: PendingBooking | undefined,
  today: string,
  days: number,
): PendingBooking | null {
  if (!pending || pending.date < today || pending.date >= shiftDate(today, days)) return null;
  return pending;
}

/** The known types among the ones given: each one once, always in the same order. */
export const uniqueTypes = (types: SpaceType[] | undefined): SpaceType[] =>
  (Object.keys(TYPE_SLUG) as SpaceType[]).filter((type) => types?.includes(type));
