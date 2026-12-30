import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClubScene } from '@/components/scene/ClubScene';
import type { SceneType } from '@/components/scene/sceneTypes';
import { buttonVariants } from '@/components/ui/button';
import { slugOfType } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { HERO_OPTIONS, HERO_TITLE } from './content';
import { Opening } from './Opening';
import { CONTAINER, PAGE_TITLE } from './ui';

/** The club at night. Choosing a type of space takes the camera there and shows the way to its times. */
export function ClubHero() {
  const [chosen, setChosen] = useState<SceneType | null>(null);
  const [hovered, setHovered] = useState<SceneType | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setChosen(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <section
      aria-label="Inicio"
      className="on-dark relative flex h-[100svh] min-h-[600px] flex-col justify-end overflow-hidden bg-night text-paper"
    >
      <ClubScene chosen={chosen} hovered={hovered} onPick={setChosen} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 to-transparent" />
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-[height] duration-700 ease-arch motion-reduce:transition-none',
          chosen ? 'h-[46%]' : 'h-[34%]',
        )}
      />

      <div className={cn(CONTAINER, 'pointer-events-none relative pb-4 md:pb-8')}>
        <h1
          className={cn(
            PAGE_TITLE,
            'transition-[opacity,translate] duration-500 ease-arch motion-reduce:transition-none',
            chosen && 'translate-y-6 opacity-0',
          )}
        >
          {HERO_TITLE}
        </h1>
        <div role="group" aria-label="Elegí qué reservar" className="mt-5 flex flex-col md:mt-8 md:flex-row md:gap-8">
          {HERO_OPTIONS.map((option) => (
            <Option
              key={option.type}
              {...option}
              isChosen={chosen === option.type}
              isDimmed={chosen !== null && chosen !== option.type}
              onChoose={() => setChosen(chosen === option.type ? null : option.type)}
              onHover={(on) => setHovered(on ? option.type : null)}
            />
          ))}
        </div>
      </div>
      <Opening />
    </section>
  );
}

interface OptionProps {
  type: SceneType;
  label: string;
  note?: string;
  isChosen: boolean;
  isDimmed: boolean;
  onChoose: () => void;
  onHover: (on: boolean) => void;
}

/** The chosen one opens, its line lights up and the way to its times appears. */
function Option({ type, label, note, isChosen, isDimmed, onChoose, onHover }: OptionProps) {
  return (
    <div
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') onHover(true); }}
      onPointerLeave={() => onHover(false)}
      className={cn(
        'group/option pointer-events-auto relative border-t border-white/35 transition-[height,flex-grow] duration-700 ease-arch motion-reduce:transition-none md:h-32 md:basis-0',
        isChosen ? 'h-[150px] md:grow-[2.3]' : 'h-[78px] md:grow',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'light-line absolute inset-x-0 -top-px h-[2px] origin-left transition-transform duration-700 ease-arch motion-reduce:transition-none',
          isChosen ? 'scale-x-100' : 'scale-x-0 group-hover/option:scale-x-[0.16]',
        )}
      />
      <button
        type="button"
        aria-pressed={isChosen}
        onClick={onChoose}
        className={cn(
          'absolute inset-0 flex w-full flex-col items-start pt-3 text-left transition-colors duration-300 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white md:pt-4',
          isChosen ? 'text-white' : isDimmed ? 'text-concrete' : 'text-[#c3cce0]',
        )}
      >
        <span className="font-title text-[1.875rem] font-light leading-[1.05] tracking-[-0.02em] md:text-[clamp(1.875rem,3vw,2.875rem)]">
          {label}
        </span>
        {note && <span className="mt-1 text-base md:mt-1.5">{note}</span>}
      </button>
      <Link
        to={`/canchas/${slugOfType(type)}`}
        className={cn(
          buttonVariants({ variant: 'line' }),
          'absolute bottom-2 left-0 h-11 text-lg transition-[opacity,translate,visibility] duration-500 ease-arch motion-reduce:transition-none md:bottom-auto md:left-auto md:right-0 md:top-4',
          isChosen ? 'visible opacity-100 delay-200' : 'invisible translate-x-6 opacity-0',
        )}
      >
        Ver disponibilidad
      </Link>
    </div>
  );
}
