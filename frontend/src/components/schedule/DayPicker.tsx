import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EASE } from '@/components/landing/ui';
import { shiftDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { DAYS_AHEAD, type Schedule } from './useSchedule';

const WEEK = 7;

const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('es-AR', options).replace('.', '');

/** Seven days in one row; the arrow moves to the next seven and back. */
export function DayPicker({ schedule: { today, day, setDay } }: { schedule: Schedule }) {
  const reduce = useReducedMotion();
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => shiftDate(today, i));
  const [week, setWeek] = useState(() => Math.max(0, Math.floor(days.indexOf(day) / WEEK)));
  const isLast = (week + 1) * WEEK >= DAYS_AHEAD;

  // The first day of the week shown gets chosen, so the times always belong to a day in sight.
  const turnWeek = () => {
    const next = isLast ? 0 : week + 1;
    setWeek(next);
    setDay(days[next * WEEK]);
  };

  return (
    <div className={cn('flex items-stretch gap-1', isLast && 'flex-row-reverse')}>
      <motion.div
        key={week}
        role="group"
        aria-label="Seleccioná el día"
        className="grid min-w-0 flex-1 grid-cols-7 gap-1.5 md:gap-2"
        initial={reduce ? false : { opacity: 0, x: isLast ? 24 : -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
      >
        {days.slice(week * WEEK, (week + 1) * WEEK).map((iso) => {
          const selected = iso === day;
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={selected}
              onClick={() => setDay(iso)}
              className={cn(
                'relative flex min-h-11 flex-col items-start border-b border-paper/15 pb-2.5 pt-2 text-left text-[0.8125rem] leading-tight tabular-nums transition-colors duration-200 md:text-sm',
                selected ? 'text-paper' : 'text-concrete hover:text-paper',
              )}
            >
              <span>{part(iso, { weekday: 'short' })}</span>
              <span className={cn('text-[1.375rem] leading-tight md:text-2xl', selected ? 'font-semibold' : 'font-medium')}>
                {part(iso, { day: 'numeric' })}
              </span>
              <span>{part(iso, { month: 'short' })}</span>
              <span
                aria-hidden="true"
                className={cn(
                  'light-line absolute inset-x-0 -bottom-px h-[2px] origin-left transition-[transform,opacity] duration-350 ease-arch motion-reduce:transition-none',
                  selected ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
                )}
              />
            </button>
          );
        })}
      </motion.div>
      <button
        type="button"
        onClick={turnWeek}
        aria-label={isLast ? 'Volver a los 7 días anteriores' : 'Ver los 7 días siguientes'}
        className="flex w-9 shrink-0 items-center justify-center text-concrete transition-colors duration-200 hover:text-paper md:w-11"
      >
        {isLast ? <ChevronLeft size={26} strokeWidth={1.5} /> : <ChevronRight size={26} strokeWidth={1.5} />}
      </button>
    </div>
  );
}
