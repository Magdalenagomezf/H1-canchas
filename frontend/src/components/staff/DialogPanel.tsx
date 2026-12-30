import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { LightLine } from '@/components/landing/LightLine';
import { cn } from '@/lib/utils';

/** Centered square night panel. Lives inside ModalPortal, so it re-scopes the landing tokens. */
export function DialogPanel({
  onClose,
  labelledBy,
  wide = false,
  children,
}: {
  onClose: () => void;
  labelledBy: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="landing on-dark">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 bg-night/80"
        onClick={onClose}
      />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22 }}
          className={cn(
            'pointer-events-auto relative max-h-[90svh] w-full overflow-y-auto border border-paper/10 bg-graphite p-6 text-paper sm:p-8',
            wide ? 'sm:w-[480px]' : 'sm:w-[420px]',
          )}
        >
          <LightLine className="absolute inset-x-0 top-0" delay={0.1} />
          {children}
        </motion.div>
      </div>
    </div>
  );
}
