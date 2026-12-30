import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createManualBooking } from '@/api/bookings';
import { ModalPortal } from '@/components/ModalPortal';
import { MONO } from '@/components/landing/ui';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { cn } from '@/lib/utils';
import type { SpaceType } from '@/types';
import { DialogPanel } from './DialogPanel';
import { BTN_LINE, BTN_PRIMARY, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL } from './styles';
import { TimeField, TypeField } from './TypeTimeFields';
import { useTypeTimes } from './useTypeTimes';

export function ManualBookingDialog({ defaultDate, onClose }: { defaultDate: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<SpaceType | null>(null);
  const [date, setDate] = useState(defaultDate);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const times = useTypeTimes(type, date, { onlyFree: true });
  const { chosen, price } = times;

  const mutation = useMutation({
    mutationFn: () =>
      createManualBooking({
        space_type: type!,
        start_time: chosen!.start_time,
        end_time: chosen!.end_time,
        booking_date: date,
        customer_name: name,
        customer_phone: phone,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      onClose();
    },
    // Also when it fails: someone else may have just taken the time.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['availability'] }),
  });

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="manual-dialog-title" wide>
        <h3 id="manual-dialog-title" className={cn(DIALOG_TITLE, 'mb-8')}>Nueva reserva manual</h3>

        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="flex flex-col gap-6">
          <TypeField value={type} onChange={setType} />

          <div>
            <label htmlFor="manual-date" className={LABEL}>Fecha</label>
            <input id="manual-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={FIELD} />
          </div>

          <div>
            <TimeField type={type} times={times} />
            {price !== null && <p className={cn(MONO, 'mt-3 text-paper')}>${formatPrice(price)} el turno</p>}
          </div>

          <div>
            <span className={LABEL}>Cliente</span>
            <div className="flex flex-col gap-3">
              <input type="text" aria-label="Nombre completo" placeholder="Nombre completo" value={name} onChange={(e) => setName(e.target.value)} required className={FIELD} />
              <input type="tel" aria-label="Teléfono" placeholder="Teléfono" value={phone} onChange={(e) => setPhone(e.target.value)} required className={FIELD} />
            </div>
          </div>

          {mutation.error && <p role="alert" className={ERROR_TEXT}>{mutation.error.message}</p>}

          <div className="mt-2 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
            <button type="submit" disabled={!chosen || !name || !phone || mutation.isPending} className={BTN_PRIMARY}>
              {mutation.isPending ? 'Guardando...' : 'Confirmar reserva'}
            </button>
          </div>
        </form>
      </DialogPanel>
    </ModalPortal>
  );
}
