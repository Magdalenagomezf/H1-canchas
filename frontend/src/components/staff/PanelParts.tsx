import type { ReactNode } from 'react';
import { BTN_LINE, ERROR_TEXT } from './styles';

/** Title of a section of the panel, with what can be done in it on the right. */
export function PanelHeader({ title, section, children }: {
  title: string;
  /** Said before the title to screen readers, when the title alone does not tell where they are. */
  section?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 md:mb-10">
      <h1 className="font-title text-[clamp(2rem,3.6vw,3.25rem)] font-light leading-[1.1] tracking-[-0.015em]">
        {section && <span className="sr-only">{section}, </span>}
        {title}
      </h1>
      {children && <div className="flex flex-wrap items-center gap-x-7 gap-y-3">{children}</div>}
    </div>
  );
}

export function PanelLoading({ label }: { label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-20 animate-pulse bg-graphite motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export function PanelFailed({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className={ERROR_TEXT}>{text}</p>
      <button type="button" onClick={retry} className={BTN_LINE}>Probar de nuevo</button>
    </div>
  );
}
