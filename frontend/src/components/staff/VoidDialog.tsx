import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { voidPayment } from '@/api/bookings';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { ModalPortal } from '@/components/ModalPortal';
import { METHOD_LABELS } from '@/lib/cashClose';
import { PART_LABELS, partAmount, pesos, voidableParts } from '@/lib/collect';
import { slotText } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { BookingDetail, CloseMethod, PaymentKind } from '@/types';
import { DialogPanel } from './DialogPanel';
import {
  BTN_LINE, BTN_PRIMARY, choiceClass, DIALOG_ACTIONS, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL,
} from './styles';

/**
 * Admin only: void a staff collect made by mistake (wrong booking, wrong method). The ledger keeps
 * it as voided with who and why, and the Caja tab lists it, so a void can't hide money.
 */
export function VoidDialog({ booking, onClose }: { booking: BookingDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const parts = voidableParts(booking);
  const [kind, setKind] = useState<PaymentKind | null>(parts.length === 1 ? parts[0] : null);
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: (k: PaymentKind) => voidPayment(booking.id, k, reason.trim()),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['cash-close'] });
    },
    onSuccess: onClose,
  });

  const methodOf = (k: PaymentKind) =>
    METHOD_LABELS[(k === 'deposit' ? booking.deposit_method : booking.balance_method) as CloseMethod] ?? '';

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="void-dialog-title">
        <h3 id="void-dialog-title" className={DIALOG_TITLE}>Anular cobro</h3>
        <p className="mt-4 leading-relaxed text-paper/85">
          {booking.customer.name}. {SPACE_TYPE_LABEL[booking.space.type]}, {slotText(booking.slot)}.
        </p>
        <p className="mt-3 leading-relaxed text-concrete">
          El cobro vuelve a quedar pendiente. Queda en el registro con tu nombre y el motivo, y se ve en la caja del día en
          que se cobró.
        </p>

        <fieldset className="mt-7">
          <legend className={LABEL}>Cobro a anular</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {parts.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={choiceClass(kind === k)}
              >
                {PART_LABELS[k]} {pesos(partAmount(booking, k))} en {methodOf(k).toLowerCase()}
              </button>
            ))}
          </div>
        </fieldset>

        <label htmlFor="void-reason" className={cn(LABEL, 'mt-7')}>Motivo de la anulación</label>
        <textarea
          id="void-reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Por ejemplo, se cobró en la reserva equivocada"
          className={cn(FIELD, 'resize-none')}
        />

        {mutation.error && <p role="alert" className={cn(ERROR_TEXT, 'mt-4')}>{mutation.error.message}</p>}

        <div className={DIALOG_ACTIONS}>
          <button type="button" onClick={onClose} className={BTN_LINE}>Volver</button>
          <button
            type="button"
            onClick={() => kind && mutation.mutate(kind)}
            disabled={!kind || !reason.trim() || mutation.isPending}
            className={BTN_PRIMARY}
          >
            {mutation.isPending ? 'Anulando...' : 'Anular cobro'}
          </button>
        </div>
      </DialogPanel>
    </ModalPortal>
  );
}
