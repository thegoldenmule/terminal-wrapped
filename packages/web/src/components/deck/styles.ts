/** Shared class strings and motion variants for slides. */

import type { Variants } from 'motion/react';

export const REVEAL: Variants = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 26 } },
};

export const POP: Variants = {
  hidden: { opacity: 0, scale: 0.6, rotate: -6 },
  show: { opacity: 1, scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 320, damping: 18 } },
};

export const BUTTON =
  'focus-ring inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-black transition-transform active:scale-95';
export const PRIMARY = `${BUTTON} bg-fg text-bg hover:scale-[1.03]`;
export const SECONDARY = `${BUTTON} border-2 border-fg text-fg hover:bg-fg hover:text-bg`;

/** Big display sizes, fluid in both directions so nothing overflows at 390px or on a short window. */
export const HUGE = 'font-black leading-[0.85] tracking-tighter text-[clamp(4rem,min(22vw,21vh),11rem)]';
export const DISPLAY = 'font-black leading-[0.95] tracking-tight text-[clamp(2.2rem,min(8vw,9vh),5rem)]';
export const TITLE = 'font-black leading-[1.02] tracking-tight text-[clamp(1.8rem,min(6vw,6.5vh),3.5rem)]';
export const LEAD = 'text-xl font-semibold leading-snug sm:text-2xl';
