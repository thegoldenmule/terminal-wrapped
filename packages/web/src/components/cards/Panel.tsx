/**
 * Neutral glass container (the existing card look). Used for bespoke visuals that have
 * no shame item behind them, notices, and chart groupings.
 */

import type { ReactNode } from 'react';
import type { SourceId } from '../../api/types';
import { SOURCE_STYLES } from '../../lib/styles';
import { SourceIcon } from '../sources/SourceIcon';

export interface PanelProps {
  title?: string;
  subtitle?: string;
  source?: SourceId;
  tone?: 'default' | 'warning';
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<PanelProps['tone']>, string> = {
  default: 'bg-slate-800/30 border-slate-700/50',
  warning: 'bg-amber-500/10 border-amber-500/30',
};

export function Panel({ title, subtitle, source, tone = 'default', children, className = '' }: PanelProps) {
  return (
    <div className={`backdrop-blur-md border rounded-xl p-6 ${TONE_CLASSES[tone]} ${className}`}>
      {(title || subtitle) && (
        <div className="mb-4">
          {title && (
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-100">
              {source && <SourceIcon source={source} className={`h-4 w-4 shrink-0 ${SOURCE_STYLES[source].text}`} />}
              <span>{title}</span>
            </h3>
          )}
          {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
        </div>
      )}
      {children}
    </div>
  );
}
