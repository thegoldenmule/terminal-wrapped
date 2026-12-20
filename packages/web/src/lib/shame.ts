/**
 * Shame helpers shared by chapters and the finale.
 */

import type { CombinedShame, ShameItem, Stats, WrongTally } from '../api/types';

export const CLAUDE_BESPOKE = ['typos', 'abandonedProjects', 'politeness', 'interruptions', 'groveling'];
export const GITHUB_BESPOKE = ['rubber-stamp', 'commit-crimes', 'ghost-towns', 'ai-coauthor', 'stale-prs'];

/** Exhibit letters for receipts (index → letter). */
export const EXHIBIT = 'ABCDEFGHIJ';

/** DOM id of the card rendering this item: `shame-{source}-{id}` */
export function shameAnchorId(item: Pick<ShameItem, 'source' | 'id'>): string {
  return `shame-${item.source}-${item.id}`;
}

export function findItem(items: ShameItem[] | undefined | null, id: string): ShameItem | undefined {
  return items?.find((i) => i.id === id);
}

export function withoutIds(items: ShameItem[] | undefined | null, ids: readonly string[]): ShameItem[] {
  if (!items) return [];
  return items.filter((i) => !ids.includes(i.id));
}

function githubTally(stats: Stats): WrongTally {
  const t = stats.github!.shame.wrongTally;
  const breakdown = [
    { label: 'PRs reverted', count: t.reverted },
    { label: 'Self-reverts', count: t.selfReverts },
    { label: 'Concessions in code review', count: t.concessions },
    { label: 'Issues closed as not planned', count: t.notPlanned },
    { label: 'Changes requested on your PRs', count: t.changesRequested },
  ].filter((b) => b.count > 0);
  return { total: t.total, github: t.total, claude: 0, breakdown };
}

function claudeTally(stats: Stats): WrongTally {
  const sc = stats.claude!.embarrassing.selfCorrections;
  const breakdown = [
    { label: 'Admitted to Claude', count: sc.count },
    { label: 'Told Claude "you\'re right"', count: sc.youWereRight },
  ].filter((b) => b.count > 0);
  const total = sc.count + sc.youWereRight;
  return { total, github: 0, claude: total, breakdown };
}

/**
 * The combined hall of shame: stats.shame if present, else a wrapper around the only
 * per-source shame block, else null.
 */
export function getCombinedShame(stats: Stats): CombinedShame | null {
  if (stats.shame) return stats.shame;
  const claude = stats.claude?.shame;
  const github = stats.github?.shame;
  if (github && !claude) {
    return { items: github.items, score: github.score, scoreLabel: github.scoreLabel, wrongTally: githubTally(stats) };
  }
  if (claude && !github) {
    return { items: claude.items, score: claude.score, scoreLabel: claude.scoreLabel, wrongTally: claudeTally(stats) };
  }
  return null;
}
