import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { markPaid, type ManualPaymentMethod } from '@/api/bookings';
import { getCashDay } from '@/api/cashClose';
import { ApiError } from '@/api/client';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { ModalPortal } from '@/components/ModalPortal';
import { useAuth } from '@/hooks/useAuth';
import { amountDue, partAmount, payParts, pesos } from '@/lib/collect';
import { toArgISO } from '@/lib/dates';
import { slotText } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { BookingDetail, PaymentKind } from '@/types';
import { DialogPanel } from './DialogPanel';
import {
  BTN_LINE, BTN_PRIMARY, choiceClass, DIALOG_ACTIONS, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL,
} from './styles';

const PAYMENT_METHODS: { value: ManualPaymentMethod; label: string }[] = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'posnet', label: 'Posnet' },
];

/** What is left to pay of a booking, collected at the desk. */
export function CollectDialog({ booking, onClose }: { booking: BookingDetail; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<ManualPaymentMethod | null>(null);
  // Parts recorded while this dialog is open. `booking` is the snapshot taken when it opened,
  // so after a partial failure a retry must skip what already went through.
  const [paid, setPaid] = useState<PaymentKind[]>([]);
  const pending = (amountDue(booking)?.kinds ?? []).filter((k) => !paid.includes(k));
  const pendingAmount = pending.reduce((sum, k) => sum + partAmount(booking, k), 0);
  const depositPaid = booking.deposit_status === 'paid' || paid.includes('deposit');
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [reason, setReason] = useState('');

  // Money collected now belongs to today. Once today's cash is closed only the
  // admin collects, with a reason; the backend enforces it either way.
  const todayISO = toArgISO(new Date());
  const { data: todayCash, isPending: checkingCash } = useQuery({
    queryKey: ['cash-close', todayISO],
    queryFn: () => getCashDay(todayISO),
  });

  const mutation = useMutation({
    mutationFn: (m: ManualPaymentMethod) =>
      payParts(
        pending,
        (kind) => markPaid(booking.id, kind, m, reason.trim() || undefined),
        (kind) => setPaid((p) => [...p, kind]),
      ),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['cash-close'] });
    },
    onSuccess: onClose,
  });

  const errorCode = mutation.error instanceof ApiError ? mutation.error.code : undefined;
  const dayClosed = todayCash?.close != null || errorCode === 'day_closed' || errorCode === 'correction_reason_required';
  const blocked = dayClosed && !isAdmin;
  const needsReason = dayClosed && isAdmin;

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="collect-dialog-title">
        <h3 id="collect-dialog-title" className={DIALOG_TITLE}>Cobrar</h3>
        <p className="mt-4 leading-relaxed text-paper/85">
          {booking.customer.name}. {SPACE_TYPE_LABEL[booking.space.type]}, {slotText(booking.slot)}.
        </p>

        <dl className="mt-6 flex flex-col gap-2 tabular-nums">
          <div className="flex justify-between text-concrete">
            <dt>Total</dt><dd>{pesos(booking.total_price)}</dd>
          </div>
          {depositPaid && (
            <div className="flex justify-between text-concrete">
              <dt>Seña pagada</dt><dd>−{pesos(booking.deposit_amount)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-paper/15 pt-3">
            <dt>A cobrar</dt><dd className="text-2xl font-semibold">{pesos(pendingAmount)}</dd>
          </div>
        </dl>

        <fieldset className="mt-7">
          <legend className={LABEL}>Medio de pago</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={method === m.value}
                onClick={() => setMethod(m.value)}
                className={choiceClass(method === m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </fieldset>

        {blocked && (
          <p role="status" className={cn(ERROR_TEXT, 'mt-6')}>
            La caja de hoy ya está cerrada. Pedile al admin que cargue este cobro.
          </p>
        )}

        {needsReason && (
          <div className="mt-7">
            <p className="mb-4 leading-relaxed text-concrete">
              La caja de hoy ya está cerrada. El cobro se suma al cierre y queda anotado con tu nombre y el motivo.
            </p>
            <label htmlFor="collect-reason" className={LABEL}>Por qué cobrás después del cierre</label>
            <textarea
              id="collect-reason"
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Por ejemplo, el cliente pagó tarde"
              className={cn(FIELD, 'resize-none')}
            />
          </div>
        )}

        {mutation.error && errorCode !== 'day_closed' && errorCode !== 'correction_reason_required' && (
          <p role="alert" className={cn(ERROR_TEXT, 'mt-4')}>{mutation.error.message}</p>
        )}

        <div className={DIALOG_ACTIONS}>
          <button type="button" onClick={onClose} className={BTN_LINE}>Volver</button>
          <button
            type="button"
            onClick={() => method && mutation.mutate(method)}
            disabled={
              !method || pending.length === 0 || mutation.isPending || checkingCash || blocked || (needsReason && !reason.trim())
            }
            className={BTN_PRIMARY}
          >
            {mutation.isPending ? 'Cobrando...' : 'Confirmar cobro'}
          </button>
        </div>
      </DialogPanel>
    </ModalPortal>
  );
}
