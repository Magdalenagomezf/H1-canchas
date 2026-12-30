import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createMaintenanceBlock } from '@/api/bookings';
import { ModalPortal } from '@/components/ModalPortal';
import { MONO } from '@/components/landing/ui';
import { toArgISO } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { CreateBatchResult, SpaceType } from '@/types';
import { BatchResult } from './BatchResult';
import { DialogPanel } from './DialogPanel';
import { BTN_LINE, BTN_PRIMARY, choiceClass, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL } from './styles';
import { TimeField, TypeField } from './TypeTimeFields';
import { useTypeTimes } from './useTypeTimes';

/** Takes one space of a type, or all of them, out of booking for some days. */
export function MaintenanceBlockDialog({ defaultDate, onClose }: { defaultDate: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<SpaceType | null>(null);
  const [scope, setScope] = useState<'one' | 'all'>('one');
  const [wholeDay, setWholeDay] = useState(true);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);
  const [reason, setReason] = useState('');
  const [result, setResult] = useState<CreateBatchResult | null>(null);
  const times = useTypeTimes(type, toArgISO(new Date()), { onlyFree: false });
  const { chosen } = times;

  const mutation = useMutation({
    mutationFn: () =>
      createMaintenanceBlock({
        space_type: type!,
        scope,
        ...(wholeDay ? {} : { start_time: chosen!.start_time, end_time: chosen!.end_time }),
        start_date: startDate,
        end_date: endDate,
        reason,
      }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['availability'] });
      setResult(r);
    },
  });

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="block-dialog-title" wide>
        {result ? (
          <BatchResult
            titleId="block-dialog-title"
            title={result.created_dates.length > 0 || scope === 'all' ? 'Bloqueo creado' : 'No se bloqueó nada'}
            done={`${scope === 'all' ? 'Turnos bloqueados en todos los espacios' : 'Turnos bloqueados'}: ${result.created_dates.length}.`}
            skippedText={
              scope === 'all'
                ? 'Se bloqueó lo que estaba libre, pero ya había reservas que siguen en pie. Contactá a los clientes si hace falta cambiarlas. Fechas:'
                : 'Estaba todo reservado en algunos turnos y no se bloquearon. Fechas:'
            }
            skippedDates={result.skipped_dates}
            onClose={onClose}
          />
        ) : (
          <>
            <h3 id="block-dialog-title" className={cn(DIALOG_TITLE, 'mb-4')}>Nuevo bloqueo por mantenimiento</h3>
            <p className="mb-8 text-base leading-relaxed text-paper/85">Mientras dure, esos turnos no se pueden reservar.</p>

            <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="flex flex-col gap-6">
              <TypeField label="Qué se bloquea" value={type} onChange={setType} />

              <div role="group" aria-label="Cuánto se bloquea">
                <span className={LABEL}>Cuánto se bloquea</span>
                <div className="flex gap-2">
                  <button type="button" aria-pressed={scope === 'one'} onClick={() => setScope('one')} className={cn(choiceClass(scope === 'one'), 'flex-1')}>
                    Uno solo
                  </button>
                  <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')} className={cn(choiceClass(scope === 'all'), 'flex-1')}>
                    Todos
                  </button>
                </div>
                {scope === 'one' && <p className={cn(MONO, 'mt-2 text-concrete')}>Aclará en el motivo cuál es.</p>}
              </div>

              <div role="group" aria-label="Turnos" className="flex gap-2">
                <button type="button" aria-pressed={wholeDay} onClick={() => setWholeDay(true)} className={cn(choiceClass(wholeDay), 'flex-1')}>
                  Todo el día
                </button>
                <button type="button" aria-pressed={!wholeDay} onClick={() => setWholeDay(false)} className={cn(choiceClass(!wholeDay), 'flex-1')}>
                  Un horario
                </button>
              </div>

              {!wholeDay && <TimeField type={type} times={times} />}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="block-start" className={LABEL}>Desde</label>
                  <input id="block-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className={FIELD} />
                </div>
                <div>
                  <label htmlFor="block-end" className={LABEL}>Hasta</label>
                  <input id="block-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className={FIELD} />
                </div>
              </div>

              <div>
                <label htmlFor="block-reason" className={LABEL}>Motivo</label>
                <input id="block-reason" type="text" placeholder="Ej. Cambio de red en la cancha 2" value={reason} onChange={(e) => setReason(e.target.value)} required className={FIELD} />
              </div>

              {mutation.error && <p role="alert" className={ERROR_TEXT}>{mutation.error.message}</p>}

              <div className="mt-2 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
                <button type="submit" disabled={!type || (!wholeDay && !chosen) || !startDate || !endDate || !reason || mutation.isPending}
                  className={BTN_PRIMARY}
                >
                  {mutation.isPending ? 'Guardando...' : 'Crear bloqueo'}
                </button>
              </div>
            </form>
          </>
        )}
      </DialogPanel>
    </ModalPortal>
  );
}
