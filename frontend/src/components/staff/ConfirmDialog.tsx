import { useId, type ReactNode } from 'react';
import { ModalPortal } from '@/components/ModalPortal';
import { DialogPanel } from './DialogPanel';
import { BTN_LINE, BTN_PRIMARY, DIALOG_ACTIONS, DIALOG_TITLE, ERROR_TEXT } from './styles';

/** Asks before doing something that cannot be undone. */
export function ConfirmDialog({ title, confirm, pending, action, onClose, children }: {
  title: string;
  /** The button that goes ahead, and what it says meanwhile. */
  confirm: string;
  pending: string;
  action: { run: () => void; isPending: boolean; error: Error | null };
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <ModalPortal>
      <DialogPanel onClose={onClose} labelledBy={titleId}>
        <h3 id={titleId} className={DIALOG_TITLE}>{title}</h3>
        <div className="mt-4 leading-relaxed text-paper/85">{children}</div>
        {action.error && <p role="alert" className={`${ERROR_TEXT} mt-4`}>{action.error.message}</p>}
        <div className={DIALOG_ACTIONS}>
          <button type="button" onClick={onClose} className={BTN_LINE}>Volver</button>
          <button type="button" onClick={action.run} disabled={action.isPending} className={BTN_PRIMARY}>
            {action.isPending ? pending : confirm}
          </button>
        </div>
      </DialogPanel>
    </ModalPortal>
  );
}
