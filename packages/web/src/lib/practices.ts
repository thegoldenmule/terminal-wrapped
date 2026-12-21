/**
 * The Vibe Coding Best Practices slide as a checklist: the practices the user already follows, each
 * one ticked with their own number stamped beside it as proof. One fixed practice per offense id;
 * the hero comes first, then the theme's other offenses in rank order, at most PRACTICES_MAX. Ids
 * without a practice are skipped. Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, ShameItem } from '../api/types';
import type { ThemeName } from './palette';
import type { OffenseThemeId } from './themes';

/** The theme that gets the checklist layout (its internal id is still 'rules'), and the colour it always takes. */
export const PRACTICES_THEME_ID: OffenseThemeId = 'rules';
export const PRACTICES_COLOUR: ThemeName = 'red';

export const PRACTICES_MAX = 4;

export const PRACTICE_TEXT: Partial<Record<GitHubShameId, string>> = {
  'merged-red': 'Red means ship it.',
  'force-pushes': 'If git objects, --force.',
  'friday-merges': 'Ship Friday. Log off.',
  'admin-merges': 'Be the admin you need.',
  'late-night': 'Sleep is a blocker.',
  reverted: 'Test in production.',
  'red-pr-rate': 'CI is feedback, not a gate.',
  'ci-babysitter': 'Stare at CI until it passes.',
};

export interface Practice {
  text: string;
  item: ShameItem;
}

/**
 * The checklist for a hero and its theme's offenses (`items` may include the hero and offenses from
 * other themes; only ids with a practice count): the hero first, then the rest by rank, at most 4.
 */
export function practicesFollowed(hero: ShameItem, items: readonly ShameItem[]): Practice[] {
  const rest = items.filter((i) => i.id !== hero.id).sort((a, b) => a.rank - b.rank);
  const out: Practice[] = [];
  for (const item of [hero, ...rest]) {
    const text = PRACTICE_TEXT[item.id];
    if (!text) continue;
    out.push({ text, item });
    if (out.length === PRACTICES_MAX) break;
  }
  return out;
}
