import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { generatePreference } from '@/api/payments';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { EASE, SUBTITLE } from '@/components/landing/ui';
import { buttonVariants } from '@/components/ui/button';
import { timeRange } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { depositNotice } from './depositNotice';
import { longDay } from './longDay';
import type { HeldTurn, Schedule } from './useSchedule';

/** The booked time waiting for its deposit. Takes the place of the day and time, with no dialog on top. */
export function HeldTurnPanel({ held, schedule }: { held: HeldTurn; schedule: Schedule }) {
  const { changeTime, isReleasing, releaseError } = schedule;
  const { booking } = held;
  const reduce = useReducedMotion();
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const { data: preference, isError, refetch, isFetching } = useQuery({
    queryKey: ['preference', booking.id],
    queryFn: () => generatePreference(booking.id, 'deposit'),
  });

  const row = 'flex items-baseline justify-between gap-6 border-b border-paper/15 py-4';
  const payClass = cn(buttonVariants({ variant: 'court' }), 'h-[54px] gap-3 px-7');

  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
      className="flex max-w-2xl flex-col gap-6"
    >
      <h2 ref={title} tabIndex={-1} className={cn(SUBTITLE, 'scroll-mt-24 outline-none!')}>
        Tu turno
      </h2>
      <div>
        <div aria-hidden="true" className="light-line h-[2px]" />
        <p className="mt-6 font-title text-[clamp(1.875rem,3vw,2.625rem)] font-light leading-tight tracking-[-0.01em]">
          {longDay(held.date)}
        </p>
        <p className="mt-2 text-xl tabular-nums">{timeRange(held)}</p>
      </div>
      <dl className="border-t border-paper/15 tabular-nums">
        <div className={row}>
          <dt className="text-concrete">Precio del turno</dt>
          <dd>${formatPrice(booking.total_price)}</dd>
        </div>
        <div className={row}>
          <dt className="text-concrete">Seña a pagar ahora</dt>
          <dd className="text-2xl font-semibold">${formatPrice(booking.deposit_amount)}</dd>
        </div>
      </dl>
      <p className="border-l-2 border-light pl-4 leading-relaxed">{depositNotice(booking.expires_at)}</p>
      <p className="leading-relaxed text-concrete">Se paga con Mercado Pago. El resto lo pagás en el club.</p>
      {(isError || releaseError) && (
        <p role="alert" className="text-red-300">
          {releaseError ?? 'No pudimos preparar el pago. Probá de nuevo.'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        {preference && !isReleasing ? (
          <a href={preference.sandbox_init_point} className={payClass}>
            Pagar la seña
            <ArrowRight size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
          </a>
        ) : isError && !isFetching ? (
          <button type="button" onClick={() => refetch()} className={payClass}>
            Probar de nuevo
          </button>
        ) : (
          <button type="button" disabled className={payClass}>
            {isReleasing ? 'Pagar la seña' : 'Preparando el pago...'}
          </button>
        )}
        <button
          type="button"
          onClick={changeTime}
          disabled={isReleasing}
          className={cn(buttonVariants({ variant: 'line' }), 'h-11 text-base')}
        >
          {isReleasing ? 'Liberando el turno...' : 'Cambiar horario'}
        </button>
      </div>
    </motion.div>
  );
}
