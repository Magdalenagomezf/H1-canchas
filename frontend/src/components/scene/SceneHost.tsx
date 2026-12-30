import type { RefObject } from 'react';
import { cn } from '@/lib/utils';

/** Where a scene is drawn. It appears softly once it is ready. */
export function SceneHost({ hostRef, status }: { hostRef: RefObject<HTMLDivElement | null>; status: string }) {
  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-scene={status}
      className={cn(
        'absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none',
        status === 'ready' ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}
