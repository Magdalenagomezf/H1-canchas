import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getBooking } from '../api/bookings';
import { cn } from '@/lib/utils';
import { AccountPage } from '@/components/AccountPage';
import { buttonVariants } from '@/components/ui/button';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { longDay } from '@/components/schedule/longDay';
import { SPACE_IMAGES } from '@/components/spaceMeta';
import { slotText } from '@/lib/schedule';

const MAX_WAIT_MS = 30_000;
const POLL_INTERVAL_MS = 3000;

export default function PaymentResultPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [searchParams] = useSearchParams();
  const mpStatus = searchParams.get('status');
  const [startedAt] = useState(() => Date.now());
  const [waitExpired, setWaitExpired] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaitExpired(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const { data: booking, isError } = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => getBooking(Number(bookingId)),
    enabled: !!bookingId,
    refetchInterval: (query) => {
      const paid = query.state.data?.deposit_status === 'paid';
      const expired = Date.now() - startedAt > MAX_WAIT_MS;
      if (paid || mpStatus === 'rejected' || expired) return false;
      return POLL_INTERVAL_MS;
    },
  });

  const isPaid = booking?.deposit_status === 'paid';
  const isRejected = mpStatus === 'rejected' && !isPaid;
  const timedOut = !isPaid && !isRejected && waitExpired;

  const isWaiting = !isPaid && !isRejected && !timedOut;

  const title = isPaid
    ? '¡Pago confirmado!'
    : isRejected
    ? 'El pago no se pudo procesar'
    : timedOut
    ? 'Tu pago está en camino'
    : 'Confirmando tu pago';
  const body = isPaid
    ? 'Tu seña quedó registrada y la reserva está confirmada.'
    : isRejected
    ? 'Podés reintentar el pago desde "Mis reservas".'
    : timedOut
    ? 'Está tardando más de lo normal. Revisá el estado en "Mis reservas" en unos minutos.'
    : 'Mercado Pago nos avisa apenas se acredite. Puede tardar unos segundos y esta página se actualiza sola.';

  const row = 'flex items-baseline justify-between gap-6 border-b border-paper/15 py-4';
  const photo = booking ? SPACE_IMAGES[booking.space.type][0] : isError ? undefined : null;

  return (
    <AccountPage title={title} photo={photo} footer={<LandingFooter />}>
      <p role="status" className="flex items-baseline gap-3 text-lg leading-relaxed">
        {isWaiting && (
          <span aria-hidden="true" className="size-2 shrink-0 -translate-y-0.5 animate-pulse bg-light motion-reduce:animate-none" />
        )}
        {body}
      </p>

      {booking && (
        <div className="mt-9">
          <div aria-hidden="true" className="light-line h-[2px]" />
          <p className="mt-6 font-title text-[clamp(1.75rem,3vw,2.5rem)] font-light leading-tight tracking-[-0.01em]">
            {longDay(booking.booking_date)}
          </p>
          <dl className="mt-5 border-t border-paper/15 tabular-nums">
            <div className={row}>
              <dt className="text-concrete">{SPACE_TYPE_LABEL[booking.space.type]}</dt>
              <dd>{slotText(booking.slot)}</dd>
            </div>
            <div className={row}>
              <dt className="text-concrete">Seña</dt>
              <dd>${formatPrice(booking.deposit_amount)}</dd>
            </div>
          </dl>
        </div>
      )}

      <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3">
        <Link to="/mis-reservas" className={cn(buttonVariants({ variant: 'court' }), 'h-[54px] px-7')}>
          Ver mis reservas
        </Link>
        <Link to="/" className={cn(buttonVariants({ variant: 'line' }), 'h-11 text-base')}>
          Volver al inicio
        </Link>
      </div>
    </AccountPage>
  );
}
