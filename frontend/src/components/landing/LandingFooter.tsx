import { ArrowUpRight } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { FOOTER } from './content';
import { CONTAINER } from './ui';

const ARROW = 'transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5';

/** Full logo, where and when, and two actions. */
export function LandingFooter() {
  return (
    <footer id="ubicacion" className="scroll-mt-16 bg-black pb-8 pt-10 text-paper md:pt-12">
      <div
        className={cn(
          CONTAINER,
          'grid items-center gap-x-[clamp(2.5rem,8vw,8.75rem)] gap-y-10 md:grid-cols-[auto_minmax(0,1fr)]',
        )}
      >
        {/* The file has empty space around the drawing: the margin lines it up with the text. */}
        <img
          src="/brand/club-h1-dark.svg"
          alt="Club H1, Fray M. Esquiú"
          width={835}
          height={666}
          className="-ml-[22px] h-auto w-[220px] md:-ml-[26px] md:w-[clamp(230px,23vw,330px)]"
        />
        <div>
          <p className="font-title text-[clamp(1.75rem,2.5vw,2.375rem)] font-light leading-tight tracking-[-0.01em]">
            {FOOTER.address}
            <span className="block text-concrete">{FOOTER.hours}</span>
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3.5 md:mt-9">
            <a
              href={FOOTER.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: 'court' }), 'h-[54px] gap-3.5 px-7')}
            >
              {FOOTER.whatsappLabel}
              <ArrowUpRight size={18} className={ARROW} />
            </a>
            <a
              href={FOOTER.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: 'line' }), 'h-11 gap-2 px-0 text-base text-paper')}
            >
              {FOOTER.mapsLabel}
              <ArrowUpRight size={18} className={ARROW} />
            </a>
          </div>
        </div>
        <p className="mt-5 text-sm text-concrete md:col-span-2 md:mt-10">{FOOTER.credit}</p>
      </div>
    </footer>
  );
}
