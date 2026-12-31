import { useRef } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { STEPS } from './content';
import { FadeIn } from './Reveal';
import { CONTAINER, EASE, SECTION_TITLE, SECTION_Y, VIEWPORT } from './ui';

/** Three steps side by side, on phones too, joined by a light line that draws itself. */
export function HowToBook() {
  const reduce = useReducedMotion();
  const stepsRef = useRef<HTMLDivElement>(null);
  // Observe the unscaled wrapper, never the drawn line.
  const show = useInView(stepsRef, VIEWPORT);

  return (
    <section aria-labelledby="how-title" className={cn('bg-black text-paper', SECTION_Y)}>
      <div className={CONTAINER}>
        <h2 id="how-title" className={SECTION_TITLE}>Cómo reservar</h2>

        <div ref={stepsRef} className="relative mt-10 md:mt-16">
          <motion.div
            aria-hidden="true"
            className="light-line absolute inset-x-0 top-0 h-[2px] origin-left"
            initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
            animate={show ? (reduce ? { opacity: 1 } : { scaleX: 1 }) : undefined}
            transition={{ duration: reduce ? 0.4 : 1.2, ease: EASE, delay: 0.15 }}
          />
          <ol className="grid grid-cols-3 gap-x-3 pt-[26px] md:gap-x-[clamp(1.5rem,4vw,4rem)] md:pt-14">
            {STEPS.map((step, i) => (
              <li key={step.number}>
                <FadeIn delay={i * 0.12}>
                  <span
                    aria-hidden="true"
                    className="block font-title text-[44px] font-light leading-[0.9] tracking-[-0.03em] md:text-[clamp(3.75rem,7.4vw,7rem)]"
                  >
                    {step.number}
                    <span className="text-bar">/</span>
                  </span>
                  <h3 className="mt-4 font-title text-base font-normal leading-tight md:mt-6 md:text-2xl">{step.title}</h3>
                  <p className="mt-2 max-w-[32ch] text-[13px] leading-[1.45] text-concrete md:text-base">{step.text}</p>
                </FadeIn>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
