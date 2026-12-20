/**
 * Highlights are always read from stats.highlights (merge appends source highlights there).
 * Never render github.highlights / claude.highlights directly.
 */

import type { Highlight, SourceId, Stats } from '../api/types';

export function highlightSource(h: Highlight): SourceId {
  if (h.source) return h.source;
  if (h.id.startsWith('claude-')) return 'claude';
  if (h.id.startsWith('gh-')) return 'github';
  return 'shell';
}

export function highlightsFor(stats: Stats, source: SourceId): Highlight[] {
  return (stats.highlights ?? []).filter((h) => highlightSource(h) === source);
}
