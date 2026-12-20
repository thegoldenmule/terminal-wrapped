/**
 * The quotes the "Add one quote" opt-in may offer: receipt quotes and visible sightings,
 * each at most 120 characters, exactly as written. Pure; type imports only.
 */

import type { GitHubStats, SightingType, Testimony } from '../api/types';
import { MAX_QUOTE_CHARS } from './data.ts';

export interface QuoteOption {
  key: string;
  text: string;
  /** "from a private repo" | "to Claude" */
  note?: string;
}

function fits(q: string | undefined): q is string {
  return !!q && !/[\r\n]/.test(q) && Array.from(q.trim()).length <= MAX_QUOTE_CHARS && q.trim().length > 0;
}

export function quoteOptions(
  github: GitHubStats,
  testimony: Testimony | undefined,
  hidden: ReadonlySet<SightingType>,
): QuoteOption[] {
  const out: QuoteOption[] = [];
  const seen = new Set<string>();
  const add = (o: QuoteOption) => {
    const k = o.text.trim();
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ ...o, text: k });
  };
  for (const s of testimony?.sightings ?? []) {
    if (!hidden.has(s.type) && fits(s.quote)) add({ key: `s:${s.type}`, text: s.quote, note: 'to Claude' });
  }
  for (const item of [...github.shame.items].sort((a, b) => a.rank - b.rank)) {
    item.receipts.forEach((r, i) => {
      if (fits(r.quote)) add({ key: `r:${item.id}:${i}`, text: r.quote, ...(r.private ? { note: 'from a private repo' } : {}) });
    });
  }
  return out;
}
