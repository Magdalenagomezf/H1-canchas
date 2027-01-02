import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { cancelBooking, getAllBookings } from '@/api/bookings';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { SUBTITLE } from '@/components/landing/ui';
import { longDay } from '@/components/schedule/longDay';
import { useAuth } from '@/hooks/useAuth';
import { dayAgenda } from '@/lib/agenda';
import { amountDue, paymentSummary, pesos, voidableParts } from '@/lib/collect';
import { slotText } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { BookingDetail } from '@/types';
import { CollectDialog } from './CollectDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ManualBookingDialog } from './ManualBookingDialog';
import { PanelFailed, PanelHeader, PanelLoading } from './PanelParts';
import { BTN_LINE, BTN_PRIMARY, LIST } from './styles';
import { VoidDialog } from './VoidDialog';

type Ask = { what: 'cancel' | 'collect' | 'void'; booking: BookingDetail };

/** The bookings of a day, in the order they are played. */
export function BookingsPanel({ date, dateNav }: { date: string; dateNav: ReactNode }) {
  const queryClient = useQueryClient();
  const isAdmin = useAuth().user?.role === 'admin';
  const [asking, setAsking] = useState<Ask | null>(null);
  const [showManual, setShowManual] = useState(false);
  const close = () => setAsking(null);

  const { data: bookings, isPending, refetch } = useQuery({
    queryKey: ['all-bookings', date],
    queryFn: () => getAllBookings(date),
  });
  const cancel = useMutation({
    mutationFn: (id: number) => cancelBooking(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      close();
    },
  });

  const { active, closed, due } = dayAgenda(bookings ?? []);
  const ask = (next: Ask) => {
    cancel.reset();
    setAsking(next);
  };

  return (
    <>
      <PanelHeader section="Reservas" title={longDay(date)}>
        {dateNav}
        <button type="button" onClick={() => setShowManual(true)} className={BTN_PRIMARY}>Nueva reserva</button>
      </PanelHeader>

      {isPending ? (
        <PanelLoading label="Cargando reservas" />
      ) : !bookings ? (
        <PanelFailed text="No pudimos cargar las reservas." retry={() => void refetch()} />
      ) : (
        <>
          <p className={cn('tabular-nums', active.length ? 'mb-4 text-concrete' : SUBTITLE)}>
            {active.length === 0
              ? 'Sin reservas para este día'
              : `${active.length} ${active.length === 1 ? 'reserva' : 'reservas'}. ${due > 0 ? `Falta cobrar ${pesos(due)}.` : 'Está todo cobrado.'}`}
          </p>
          {active.length > 0 && (
            <ul className={LIST}>
              {active.map((b) => <BookingRow key={b.id} booking={b} isAdmin={isAdmin} ask={ask} />)}
            </ul>
          )}
          {closed.length > 0 && (
            <section aria-labelledby="staff-closed-title" className="mt-14">
              <h2 id="staff-closed-title" className={cn(SUBTITLE, 'mb-4')}>Canceladas</h2>
              <ul className={LIST}>
                {closed.map((b) => <BookingRow key={b.id} booking={b} isAdmin={isAdmin} ask={ask} />)}
              </ul>
            </section>
          )}
        </>
      )}

      <AnimatePresence>
        {asking?.what === 'cancel' && (
          <ConfirmDialog
            key="cancel"
            title="¿Cancelar reserva?"
            confirm="Sí, cancelar"
            pending="Cancelando..."
            action={{ run: () => cancel.mutate(asking.booking.id), isPending: cancel.isPending, error: cancel.error }}
            onClose={close}
          >
            {asking.booking.batch?.type === 'maintenance' ? 'Mantenimiento' : asking.booking.customer.name}.{' '}
            {longDay(asking.booking.booking_date)}, {slotText(asking.booking.slot)}, {SPACE_TYPE_LABEL[asking.booking.space.type]}.
          </ConfirmDialog>
        )}
        {asking?.what === 'collect' && <CollectDialog key="collect" booking={asking.booking} onClose={close} />}
        {asking?.what === 'void' && <VoidDialog key="void" booking={asking.booking} onClose={close} />}
        {showManual && <ManualBookingDialog key="manual" defaultDate={date} onClose={() => setShowManual(false)} />}
      </AnimatePresence>
    </>
  );
}

/** What is going on with a booking, next to its price. */
function stateOf(booking: BookingDetail): string | null {
  switch (booking.status) {
    case 'pending': return 'Esperando la seña';
    case 'cancelled': return 'Cancelada';
    case 'expired': return 'No se pagó la seña';
    case 'completed': return 'Completada';
    default: return paymentSummary(booking);
  }
}

function BookingRow({ booking, isAdmin, ask }: { booking: BookingDetail; isAdmin: boolean; ask: (next: Ask) => void }) {
  const { batch, customer, slot, status } = booking;
  const isActive = status === 'pending' || status === 'confirmed';
  const isBlock = batch?.type === 'maintenance';
  const due = amountDue(booking);
  const [start, end] = slot.start_time && slot.end_time ? slotText(slot).split(' a ') : [slot.label, null];

  return (
    <li
      className={cn(
        'grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 gap-y-1.5 py-5 lg:items-center lg:gap-x-6',
        'lg:grid-cols-[6rem_minmax(0,1.1fr)_minmax(0,1fr)_11rem_12rem] xl:grid-cols-[6rem_minmax(0,1.1fr)_minmax(0,1fr)_12rem_25rem]',
        !isActive && 'text-paper/70',
      )}
    >
      <p className="row-span-4 break-words tabular-nums lg:row-span-1">
        <span className={cn('block leading-tight', end ? 'font-title text-[1.625rem] font-light' : 'text-base')}>{start}</span>
        {end && <span className="text-sm text-concrete">a {end}</span>}
      </p>

      <div className="min-w-0">
        <p className="break-words text-lg font-semibold leading-snug">{isBlock ? 'Mantenimiento' : customer.name}</p>
        {!isBlock && customer.phone && (
          <a href={`tel:${customer.phone}`} className="inline-flex items-center text-concrete tabular-nums hover:text-paper max-lg:min-h-9">
            {customer.phone}
          </a>
        )}
      </div>

      <div className="min-w-0">
        <p>{SPACE_TYPE_LABEL[booking.space.type]}</p>
        {batch && <p className="break-words text-concrete">{isBlock ? batch.reason : `Turno fijo: ${batch.reason}`}</p>}
      </div>

      <div className="tabular-nums">
        {!isBlock && <p>{pesos(booking.total_price)}</p>}
        {(!isBlock || !isActive) && (
          <p className={due || status === 'pending' ? 'text-light' : 'text-concrete'}>{stateOf(booking)}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 max-lg:col-start-2 lg:justify-end">
        {due && (
          <button type="button" onClick={() => ask({ what: 'collect', booking })} className={cn(BTN_PRIMARY, 'px-5 max-lg:mt-1 xl:order-last')}>
            Cobrar {pesos(due.amount)}
          </button>
        )}
        {isAdmin && voidableParts(booking).length > 0 && (
          <button type="button" onClick={() => ask({ what: 'void', booking })} className={BTN_LINE}>Anular cobro</button>
        )}
        {isActive && (
          <button type="button" onClick={() => ask({ what: 'cancel', booking })} className={BTN_LINE}>Cancelar</button>
        )}
      </div>
    </li>
  );
}
