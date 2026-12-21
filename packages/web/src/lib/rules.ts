/**
 * The Rules Were Present slide as a rulebook: the rules the user was supposed to follow, each one
 * struck through with their own number stamped beside it. One fixed rule per offense id; the hero
 * comes first, then the theme's other offenses in rank order, at most RULES_MAX. Ids without a rule
 * are skipped. Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, ShameItem } from '../api/types';
import type { ThemeName } from './palette';
import type { OffenseThemeId } from './themes';

/** The theme that gets the rulebook layout, and the colour it always takes. */
export const RULES_THEME_ID: OffenseThemeId = 'rules';
export const RULES_COLOUR: ThemeName = 'red';

export const RULES_MAX = 4;

export const RULE_TEXT: Partial<Record<GitHubShameId, string>> = {
  'merged-red': 'Wait for the checks to pass.',
  'force-pushes': "Don't rewrite history.",
  'friday-merges': 'No merging on Friday afternoon.',
  'admin-merges': 'Branch protection applies to you.',
  'late-night': 'Go to bed.',
  reverted: 'Test it before you merge it.',
  'red-pr-rate': 'Keep the build green.',
  'ci-babysitter': 'Let CI do its job.',
};

export interface Rule {
  text: string;
  item: ShameItem;
}

/**
 * The rulebook for a hero and its theme's offenses (`items` may include the hero and offenses from
 * other themes; only ids with a rule count): the hero first, then the rest by rank, at most 4.
 */
export function rulebook(hero: ShameItem, items: readonly ShameItem[]): Rule[] {
  const rest = items.filter((i) => i.id !== hero.id).sort((a, b) => a.rank - b.rank);
  const out: Rule[] = [];
  for (const item of [hero, ...rest]) {
    const text = RULE_TEXT[item.id];
    if (!text) continue;
    out.push({ text, item });
    if (out.length === RULES_MAX) break;
  }
  return out;
}
