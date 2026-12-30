import { ArrowRight } from 'lucide-react';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { buttonVariants } from '@/components/ui/button';
import { timeRange } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { longDay } from './longDay';
import type { Schedule } from './useSchedule';

/** What is chosen and its price, next to the button. Stays in sight at the bottom on a phone. */
export function ReserveBar({ schedule }: { schedule: Schedule }) {
  const { chosen, day, price, isLoading, isSlow, reserve, isReserving, reserveError, isAuthenticated } = schedule;
  // While loading it keeps its place, so the page does not move when the price arrives.
  if (price === null && !isLoading) return null;

  return (
    <div className="sticky bottom-0 z-10 -mx-6 border-t border-paper/15 bg-black px-6 py-3 md:-mx-10 md:px-10 lg:static lg:mx-0 lg:px-0 lg:pb-0 lg:pt-5">
      {reserveError && (
        <p role="alert" className="mb-3 text-red-300">
          {reserveError}
        </p>
      )}
      <div className="flex min-h-[54px] items-center justify-between gap-4">
        <p aria-live="polite" className="min-w-0 text-[0.9375rem] leading-snug tabular-nums text-paper md:text-base">
          {isSlow ? (
            'Estamos cargando los horarios. Puede tardar un minuto.'
          ) : price !== null && (
            <>
              <span className="block font-semibold md:text-xl md:leading-tight">
                {chosen ? longDay(day) : `$${formatPrice(price)} el turno`}
              </span>
              {chosen && (
                <span className="block">
                  {timeRange(chosen)}, ${formatPrice(price)}
                </span>
              )}
            </>
          )}
        </p>
        <button
          type="button"
          onClick={reserve}
          disabled={!chosen || isReserving}
          className={cn(buttonVariants({ variant: 'court' }), 'h-[50px] gap-3 px-4 md:h-[54px] md:px-7')}
        >
          {isReserving ? 'Reservando...' : chosen ? 'Reservar turno' : 'Elegí un horario'}
          {chosen && !isReserving && (
            <ArrowRight size={18} className="transition-transform duration-300 group-hover:translate-x-1 max-sm:hidden" />
          )}
        </button>
      </div>
      {!isAuthenticated && (
        <p className="mt-2 text-sm text-concrete">Al reservar te pedimos que ingreses. El horario queda elegido.</p>
      )}
    </div>
  );
}
