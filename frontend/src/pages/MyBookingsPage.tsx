import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { getMyBookings, cancelBooking } from '../api/bookings';
import { generatePreference } from '../api/payments';
import type { BookingDetail, BookingStatus } from '../types';
import { SPACE_TYPE_LABEL } from '../components/landing/content';
import { ModalPortal } from '../components/ModalPortal';
import { AccountPage } from '@/components/AccountPage';
import { toArgISO } from '@/lib/dates';
import { pastStatus, splitBookings } from '@/lib/myBookings';
import { slotText } from '@/lib/schedule';
import { retryWhileWakingUp, wakeUpDelay } from '@/lib/wakeUp';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { LightLine } from '@/components/landing/LightLine';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { EASE, MONO, SUBTITLE } from '@/components/landing/ui';
import { depositNotice } from '@/components/schedule/depositNotice';
import { longDay } from '@/components/schedule/longDay';

const CLOCK_MS = 10_000;

/** How each status reads. An upcoming booking that is pending only lacks its deposit. */
const STATUS: Record<BookingStatus, { label: string; dot: string }> = {
  pending:   { label: 'Falta pagar la seña', dot: 'bg-light' },
  confirmed: { label: 'Confirmada',          dot: 'bg-paper' },
  completed: { label: 'Completada',          dot: 'bg-concrete' },
  cancelled: { label: 'Cancelada',           dot: 'bg-concrete' },
  expired:   { label: 'Cancelada: no se pagó la seña', dot: 'bg-concrete' },
};

/** With the year only when it is an old one. */
function dayText(iso: string, today: string) {
  const year = iso.slice(0, 4);
  return longDay(iso) + (year < today.slice(0, 4) ? ` de ${year}` : '');
}

/** Goes to Mercado Pago to pay the deposit, with the same payment as when booking. */
function PayDeposit({ booking }: { booking: BookingDetail }) {
  const queryClient = useQueryClient();
  const pay = useMutation({
    mutationFn: () => generatePreference(booking.id, 'deposit'),
    onSuccess: ({ sandbox_init_point }) => window.location.assign(sandbox_init_point),
    // It may have been cancelled or paid meanwhile: the list tells
    onError: () => queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
  });
  return (
    <div className="mt-5">
      <p className="border-l-2 border-light pl-4 leading-relaxed">{depositNotice(booking.expires_at)}</p>
      {pay.isError && (
        <p role="alert" className="mt-3 text-red-300">
          No pudimos abrir el pago. Probá de nuevo.
        </p>
      )}
      <button
        type="button"
        onClick={() => pay.mutate()}
        disabled={pay.isPending}
        className={cn(buttonVariants({ variant: 'court' }), 'mt-5 h-[50px] gap-3 px-6 max-sm:w-full')}
      >
        {pay.isPending ? 'Abriendo el pago...' : `Pagar la seña de $${formatPrice(booking.deposit_amount)}`}
      </button>
    </div>
  );
}

