import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { closeDay, getCashDay, recountClose } from '@/api/cashClose';
import { ModalPortal } from '@/components/ModalPortal';
import { SUBTITLE } from '@/components/landing/ui';
import { longDay } from '@/components/schedule/longDay';
import { useAuth } from '@/hooks/useAuth';
import {
  cashDifference, changedAfterClose, differenceText, expectedOf, METHOD_LABELS, parseCountedCash,
} from '@/lib/cashClose';
import { PART_LABELS, pesos } from '@/lib/collect';
import { argClock, TZ } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { CashDay } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import { DialogPanel } from './DialogPanel';
import { PanelFailed, PanelHeader, PanelLoading } from './PanelParts';
import { BTN_LINE, BTN_PRIMARY, DIALOG_ACTIONS, DIALOG_TITLE, ERROR_TEXT, FIELD, LABEL } from './styles';

const dayAndTime = (iso: string) =>
  `${new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: TZ })} a las ${argClock(iso)}`;

/** The money of a day and its close. */
export function CashPanel({ date, today, dateNav }: { date: string; today: string; dateNav: ReactNode }) {
  const { data: day, isPending, refetch } = useQuery({
    queryKey: ['cash-close', date],
    queryFn: () => getCashDay(date),
    enabled: date <= today,
  });

  return (
    <>
      <PanelHeader section="Caja" title={longDay(date)}>{dateNav}</PanelHeader>
      {date > today ? (
        <p className={SUBTITLE}>Este día todavía no llegó</p>
      ) : isPending ? (
        <PanelLoading label="Cargando la caja" />
      ) : !day ? (
        <PanelFailed text="No pudimos cargar la caja." retry={() => void refetch()} />
      ) : (
        // A new day starts with an empty form
        <div key={date} className="grid gap-x-16 gap-y-12 lg:grid-cols-2 xl:gap-x-24">
          <div className="flex min-w-0 flex-col gap-12">
            <Totals day={day} />
            {day.voids.length > 0 && <Voids day={day} />}
          </div>
          {day.close ? <ClosedDay date={date} day={day} close={day.close} /> : <CloseForm date={date} day={day} />}
        </div>
      )}
    </>
  );
}

