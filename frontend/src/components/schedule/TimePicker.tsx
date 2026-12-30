import { buttonVariants } from '@/components/ui/button';
import { timeRange } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { TypeSlot } from '@/types';
import type { Schedule } from './useSchedule';

const TIMES_GRID = 'grid grid-cols-2 gap-2 sm:grid-cols-3';
/** Same height with or without "Reservado", so the rows never move. */
const TIME_HEIGHT = 'min-h-[52px] md:min-h-[58px]';

export function TimePicker({ schedule }: { schedule: Schedule }) {
  const { slots, isLoading, isChangingDay, failed, retry } = schedule;

  if (failed) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-4 text-paper">
        <p>No pudimos cargar los horarios.</p>
        <button type="button" onClick={retry} className={cn(buttonVariants({ variant: 'line' }), 'h-11 text-base')}>
          Probar de nuevo
        </button>
      </div>
    );
  }
  if (isLoading) {
    return (
      <div className={TIMES_GRID} aria-busy="true" aria-label="Cargando horarios">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className={cn(TIME_HEIGHT, 'animate-pulse bg-graphite motion-reduce:animate-none')} />
        ))}
      </div>
    );
  }
  if (slots.length === 0) return <p className="py-4 text-concrete">Todavía no hay horarios para reservar.</p>;

  return (
    <div role="group" aria-label="Turnos" aria-busy={isChangingDay} className={TIMES_GRID}>
      {slots.map((slot) => (
        <TimeButton key={slot.start_time + slot.end_time} slot={slot} schedule={schedule} />
      ))}
    </div>
  );
}

/** Free: dark grey. Taken or started: dimmed and crossed out. Chosen: blue with the light line. */
function TimeButton({ slot, schedule }: { slot: TypeSlot; schedule: Schedule }) {
  const { chosen, choose, isPast, isReserving, isChangingDay } = schedule;
  const past = isPast(slot);
  const off = past || !slot.available;
  const selected = slot === chosen;
  return (
    <button
      type="button"
      disabled={off || isReserving || isChangingDay}
      aria-pressed={off ? undefined : selected}
      onClick={() => choose(slot)}
      className={cn(
        TIME_HEIGHT,
        'relative flex flex-col items-center justify-center border-b px-1 text-center text-[0.9375rem] leading-tight tabular-nums transition-colors duration-450 motion-reduce:transition-none md:text-base',
        off
          ? 'cursor-not-allowed border-paper/10 bg-black text-paper/45'
          : selected
            ? 'border-transparent bg-dusk font-semibold text-white'
            : 'border-transparent bg-graphite font-medium text-paper hover:bg-dusk',
      )}
    >
      <span className={cn(off && 'line-through')}>{timeRange(slot)}</span>
      {!past && !slot.available && <span className="mt-0.5 text-xs">Reservado</span>}
      <span
        aria-hidden="true"
        className={cn(
          'light-line absolute inset-x-0 -bottom-px h-[2px] origin-left transition-[transform,opacity] duration-450 ease-arch motion-reduce:transition-none',
          selected ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
        )}
      />
    </button>
  );
}
