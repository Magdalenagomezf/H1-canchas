import type { BookingBatch } from '../types';
import { timeRange } from './schedule';

/** The time of a weekly booking or a block. Old ones, made for one space, only carry a label. */
export function batchTime(b: Pick<BookingBatch, 'slot' | 'start_time' | 'end_time'>): string {
  if (b.start_time && b.end_time) return timeRange({ start_time: b.start_time, end_time: b.end_time });
  return b.slot?.label ?? 'Todo el día';
}

const MAX_DATES = 8;

/** "4/1, 11/1 y 2 más": each day once, in order, however many times of it are repeated. */
export function shortDates(dates: string[]): string {
  const days = [...new Set(dates)].sort();
  const shown = days.slice(0, MAX_DATES).map((d) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`);
  const left = days.length - shown.length;
  return shown.join(', ') + (left > 0 ? ` y ${left} más` : '');
}
