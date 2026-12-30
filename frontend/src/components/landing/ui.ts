/** Shared motion + layout constants for the landing. */
export const EASE = [0.22, 1, 0.36, 1] as const;
export const VIEWPORT = { once: true, amount: 0.2 } as const;

/** Page gutter + max width. */
export const CONTAINER = 'mx-auto w-full max-w-[1440px] px-6 md:px-10 lg:px-16';
/** 12-column grid used by every section. */
export const GRID = 'grid grid-cols-12 gap-x-6';
/** Vertical rhythm of a section. */
export const SECTION_Y = 'py-20 md:py-32 lg:py-40';
/** Page title: Outfit Light. */
export const PAGE_TITLE =
  'font-title text-[clamp(2.75rem,5.6vw,5.75rem)] font-light leading-none tracking-[-0.02em] text-balance';
/** Section title: Outfit Light, never under 28px. */
export const SECTION_TITLE =
  'font-title text-[clamp(1.75rem,3.4vw,2.5rem)] font-light leading-[1.15] tracking-[-0.01em] text-balance';
/** Subtitle, card or dialog title: Outfit Regular. */
export const SUBTITLE = 'font-title text-2xl font-normal leading-tight';
/** Labels and data (dates, times, prices): same-width figures. */
export const MONO = 'text-sm leading-normal tabular-nums';
