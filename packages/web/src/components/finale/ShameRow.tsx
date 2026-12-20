/**
 * One finale docket row. Links to the ShameCard in its chapter; the card expands, scrolls
 * and flashes itself via its hash logic (ShameCard / ShameGrid listen for hashchange).
 */

import type { MouseEvent } from 'react';
import type { ShameItem } from '../../api/types';
import { shameAnchorId } from '../../lib/shame';
import { SEVERITY_STYLES } from '../../lib/styles';
import { SeverityPill } from '../shame/SeverityPill';
import { SourceBadge } from '../sources/SourceBadge';

export interface ShameRowProps {
  item: ShameItem;
  rank: number;
}

export function ShameRow({ item, rank }: ShameRowProps) {
  const anchor = shameAnchorId(item);
  const sev = SEVERITY_STYLES[item.severity] ?? SEVERITY_STYLES[1];

  // Set the hash ourselves (pushState: no native fragment scroll) and dispatch hashchange, so the
  // card's own smooth scrollIntoView is the only scroll. The native fragment scroll and the card's
  // scroll otherwise cancel each other out under `scroll-behavior: smooth`. Also re-triggers the
  // card when its hash is already current. Modified clicks (new tab etc.) keep the default.
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const hash = `#${anchor}`;
    const oldURL = window.location.href;
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }));
  };

  return (
    <li>
      <a
        href={`#${anchor}`}
        onClick={onClick}
        className="flex items-start gap-4 rounded-lg px-4 py-3 transition-colors hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-shame-3 sm:items-center"
      >
        <span className="w-8 shrink-0 font-black tabular-nums text-slate-400">#{rank}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="flex shrink-0 flex-wrap items-center gap-2">
            <SeverityPill severity={item.severity} />
            <SourceBadge source={item.source} size="sm" />
          </span>
          <span className="min-w-0 truncate font-semibold text-slate-100 sm:flex-1">{item.title}</span>
          <span className={`font-mono text-sm sm:shrink-0 sm:text-right ${sev.text}`}>{item.stat}</span>
        </span>
      </a>
    </li>
  );
}
