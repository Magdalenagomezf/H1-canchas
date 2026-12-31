import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** An image on the left, always in sight, and the content next to it. One above the other on a phone. */
export function SplitMain({
  media,
  heading,
  mediaClassName = 'h-[32svh] min-h-[230px]',
  children,
}: {
  media: ReactNode;
  /** Title and whatever goes with it, over the image. */
  heading: ReactNode;
  /** How tall the image is on a phone. */
  mediaClassName?: string;
  children: ReactNode;
}) {
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,clamp(500px,44vw,680px))]">
      <div className={cn('relative overflow-hidden lg:sticky lg:top-0 lg:h-[100svh]', mediaClassName)}>
        {media}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/60" />
        {/* The image melts into the panel instead of ending in a line */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/5 bg-gradient-to-l from-black to-transparent max-lg:hidden" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-6 pb-3 md:px-10 lg:px-16 lg:pb-10">
          {heading}
        </div>
      </div>
      {children}
    </main>
  );
}
