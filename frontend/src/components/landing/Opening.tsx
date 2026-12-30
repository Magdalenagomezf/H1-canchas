import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

/** Only the first time the home page opens, not every time someone comes back to it. */
let hasPlayed = false;

/** A line of light crosses the dark screen and opens it in two. */
export function Opening() {
  const reduce = useReducedMotion();
  const [isOver, setIsOver] = useState(hasPlayed);
  if (isOver || reduce) return null;

  const open = { duration: 0.95, delay: 0.35, ease: [0.76, 0, 0.24, 1] as const };
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <motion.div className="absolute inset-x-0 top-0 h-[50.2%] bg-black" initial={{ y: 0 }} animate={{ y: '-101%' }} transition={open} />
      <motion.div
        className="absolute inset-x-0 bottom-0 h-[50.2%] bg-black"
        initial={{ y: 0 }}
        animate={{ y: '101%' }}
        transition={open}
        onAnimationComplete={() => { hasPlayed = true; setIsOver(true); }}
      />
      <motion.div
        className="light-line absolute inset-x-0 top-1/2 -mt-px h-[3px]"
        initial={{ scaleX: 0, opacity: 1 }}
        animate={{ scaleX: 1, opacity: 0 }}
        transition={{ scaleX: { duration: 0.6, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.6, delay: 0.55 } }}
      />
    </div>
  );
}
