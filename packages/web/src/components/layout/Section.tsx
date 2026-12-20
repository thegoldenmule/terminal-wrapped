/**
 * Section wrapper with title
 */

import { AnimatedSection } from '../motion/AnimatedSection';
import type { ReactNode } from 'react';
import type { SourceId } from '../../api/types';

export interface SectionProps {
  id: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  /** When set, the subtitle gets a 2px left border in the source color. */
  source?: SourceId;
}

const SUBTITLE_BORDER: Record<SourceId, string> = {
  shell: 'border-l-2 border-shell pl-3',
  claude: 'border-l-2 border-claude pl-3',
  github: 'border-l-2 border-github pl-3',
};

export function Section({
  id,
  title,
  subtitle,
  children,
  className = '',
  source,
}: SectionProps) {
  return (
    <AnimatedSection id={id} className={`py-16 scroll-mt-20 ${className}`}>
      <div className="mb-8">
        <h2 className="text-3xl md:text-4xl font-bold text-slate-50">{title}</h2>
        {subtitle && (
          <p className={`text-lg text-slate-400 mt-2 ${source ? SUBTITLE_BORDER[source] : ''}`}>{subtitle}</p>
        )}
      </div>
      {children}
    </AnimatedSection>
  );
}
