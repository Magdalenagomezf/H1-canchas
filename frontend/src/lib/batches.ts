import type { BookingBatch } from '../types';
import { timeRange } from './schedule';

/** The time of a weekly booking or a block. Old ones, made for one space, only carry a label. */
export function batchTime(b: Pick<BookingBatch, 'slot' | 'start_time' | 'end_time'>): string {
  if (b.start_time && b.end_time) return timeRange({ start_time: b.start_time, end_time: b.end_time });
  return b.slot?.label ?? 'Todo el día';
}

const WEEKDAYS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

const shortDay = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`;

/** "Todos los lunes, hasta el 1/3/2027" or "Del 2/1/2027 al 5/1/2027". */
export function batchDays(b: Pick<BookingBatch, 'type' | 'weekday' | 'start_date' | 'end_date'>): string {
  if (b.type === 'recurring_teacher' && b.weekday !== undefined) {
    return `Todos los ${WEEKDAYS[b.weekday]}, hasta el ${shortDay(b.end_date)}`;
  }
  return b.start_date === b.end_date
    ? `El ${shortDay(b.start_date)}`
    : `Del ${shortDay(b.start_date)} al ${shortDay(b.end_date)}`;
}

const MAX_DATES = 8;

/** "4/1, 11/1 y 2 más": each day once, in order, however many times of it are repeated. */
export function shortDates(dates: string[]): string {
  const days = [...new Set(dates)].sort();
  const shown = days.slice(0, MAX_DATES).map((d) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`);
  const left = days.length - shown.length;
  return shown.join(', ') + (left > 0 ? ` y ${left} más` : '');
}
