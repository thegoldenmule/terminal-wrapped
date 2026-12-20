/**
 * Up to 3 callouts linking behaviour across sources (lib/crossSource.ts).
 */

import type { Callout } from '../../lib/crossSource';
import { SOURCE_STYLES } from '../../lib/styles';
import { Panel } from '../cards/Panel';
import { SourceIcon } from '../sources/SourceIcon';
import { RichText } from '../text/RichText';

export interface CrossSourceCalloutsProps {
  callouts: Callout[];
}

export function CrossSourceCallouts({ callouts }: CrossSourceCalloutsProps) {
  if (callouts.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {callouts.slice(0, 3).map((c) => (
        <Panel key={c.id} className="flex flex-col">
          <p className="flex items-center gap-1.5">
            {c.sources.map((s) => (
              <span key={s} className={`inline-flex ${SOURCE_STYLES[s].text}`} title={SOURCE_STYLES[s].label}>
                <SourceIcon source={s} className="h-4 w-4" />
                <span className="sr-only">{SOURCE_STYLES[s].label}</span>
              </span>
            ))}
          </p>
          <h3 className="mt-3 text-lg font-semibold text-slate-100">{c.title}</h3>
          <RichText as="p" text={c.body} className="mt-2 text-sm text-slate-300" />
        </Panel>
      ))}
    </div>
  );
}
