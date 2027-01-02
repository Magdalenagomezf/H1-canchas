import { buttonVariants } from '@/components/ui/button';
import { MONO, SUBTITLE } from '@/components/landing/ui';
import { cn } from '@/lib/utils';

export const FIELD =
  'w-full border-0 border-b border-paper/25 bg-transparent py-2.5 text-base text-paper [color-scheme:dark] placeholder:text-paper/40 outline-none transition-colors duration-300 focus:border-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper disabled:opacity-50 [&_option]:bg-night [&_option]:text-paper';
export const LABEL = cn(MONO, 'mb-1 block text-concrete');
export const BTN_PRIMARY = cn(buttonVariants({ variant: 'court' }), 'h-11 justify-center px-6');
export const BTN_LINE = cn(buttonVariants({ variant: 'line' }), 'h-11 justify-center text-base text-paper');
export const BTN_LINE_MUTED = cn(BTN_LINE, 'text-concrete hover:text-paper');
export const ERROR_TEXT = 'text-red-300';
export const DIALOG_TITLE = SUBTITLE;
/** The two buttons at the end of a dialog or a form. */
export const DIALOG_ACTIONS = 'mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between';
/** A list of the panel: one line between rows. */
export const LIST = 'border-b border-paper/15 [&>li]:border-t [&>li]:border-paper/15';

export const choiceClass = (selected: boolean) =>
  cn(
    MONO,
    'min-h-11 border px-2 py-2 text-center outline-none transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper',
    selected
      ? 'border-bar bg-dusk font-semibold text-white'
      : 'border-paper/15 text-paper/85 hover:border-paper/40 hover:text-paper',
  );