function Totals({ day: { close, totals } }: { day: CashDay }) {
  return (
    <section aria-labelledby="cash-expected-title">
      <h2 id="cash-expected-title" className={cn(SUBTITLE, 'mb-4')}>
        {!close ? 'Lo que entró' : close.corrections.length > 0 ? 'Lo que entró, corregido' : 'Lo que entró al cerrar'}
      </h2>
      <dl className="border-b border-paper/15 tabular-nums">
        {totals.map((t) => (
          <div key={t.method} className="flex items-baseline justify-between gap-6 border-t border-paper/15 py-4">
            <dt>
              {METHOD_LABELS[t.method]}
              {!close && t.count > 0 && (
                <span className="ml-3 text-concrete">{t.count} {t.count === 1 ? 'cobro' : 'cobros'}</span>
              )}
            </dt>
            <dd className="text-lg font-semibold">{pesos(close ? expectedOf(close, t.method) : t.total)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Voids({ day }: { day: CashDay }) {
  return (
    <section aria-labelledby="cash-voids-title">
      <h2 id="cash-voids-title" className={SUBTITLE}>Cobros anulados</h2>
      <p className="mt-2 mb-5 text-concrete">Ya no cuentan en lo que entró.</p>
      <ol className="flex flex-col gap-5">
        {day.voids.map((v, i) => (
          <li key={i} className="leading-relaxed">
            <p>
              {PART_LABELS[v.kind]} de la reserva #{v.booking_id}
              {v.customer_name && `, ${v.customer_name}`}: {pesos(v.amount)} en {METHOD_LABELS[v.method].toLowerCase()}
            </p>
            <p className="text-paper/85">Motivo: {v.reason}</p>
            <p className="text-concrete">Anuló: {v.voided_by_name}, {dayAndTime(v.voided_at)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What the drawer should have, what it has and the difference. */
function CashCheck({ expected, counted, difference }: { expected: number; counted: number; difference: number }) {
  return (
    <dl className="mt-5 flex flex-col gap-2 tabular-nums">
      <div className="flex justify-between gap-6 text-concrete">
        <dt>Efectivo esperado</dt><dd>{pesos(expected)}</dd>
      </div>
      <div className="flex justify-between gap-6 text-concrete">
        <dt>Efectivo contado</dt><dd>{pesos(counted)}</dd>
      </div>
      <div className={cn('flex justify-between gap-6 border-t border-paper/15 pt-3 font-semibold', difference < 0 ? 'text-red-300' : 'text-paper')}>
        <dt>Diferencia</dt><dd>{differenceText(difference, pesos)}</dd>
      </div>
    </dl>
  );
}

function ClosedDay({ date, day, close }: { date: string; day: CashDay; close: NonNullable<CashDay['close']> }) {
  const isAdmin = useAuth().user?.role === 'admin';
  const [recounting, setRecounting] = useState(false);
  const changed = changedAfterClose(day.totals, close);

  return (
    <section aria-labelledby="cash-closed-title" className="self-start bg-graphite p-6 md:p-8">
      <h2 id="cash-closed-title" className={SUBTITLE}>Día cerrado</h2>
      <p className="mt-2 text-concrete">Por {close.closed_by_name}, a las {argClock(close.closed_at)}</p>
      <CashCheck expected={close.expected_cash} counted={close.counted_cash} difference={close.cash_difference} />
      {close.notes && <p className="mt-6 break-words leading-relaxed text-paper/85">{close.notes}</p>}
      {changed.length > 0 && (
        <p role="status" className={cn(ERROR_TEXT, 'mt-6')}>
          Después del cierre cambiaron cobros en {changed.map((m) => METHOD_LABELS[m]).join(', ')}.{' '}
          {isAdmin ? 'Corregí el cierre para sumarlos.' : 'Avisale al admin.'}
        </p>
      )}

      {close.corrections.length > 0 && (
        <div className="mt-8 border-t border-paper/15 pt-6">
          <h3 className="font-semibold">Correcciones</h3>
          <ol className="mt-4 flex flex-col gap-5">
            {close.corrections.map((c, i) => (
              <li key={i} className="leading-relaxed">
                <p>{c.detail}</p>
                <p className="text-paper/85">Motivo: {c.reason}</p>
                <p className="text-concrete">{c.corrected_by_name}, {dayAndTime(c.corrected_at)}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {isAdmin && (
        <button type="button" onClick={() => setRecounting(true)} className={cn(BTN_LINE, 'mt-6')}>Corregir cierre</button>
      )}
      <AnimatePresence>
        {recounting && <RecountDialog date={date} counted={close.counted_cash} onClose={() => setRecounting(false)} />}
      </AnimatePresence>
    </section>
  );
}

function CloseForm({ date, day }: { date: string; day: CashDay }) {
  const queryClient = useQueryClient();
  const [counted, setCounted] = useState('');
  const [notes, setNotes] = useState('');
  const [confirming, setConfirming] = useState(false);
  const countedCash = parseCountedCash(counted);
  const isWrong = counted !== '' && countedCash === null;
  const expectedCash = day.totals.find((t) => t.method === 'efectivo')?.total ?? 0;

  const mutation = useMutation({
    mutationFn: () => closeDay(date, countedCash ?? 0, notes.trim()),
    onSuccess: (closed) => queryClient.setQueryData(['cash-close', date], closed),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['cash-close', date] }),
  });

  return (
    <section aria-labelledby="cash-close-form-title">
      <h2 id="cash-close-form-title" className={SUBTITLE}>Cerrar el día</h2>
      <p className="mt-2 mb-7 text-concrete">Contá solo el efectivo de la caja.</p>
      <label htmlFor="counted-cash" className={LABEL}>Efectivo contado en la caja</label>
      <input
        id="counted-cash"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="Ej: 45.000"
        value={counted}
        onChange={(e) => setCounted(e.target.value)}
        aria-invalid={isWrong}
        aria-describedby="counted-cash-help"
        className={FIELD}
      />
      <p id="counted-cash-help" className={cn('mt-2 tabular-nums', isWrong ? ERROR_TEXT : 'text-concrete')}>
        {isWrong
          ? 'Escribí un monto, por ejemplo 45.000 o 45.000,50'
          : countedCash !== null
            ? differenceText(cashDifference(countedCash, expectedCash), pesos)
            : `Esperado: ${pesos(expectedCash)}`}
      </p>

      <label htmlFor="close-notes" className={cn(LABEL, 'mt-7')}>Nota (opcional)</label>
      <textarea
        id="close-notes"
        rows={2}
        maxLength={500}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Por ejemplo, por qué falta plata"
        className={cn(FIELD, 'resize-none')}
      />

      <button
        type="button"
        onClick={() => { mutation.reset(); setConfirming(true); }}
        disabled={countedCash === null}
        className={cn(BTN_PRIMARY, 'mt-7 max-sm:w-full')}
      >
        Cerrar el día
      </button>

      <AnimatePresence>
        {confirming && countedCash !== null && (
          <ConfirmDialog
            title="¿Cerrar el día?"
            confirm="Sí, cerrar"
            pending="Cerrando..."
            action={{ run: () => mutation.mutate(), isPending: mutation.isPending, error: mutation.error }}
            onClose={() => setConfirming(false)}
          >
            <p>{longDay(date)}</p>
            <CashCheck expected={expectedCash} counted={countedCash} difference={cashDifference(countedCash, expectedCash)} />
            <p className="mt-6">Una vez cerrado no se puede cambiar. Si algo quedó mal, avisale al admin.</p>
          </ConfirmDialog>
        )}
      </AnimatePresence>
    </section>
  );
}

/** Admin correction of a closed day: recount the cash and refresh the expected amounts. */
function RecountDialog({ date, counted, onClose }: { date: string; counted: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState(String(counted).replace('.', ','));
  const [reason, setReason] = useState('');
  const countedCash = parseCountedCash(text);

  const mutation = useMutation({
    mutationFn: () => recountClose(date, countedCash ?? 0, reason.trim()),
    onSuccess: (day) => {
      queryClient.setQueryData(['cash-close', date], day);
      onClose();
    },
  });

  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy="recount-title">
        <h3 id="recount-title" className={DIALOG_TITLE}>Corregir cierre</h3>
        <p className="mt-4 leading-relaxed text-paper/85">
          {longDay(date)}. Lo esperado se vuelve a calcular con los cobros de ese día, incluidos los que entraron después
          del cierre.
        </p>

        <label htmlFor="recount-cash" className={cn(LABEL, 'mt-7')}>Efectivo contado en la caja</label>
        <input
          id="recount-cash"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={countedCash === null}
          className={FIELD}
        />

        <label htmlFor="recount-reason" className={cn(LABEL, 'mt-7')}>Motivo de la corrección</label>
        <textarea
          id="recount-reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Por ejemplo, se recontó la caja"
          className={cn(FIELD, 'resize-none')}
        />

        {mutation.error && <p role="alert" className={cn(ERROR_TEXT, 'mt-4')}>{mutation.error.message}</p>}

        <div className={DIALOG_ACTIONS}>
          <button type="button" onClick={onClose} className={BTN_LINE}>Volver</button>
          <button
            type="button"
            onClick={() => mutation.mutate()}
            disabled={countedCash === null || !reason.trim() || mutation.isPending}
            className={BTN_PRIMARY}
          >
            {mutation.isPending ? 'Guardando...' : 'Guardar corrección'}
          </button>
        </div>
      </DialogPanel>
    </ModalPortal>
  );
}
