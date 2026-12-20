/**
 * A titled page section (eyebrow, big title, optional subtitle). Focusable (tabIndex -1) so a jump
 * can move keyboard focus to it. Used by the "See everything" view and by the share section.
 */

import type { ReactNode } from 'react';

export interface SectionProps {
  id: string;
  title: string;
  /** small caps line above the title */
  eyebrow?: string;
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Section({ id, title, eyebrow, subtitle, children, className = '' }: SectionProps) {
  const titleId = `${id}-title`;
  return (
    <section id={id} tabIndex={-1} aria-labelledby={titleId} className={`scroll-mt-20 py-10 focus:outline-none md:py-14 ${className}`}>
      <header className="mb-8 md:mb-10">
        {eyebrow && (
          <p className="mb-3 inline-block rounded-full bg-accent px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-bg">
            {eyebrow}
          </p>
        )}
        <h2 id={titleId} className="text-4xl font-black tracking-tight text-fg md:text-6xl">
          {title}
        </h2>
        {subtitle && <div className="mt-3 max-w-2xl text-lg text-muted">{subtitle}</div>}
      </header>
      {children}
    </section>
  );
}
