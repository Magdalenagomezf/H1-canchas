import { cn } from '@/lib/utils';
import { LightLine } from './LightLine';
import { MONO } from './ui';

type Tone = 'dark' | 'light';

const NUMBER: Record<Tone, string> = { dark: 'text-paper', light: 'text-night' };
const SLASH: Record<Tone, string> = { dark: 'text-bar', light: 'text-bar' };
const LABEL: Record<Tone, string> = { dark: 'text-concrete', light: 'text-graphite' };

/** Building-signage style label: light line + "01/" in Outfit Light + small text. */
export function SectionLabel({
  number,
  label,
  tone = 'dark',
  className,
}: {
  number: string;
  label: string;
  /** `dark` = on a dark surface, `light` = on white. */
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn('flex items-baseline gap-4', className)}>
      {/* Only on dark surfaces: the white line disappears on white. */}
      {tone !== 'light' && <LightLine className="w-8 shrink-0 self-center md:w-12" delay={0.1} />}
      <span className={cn('font-title text-[clamp(1.75rem,2.4vw,2.25rem)] font-light leading-none', NUMBER[tone])}>
        {number}
        <span className={SLASH[tone]}>/</span>
      </span>
      <span className={cn(MONO, LABEL[tone])}>{label}</span>
    </div>
  );
}
