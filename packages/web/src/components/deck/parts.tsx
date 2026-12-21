/**
 * Building blocks every slide uses: staggered reveal, the eyebrow chip, the focusable heading and
 * the LinkedIn share link. All colours come from the slide's theme variables.
 */

import { motion, useReducedMotion } from 'motion/react';
import { COPY } from '../../lib/copy';
import { linkedInShareUrl } from '../../lib/linkedInShare';
import { ALL_HASH } from '../../lib/route';
import { POP, REVEAL } from './styles';
import type { CSSProperties, ReactNode } from 'react';

/** One staggered step inside a slide. Under reduced motion it renders in place. */
export function Reveal({
  children,
  className = '',
  as = 'div',
  pop = false,
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'p' | 'span';
  pop?: boolean;
}) {
  const reduce = useReducedMotion();
  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }
  const M = as === 'p' ? motion.p : as === 'span' ? motion.span : motion.div;
  return (
    <M variants={pop ? POP : REVEAL} className={className}>
      {children}
    </M>
  );
}

export function Eyebrow({ children, className = '', as = 'p' }: { children: ReactNode; className?: string; as?: 'p' | 'span' }) {
  const Tag = as;
  return (
    <Tag
      className={`inline-block max-w-full rounded-full bg-fg px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-bg sm:text-sm ${className}`}
    >
      {children}
    </Tag>
  );
}

/** The slide's heading: focus lands here when the slide changes. */
export function SlideHeading({ id, children, className = '' }: { id: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} data-slide-heading tabIndex={-1} className={`break-words focus:outline-none ${className}`}>
      {children}
    </h2>
  );
}

/** "Show me the damage": the small text link to See everything. */
export function SeeAllLink() {
  return (
    <a href={ALL_HASH} className="focus-ring inline-block rounded-sm py-1 text-sm font-bold text-muted underline underline-offset-4 hover:text-fg">
      {COPY.seeAll}
    </a>
  );
}

/** "Share on LinkedIn →": opens LinkedIn's composer in a new tab with `text`. A link, so it never moves the deck. */
export function LinkedInShareLink({ text, className, style, tabIndex }: { text: string; className: string; style?: CSSProperties; tabIndex?: number }) {
  return (
    <a
      href={linkedInShareUrl(text)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Share on LinkedIn (opens in new tab)"
      className={className}
      style={style}
      tabIndex={tabIndex}
    >
      Share on LinkedIn
      <span aria-hidden="true">→</span>
    </a>
  );
}
