/**
 * One full-screen slide: the theme's colour, a decorative colour block, and a vertically
 * scrolling content column (short content is centred, long content scrolls inside the slide).
 *
 * Entering: a circular wipe from the side the user moved towards, then the content staggers in.
 * Leaving: the slide stays put underneath until the wipe covers it, then unmounts (inert meanwhile).
 * Reduced motion: no wipe, no stagger, no shape animation; the change is instant.
 *
 * The last slide also draws every slide as an image (share/stage.ts), always in its reduced-motion
 * state. Buttons are left out of those; give anything else that only makes sense live `live-only`.
 */

import { motion, useIsPresent, useReducedMotion, type Variants } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';
import { themeVars, type ThemeName } from '../../lib/palette';

export interface SlideFrameProps {
  slideKey: string;
  theme: ThemeName;
  headingId: string;
  /** 0-based, picks the colour-block layout */
  index: number;
  /** +1 forward, -1 back */
  dir: number;
  /** wide content (share, offense list) */
  wide?: boolean;
  children: ReactNode;
}

const WIPE_S = 0.55;

const frame: Variants = {
  enter: (dir: number) => ({ clipPath: `circle(0% at ${dir < 0 ? '8%' : '92%'} 50%)`, zIndex: 2 }),
  center: { clipPath: 'circle(150% at 50% 50%)', zIndex: 2, transition: { duration: WIPE_S, ease: [0.65, 0, 0.35, 1] } },
  exit: { zIndex: 1, transition: { duration: WIPE_S } },
};

const content: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.2 } },
};

/** [position and size, look]: the look sits on an inner element so its rotation survives the entry animation. */
const SHAPES: [string, string][] = [
  ['-right-[22vmin] -top-[22vmin] h-[72vmin] w-[72vmin]', 'rounded-full bg-shape'],
  ['-bottom-[26vmin] -left-[18vmin] h-[66vmin] w-[66vmin]', 'rotate-12 rounded-[14%] bg-shape'],
  ['-right-[28vmin] -bottom-[28vmin] h-[80vmin] w-[80vmin]', 'rounded-full border-[8vmin] border-shape'],
  ['-left-[10%] top-[68%] h-[20vmin] w-[130%]', '-rotate-6 bg-shape'],
  ['-left-[24vmin] -top-[24vmin] h-[60vmin] w-[60vmin]', 'rounded-full border-[7vmin] border-shape'],
  ['-right-[12vmin] top-[18%] h-[46vmin] w-[46vmin]', 'rotate-45 rounded-[18%] bg-shape'],
];

export function SlideFrame({ slideKey, theme, headingId, index, dir, wide = false, children }: SlideFrameProps) {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const [place, look] = SHAPES[index % SHAPES.length];
  return (
    <motion.section
      data-slide={slideKey}
      aria-labelledby={headingId}
      inert={!present}
      custom={dir}
      variants={reduce ? undefined : frame}
      initial={reduce ? false : 'enter'}
      animate="center"
      exit={reduce ? undefined : 'exit'}
      style={themeVars(theme) as CSSProperties}
      // clip, not hidden: a hidden box can still be scrolled sideways, by focus landing in it
      className="absolute inset-0 overflow-clip bg-bg text-fg"
    >
      <motion.div
        aria-hidden="true"
        className={`pointer-events-none absolute ${place}`}
        initial={reduce ? false : { scale: 0.4, rotate: -25, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 70, damping: 16, delay: 0.15 }}
      >
        <div className={`h-full w-full ${look}`} />
      </motion.div>
      <div className="slide-scroll relative h-full overflow-y-auto overflow-x-hidden overscroll-contain">
        <motion.div
          variants={content}
          initial={reduce ? false : 'hidden'}
          animate="show"
          className={`slide-column mx-auto flex min-h-full w-full flex-col justify-center px-6 pb-[4.5rem] pt-20 sm:px-10 sm:pb-24 sm:pt-24 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}
        >
          {children}
        </motion.div>
      </div>
    </motion.section>
  );
}
