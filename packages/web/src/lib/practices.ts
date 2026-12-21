/**
 * The Vibe Coding Best Practices slide as a checklist: the practices the user already follows, each
 * one ticked with their own number stamped beside it as proof, and the one they dropped, crossed out.
 * One fixed practice per offense id; the hero comes first, then the theme's other offenses in rank
 * order, at most PRACTICES_MAX, a crossed-out one last. Ids without a practice are skipped. Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, ShameItem } from '../api/types';
import type { ThemeName } from './palette';
import type { OffenseThemeId } from './themes';

/** The theme that gets the checklist layout (its internal id is still 'rules'), and the colour it always takes. */
export const PRACTICES_THEME_ID: OffenseThemeId = 'rules';
export const PRACTICES_COLOUR: ThemeName = 'red';

export const PRACTICES_MAX = 4;

/**
 * The line through a crossed-out practice and its ✗. The text sits on top of the line, so ink on
 * this red holds 4.5:1, and the red itself 3:1 on the paper.
 */
export const CROSS_RED = '#f8344a';

export interface PracticeDef {
  text: string;
  /** crossed out with a red ✗ instead of ticked, and last on the sheet (unless it is the hero) */
  crossedOut?: boolean;
}

export const PRACTICES: Partial<Record<GitHubShameId, PracticeDef>> = {
  'merged-red': { text: 'Red means ship it.' },
  'force-pushes': { text: 'If git objects, --force.' },
  'friday-merges': { text: 'Ship Friday. Log off.' },
  'admin-merges': { text: 'Be the admin you need.' },
  'late-night': { text: 'Work-life balance', crossedOut: true },
  reverted: { text: 'Test in production.' },
  'red-pr-rate': { text: 'CI is feedback, not a gate.' },
  'ci-babysitter': { text: 'Stare at CI until it passes.' },
};

export interface Practice extends PracticeDef {
  item: ShameItem;
}

/**
 * The checklist for a hero and its theme's offenses (`items` may include the hero and offenses from
 * other themes; only ids with a practice count): the hero first, then the rest by rank, at most 4.
 * Of those, a crossed-out one goes last, as the punchline after the ticks; the hero stays first.
 */
export function practicesFollowed(hero: ShameItem, items: readonly ShameItem[]): Practice[] {
  const rest = items.filter((i) => i.id !== hero.id).sort((a, b) => a.rank - b.rank);
  const out: Practice[] = [];
  for (const item of [hero, ...rest]) {
    const def = PRACTICES[item.id];
    if (!def) continue;
    out.push({ ...def, item });
    if (out.length === PRACTICES_MAX) break;
  }
  const last = (p: Practice) => Number(!!p.crossedOut && p.item.id !== hero.id);
  return out.sort((a, b) => last(a) - last(b));
}
