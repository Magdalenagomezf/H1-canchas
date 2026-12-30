import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { CLUB_FEATURES, PLACE_IMAGES, PLACE_SLIDE_MS, PLACE_STATEMENT } from './content';
import { FadeIn } from './Reveal';
import { CONTAINER, EASE, GRID, SECTION_Y, VIEWPORT } from './ui';

/**
 * Photos that push each other sideways, inside a frame that reveals bottom-up once.
 * They stop off screen, on a hidden tab, under the mouse and with reduced motion.
 */
function PlaceSlideshow({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  // Observe the unclipped frame: a fully clipped target never reports as intersecting.
  const revealed = useInView(frameRef, VIEWPORT);
  const onScreen = useInView(frameRef, { amount: 0.3 });
  const [hovered, setHovered] = useState(false);
  const [index, setIndex] = useState(0);

  // Warm the cache once the frame is near, so the first swaps don't flash the empty frame
  useEffect(() => {
    if (!onScreen) return;
    PLACE_IMAGES.forEach(({ src }) => {
      new Image().src = src;
    });
  }, [onScreen]);

  useEffect(() => {
    if (reduce || !onScreen || hovered) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % PLACE_IMAGES.length);
    }, PLACE_SLIDE_MS);
    return () => window.clearInterval(id);
  }, [reduce, onScreen, hovered]);

  const image = PLACE_IMAGES[index];
  const hidden = reduce ? { opacity: 0 } : { clipPath: 'inset(100% 0 0 0)' };
  const shown = reduce ? { opacity: 1 } : { clipPath: 'inset(0% 0 0 0)' };

  return (
    <div
      ref={frameRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn('relative overflow-hidden bg-[#dfe3ec]', className)}
    >
      <motion.div
        className="absolute inset-0"
        initial={hidden}
        animate={revealed ? shown : hidden}
        transition={{ duration: 0.8, ease: EASE }}
      >
        <AnimatePresence initial={false}>
          <motion.img
            key={image.src}
            src={image.src}
            alt={image.alt}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.9, ease: [0.65, 0, 0.2, 1] }}
          />
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/** The only light section: one statement, the photos and what the club has. */
export function Place() {
  return (
    <section id="paseo" aria-labelledby="paseo-title" className={cn('scroll-mt-14 bg-paper text-night', SECTION_Y)}>
      <div className={CONTAINER}>
        <div className={cn(GRID, 'items-center gap-y-10')}>
          <FadeIn className="col-span-12 lg:col-span-5 lg:pr-8">
            <h2 id="paseo-title" className="font-title text-[clamp(1.5rem,2.1vw,1.875rem)] font-normal leading-tight text-[#1B2E5A]">
              Paseo H1
            </h2>
            <p className="mt-[18px] font-title text-[clamp(1.75rem,3.3vw,3.125rem)] font-light leading-[1.14] tracking-[-0.015em] text-balance">
              {PLACE_STATEMENT}
            </p>
          </FadeIn>
          <PlaceSlideshow className="col-span-12 aspect-[16/10] lg:col-span-7" />
        </div>

        <FadeIn className="mt-6 md:mt-9">
          <ul className="grid grid-cols-[repeat(4,auto)] justify-between gap-3 font-title text-[clamp(0.78rem,3.8vw,1.1875rem)] leading-tight md:gap-x-7 md:text-[clamp(1.1875rem,1.75vw,1.625rem)]">
            {CLUB_FEATURES.map((feature) => (
              <li key={feature} className="min-w-min">{feature}</li>
            ))}
          </ul>
        </FadeIn>
      </div>
    </section>
  );
}
