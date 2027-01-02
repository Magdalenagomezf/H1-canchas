import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { cancelBatch, getBatches } from '@/api/bookings';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { SUBTITLE } from '@/components/landing/ui';
import { batchDays, batchTime } from '@/lib/batches';
import { cn } from '@/lib/utils';
import type { BookingBatch } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import { MaintenanceBlockDialog } from './MaintenanceBlockDialog';
import { PanelFailed, PanelHeader, PanelLoading } from './PanelParts';
import { RecurringBookingDialog } from './RecurringBookingDialog';
import { BTN_LINE, BTN_PRIMARY, LIST } from './styles';

/** Weekly bookings and maintenance blocks. */
export function BatchesPanel({ defaultDate }: { defaultDate: string }) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState<'weekly' | 'block' | null>(null);
  const [target, setTarget] = useState<BookingBatch | null>(null);
  const { data: batches, isPending, refetch } = useQuery({ queryKey: ['batches'], queryFn: () => getBatches() });

  const cancel = useMutation({
    mutationFn: (id: number) => cancelBatch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['all-bookings'] });
      setTarget(null);
    },
  });
  const askToCancel = (batch: BookingBatch) => {
    cancel.reset();
    setTarget(batch);
  };

  const active = batches?.filter((b) => b.status === 'active') ?? [];
  const cancelled = batches?.filter((b) => b.status === 'cancelled') ?? [];

  return (
    <>
      <PanelHeader title="Turnos fijos y bloqueos">
        <button type="button" onClick={() => setCreating('block')} className={BTN_LINE}>Nuevo bloqueo</button>
        <button type="button" onClick={() => setCreating('weekly')} className={BTN_PRIMARY}>Nuevo turno fijo</button>
      </PanelHeader>

      {isPending ? (
        <PanelLoading label="Cargando turnos fijos" />
      ) : !batches ? (
        <PanelFailed text="No pudimos cargar los turnos fijos." retry={() => void refetch()} />
      ) : (
        <>
          {active.length > 0 ? (
            <ul className={LIST}>
              {active.map((b) => <BatchRow key={b.id} batch={b} onCancel={() => askToCancel(b)} />)}
            </ul>
          ) : (
            <p className={SUBTITLE}>Sin turnos fijos ni bloqueos activos</p>
          )}
          {cancelled.length > 0 && (
            <section aria-labelledby="batches-cancelled-title" className="mt-14">
              <h2 id="batches-cancelled-title" className={cn(SUBTITLE, 'mb-4')}>Cancelados</h2>
              <ul className={LIST}>
                {cancelled.map((b) => <BatchRow key={b.id} batch={b} />)}
              </ul>
            </section>
          )}
        </>
      )}

      <AnimatePresence>
        {target && (
          <ConfirmDialog
            key="cancel"
            title="¿Cancelar toda la serie?"
            confirm="Sí, cancelar todo"
            pending="Cancelando..."
            action={{ run: () => cancel.mutate(target.id), isPending: cancel.isPending, error: cancel.error }}
            onClose={() => setTarget(null)}
          >
            {SPACE_TYPE_LABEL[target.space.type]}, {batchTime(target)}: {target.reason}. Se cancelan las fechas de hoy en
            adelante. Las que ya pasaron quedan como historial.
          </ConfirmDialog>
        )}
        {creating === 'weekly' && <RecurringBookingDialog key="weekly" defaultDate={defaultDate} onClose={() => setCreating(null)} />}
        {creating === 'block' && <MaintenanceBlockDialog key="block" defaultDate={defaultDate} onClose={() => setCreating(null)} />}
      </AnimatePresence>
    </>
  );
}

function BatchRow({ batch, onCancel }: { batch: BookingBatch; onCancel?: () => void }) {
  const kind = batch.type === 'recurring_teacher' ? 'Turno fijo' : batch.all_spaces ? 'Bloqueo de todos' : 'Bloqueo';
  return (
    <li
      className={cn(
        'grid gap-x-6 gap-y-1.5 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1fr)_9rem] lg:items-center',
        !onCancel && 'text-paper/70',
      )}
    >
      <p className="min-w-0 break-words text-lg font-semibold leading-snug">{batch.reason}</p>
      <div className="tabular-nums">
        <p>{batchTime(batch)}</p>
        <p className="text-concrete">{batchDays(batch)}</p>
      </div>
      <p className="text-concrete">{kind}, {SPACE_TYPE_LABEL[batch.space.type]}</p>
      <div className="lg:text-right">
        {onCancel && <button type="button" onClick={onCancel} className={BTN_LINE}>Cancelar serie</button>}
      </div>
    </li>
  );
}