function UpcomingBooking({ booking, today, onCancel }: { booking: BookingDetail; today: string; onCancel: () => void }) {
  const status = STATUS[booking.status];
  return (
    <motion.li layout="position" exit={{ opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="border-t border-paper/15 py-6">
      <h3 className="font-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-light leading-tight tracking-[-0.01em]">
        {dayText(booking.booking_date, today)}
      </h3>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6 text-lg tabular-nums">
        <p>
          {SPACE_TYPE_LABEL[booking.space.type]}, {slotText(booking.slot)}
        </p>
        <p>${formatPrice(booking.total_price)}</p>
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-6">
        <p className="flex items-center gap-2.5 text-concrete">
          <span aria-hidden="true" className={cn('size-2 shrink-0', status.dot)} />
          {status.label}
        </p>
        <button type="button" onClick={onCancel} className={cn(buttonVariants({ variant: 'line' }), 'h-11 text-base')}>
          Cancelar
        </button>
      </div>
      {booking.status === 'pending' && <PayDeposit booking={booking} />}
    </motion.li>
  );
}

function PastBooking({ booking, today }: { booking: BookingDetail; today: string }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-paper/15 py-4 tabular-nums">
      <div>
        <h3>{dayText(booking.booking_date, today)}</h3>
        <p className="mt-1 text-concrete">
          {SPACE_TYPE_LABEL[booking.space.type]}, {slotText(booking.slot)}
        </p>
      </div>
      <p className="text-concrete">{STATUS[pastStatus(booking.status)].label}</p>
    </li>
  );
}

export default function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<BookingDetail | null>(null);

  const { data: bookings, isPending, isFetching, refetch } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: getMyBookings,
    retry: retryWhileWakingUp,
    retryDelay: wakeUpDelay,
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => cancelBooking(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      setCancelTarget(null);
    },
  });
  const askToCancel = (booking: BookingDetail) => {
    cancelMutation.reset();
    setCancelTarget(booking);
  };

  // Checks the time again every so often: an unpaid booking leaves the list when its time runs out
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  const today = toArgISO(now);
  const { upcoming, past } = splitBookings(bookings ?? [], now);

  return (
    <AccountPage title="Mis reservas" footer={<LandingFooter />}>
      {isPending ? (
        <div aria-busy="true" aria-label="Cargando reservas" className="flex flex-col gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse bg-graphite motion-reduce:animate-none" />
          ))}
        </div>
      ) : !bookings ? (
        <div role="alert">
          <h2 className={SUBTITLE}>No pudimos cargar tus reservas</h2>
          <p className="mt-3 leading-relaxed text-concrete">Revisá tu conexión y probá de nuevo.</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(buttonVariants({ variant: 'court' }), 'mt-7 h-[54px] px-7')}
          >
            {isFetching ? 'Cargando...' : 'Probar de nuevo'}
          </button>
        </div>
      ) : (
        <>
          <section aria-labelledby="upcoming-title">
            <h2 id="upcoming-title" className={SUBTITLE}>
              {upcoming.length ? 'Próximas' : past.length ? 'No tenés turnos próximos' : 'Sin reservas todavía'}
            </h2>
            {upcoming.length ? (
              <ul className="mt-5">
                <AnimatePresence mode="popLayout" initial={false}>
                  {upcoming.map((b) => (
                    <UpcomingBooking key={b.id} booking={b} today={today} onCancel={() => askToCancel(b)} />
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <Link to="/canchas" className={cn(buttonVariants({ variant: 'court' }), 'mt-6 h-[54px] px-7')}>
                Ver horarios
              </Link>
            )}
          </section>

          {past.length > 0 && (
            <section aria-labelledby="past-title" className="mt-14">
              <h2 id="past-title" className={SUBTITLE}>Anteriores</h2>
              <ul className="mt-5">
                {past.map((b) => <PastBooking key={b.id} booking={b} today={today} />)}
              </ul>
            </section>
          )}
        </>
      )}

      {/* Cancel dialog */}
      <AnimatePresence>
        {cancelTarget && (
          <ModalPortal>
            {/* Portal renders outside .landing, so re-scope the landing tokens (zero-size, no transform). */}
            <div className="landing on-dark">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-night/80"
                onClick={() => setCancelTarget(null)}
              />
              <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="cancel-dialog-title"
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.22 }}
                  className="pointer-events-auto relative w-full border border-paper/10 bg-graphite p-6 text-paper sm:w-[420px] sm:p-8"
                >
                  <LightLine className="absolute inset-x-0 top-0" delay={0.1} />
                  <h3
                    id="cancel-dialog-title"
                    className={SUBTITLE}
                  >
                    ¿Cancelar reserva?
                  </h3>
                  <p className="mt-4 leading-relaxed text-concrete">
                    <span className="text-paper">{SPACE_TYPE_LABEL[cancelTarget.space.type]}</span>
                    {', '}
                    {dayText(cancelTarget.booking_date, today)}, {slotText(cancelTarget.slot)}
                  </p>
                  {cancelMutation.error && (
                    <p role="alert" className={cn(MONO, 'mt-4 text-red-300')}>
                      {cancelMutation.error.message}
                    </p>
                  )}
                  <div className="mt-8 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setCancelTarget(null)}
                      className={cn(buttonVariants({ variant: 'line' }), MONO, 'h-auto justify-center py-2 text-paper')}
                    >
                      Volver
                    </button>
                    <button
                      type="button"
                      onClick={() => cancelMutation.mutate(cancelTarget.id)}
                      disabled={cancelMutation.isPending}
                      className={cn(buttonVariants({ variant: 'court' }), 'h-12 justify-center px-6')}
                    >
                      {cancelMutation.isPending ? 'Cancelando...' : 'Sí, cancelar'}
                    </button>
                  </div>
                </motion.div>
              </div>
            </div>
          </ModalPortal>
        )}
      </AnimatePresence>
    </AccountPage>
  );
}
