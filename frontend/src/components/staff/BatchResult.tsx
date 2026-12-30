import { DIALOG_TITLE, BTN_PRIMARY } from './styles';
import { shortDates } from '@/lib/batches';
import { cn } from '@/lib/utils';

/** What a weekly booking or a block got, and on which dates it did not. */
export function BatchResult({ titleId, title, done, skippedText, skippedDates, onClose }: {
  titleId: string;
  title: string;
  done: string;
  skippedText: string;
  skippedDates: string[];
  onClose: () => void;
}) {
  return (
    <>
      <h3 id={titleId} className={cn(DIALOG_TITLE, 'mb-6')}>{title}</h3>
      <p className="text-base leading-relaxed text-paper/85">{done}</p>
      {skippedDates.length > 0 && (
        <p className="mt-3 text-base leading-relaxed text-light">
          {skippedText} {shortDates(skippedDates)}.
        </p>
      )}
      <button type="button" onClick={onClose} className={cn(BTN_PRIMARY, 'mt-8 w-full')}>Listo</button>
    </>
  );
}
