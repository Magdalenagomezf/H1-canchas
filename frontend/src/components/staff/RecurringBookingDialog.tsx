import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createRecurringBooking } from '@/api/bookings';
import { ModalPortal } from '@/components/ModalPortal';
import { toArgISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { CreateBatchResult, SpaceType } from '@/types';
import { BatchResult } from './BatchResult';
import { DialogPanel } from './DialogPanel';
import { BTN_LINE, BTN_LINE_MUTED, BTN_PRIMARY, choiceClass, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL } from './styles';
import { TimeField, TypeField } from './TypeTimeFields';
import { useTypeTimes } from './useTypeTimes';

const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The same time every week, for a teacher or another regular customer. */
export function RecurringBookingDialog({ defaultDate, onClose }: { defaultDate: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<SpaceType | null>(null);
  const [weekday, setWeekday] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [result, setResult] = useState<CreateBatchResult | null>(null);
  // Any day has the same times, and one day being full does not rule out the others.
  const times = useTypeTimes(type, toArgISO(new Date()), { onlyFree: false });
  const { chosen } = times;

  const mutation = useMutation({
    mutationFn: () =>
      createRecurringBooking({
        space_type: type!,
        start_time: chosen!.start_time,
        end_time: chosen!.end_time,
        weekday: weekday!,
        customer_name: name,
        customer_phone: phone,
        start_date: startDate,
        end_date: endDate,
        note: note || undefined,
      }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['availability'] });
      setResult(r);
    },
  });

  const setOneYear = () => {
    if (!startDate) return;
    const d = new Date(startDate + 'T12:00:00');
    d.setFullYear(d.getFullYear() + 1);
    setEndDate(d.toISOString().slice(0, 10));
  };

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="recurring-dialog-title" wide>
        {result ? (
          <BatchResult
            titleId="recurring-dialog-title"
            title="Turno fijo creado"
            done={`Se ${result.created_dates.length === 1 ? 'reservó' : 'reservaron'} ${count(result.created_dates.length, 'fecha', 'fechas')}.`}
            skippedText="No quedaba lugar y no se reservó:"
            skippedDates={result.skipped_dates}
            onClose={onClose}
          />
        ) : (
          <>
            <h3 id="recurring-dialog-title" className={cn(DIALOG_TITLE, 'mb-4')}>Nuevo turno fijo</h3>
            <p className="mb-8 text-base leading-relaxed text-paper/85">Repite el mismo turno todas las semanas, para un profesor u otro cliente fijo.</p>

            <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="flex flex-col gap-6">
              <TypeField value={type} onChange={setType} />

              <div>
                <span className={LABEL}>Día de la semana</span>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 sm:gap-1.5">
                  {WEEKDAYS_SHORT.map((label, i) => (
                    <button key={i} type="button" aria-pressed={weekday === i} onClick={() => setWeekday(i)}
                      className={cn(choiceClass(weekday === i), 'px-0')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <TimeField type={type} times={times} />

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="recurring-start" className={LABEL}>Desde</label>
                  <input id="recurring-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className={FIELD} />
                </div>
                <div>
                  <label htmlFor="recurring-end" className={LABEL}>Hasta</label>
                  <input id="recurring-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className={FIELD} />
                </div>
              </div>
              <button type="button" onClick={setOneYear} className={cn(BTN_LINE_MUTED, 'self-start -mt-3')}>
                Poner 1 año desde la fecha de inicio
              </button>

              <div>
                <label htmlFor="recurring-name" className={LABEL}>Nombre completo</label>
                <input id="recurring-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required className={FIELD} />
              </div>
              <div>
                <label htmlFor="recurring-phone" className={LABEL}>Teléfono</label>
                <input id="recurring-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required className={FIELD} />
              </div>
              <div>
                <label htmlFor="recurring-note" className={LABEL}>Nota (opcional)</label>
                <input id="recurring-note" type="text" placeholder="Por ejemplo, clases de pádel" value={note} onChange={(e) => setNote(e.target.value)} className={FIELD} />
              </div>

              {mutation.error && <p role="alert" className={ERROR_TEXT}>{mutation.error.message}</p>}

              <div className="mt-2 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
                <button type="submit" disabled={!chosen || weekday === null || !startDate || !endDate || !name || !phone || mutation.isPending}
                  className={BTN_PRIMARY}
                >
                  {mutation.isPending ? 'Guardando...' : 'Crear turno fijo'}
                </button>
              </div>
            </form>
          </>
        )}
      </DialogPanel>
    </ModalPortal>
  );
}
