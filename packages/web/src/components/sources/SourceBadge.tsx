/**
 * Pill naming a data source (icon + label, never color alone).
 */

import type { SourceId } from '../../api/types';
import { SOURCE_STYLES } from '../../lib/styles';
import { SourceIcon } from './SourceIcon';

export interface SourceBadgeProps {
  source: SourceId;
  state?: 'on' | 'off';
  detail?: string;
  size?: 'sm' | 'md';
  title?: string;
}

export function SourceBadge({ source, state = 'on', detail, size = 'md', title }: SourceBadgeProps) {
  const style = SOURCE_STYLES[source];
  const sizing = size === 'sm' ? 'px-2 py-0.5 text-xs gap-1' : 'px-3 py-1 text-sm gap-1.5';
  const look = state === 'on' ? style.badge : 'border border-dashed border-slate-700 text-slate-400';
  const shownDetail = state === 'off' ? (detail ?? 'not included') : detail;
  return (
    <span title={title} className={`inline-flex items-center whitespace-nowrap rounded-full font-medium ${sizing} ${look}`}>
      <SourceIcon source={source} className={size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} />
      <span>{style.label}</span>
      {shownDetail && <span className={state === 'on' ? 'text-slate-300 font-normal' : 'font-normal'}>{shownDetail}</span>}
    </span>
  );
}
