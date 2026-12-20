/**
 * Offense themes: the fixed map from offense ids (and a few story beats) to the deck's themed
 * slides. Each theme's best-ranked offense is the hero; the other offenses and the folded-in beats
 * become at most two "Also:" lines. A theme with no offenses is skipped. Ids not listed here
 * (ai-coauthor has its own slide) appear only in See everything.
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubShameId, GitHubStats, ShameItem, StoryBeat } from '../api/types';

export type OffenseThemeId = 'self-service' | 'rules' | 'in-writing' | 'graveyard' | 'left-on-read';

export interface OffenseThemeDef {
  id: OffenseThemeId;
  name: string;
  offenses: GitHubShameId[];
  beats: string[];
}

export const OFFENSE_THEMES: OffenseThemeDef[] = [
  {
    id: 'self-service',
    name: 'Self-Service',
    offenses: ['cowboy-merge', 'rubber-stamp', 'lgtm-huge', 'bot-babysitter', 'terminal-approvals', 'approved-then-reverted'],
    beats: ['blink-merge', 'pr-jump'],
  },
  {
    id: 'rules',
    name: 'Rules Were Present',
    offenses: ['merged-red', 'admin-merges', 'force-pushes', 'friday-merges', 'late-night', 'reverted', 'red-pr-rate', 'ci-babysitter'],
    beats: [],
  },
  {
    id: 'in-writing',
    name: 'In Writing',
    offenses: ['fix-spiral', 'commit-crimes', 'typos', 'temper', 'self-revert', 'concessions'],
    beats: ['fix-word'],
  },
  {
    id: 'graveyard',
    name: 'The Graveyard',
    offenses: ['ghost-towns', 'stale-prs', 'draft-forever', 'left-to-die', 'abandoned-new-repos'],
    beats: ['oldest-repo', 'closed-unmerged'],
  },
  {
    id: 'left-on-read',
    name: 'Left on Read',
    offenses: ['ignored-reviews', 'ghosted-issues', 'rejected-issues', 'changes-requested'],
    beats: [],
  },
];

/** The offense with its own slide (The Byline). */
export const BYLINE_ID: GitHubShameId = 'ai-coauthor';

/** The Byline's employee of the month: "mention Claude" → "Claude"; any other label → "Your AI". */
export function aiName(item: Pick<ShameItem, 'metric'>): string {
  const label = item.metric?.label ?? '';
  const name = label.startsWith('mention ') ? label.slice('mention '.length).trim() : '';
  return name || 'Your AI';
}

/** Story beats the deck never shows, and See everything leaves out too (they invite reasons for gaps). */
export const UNSHOWN_BEATS: ReadonlySet<string> = new Set(['silence', 'quiet-month']);

export type AlsoLine = { kind: 'offense'; item: ShameItem } | { kind: 'beat'; beat: StoryBeat };

export interface ThemeGroup {
  def: OffenseThemeDef;
  hero: ShameItem;
  also: AlsoLine[];
}

/** Every full story beat by id. */
export function fullBeats(github: GitHubStats): Map<string, StoryBeat> {
  const out = new Map<string, StoryBeat>();
  for (const act of github.story.acts) for (const b of act.beats) if (b.kind === 'full') out.set(b.id, b);
  return out;
}

/**
 * The themed slides, in theme order. Also-lines alternate offense, beat, offense, … so a theme with
 * both gets one of each; at most two.
 */
export function themeGroups(github: GitHubStats): ThemeGroup[] {
  const byId = new Map(github.shame.items.map((i) => [i.id, i]));
  const beats = fullBeats(github);
  const groups: ThemeGroup[] = [];
  for (const def of OFFENSE_THEMES) {
    const items = def.offenses
      .map((id) => byId.get(id))
      .filter((i): i is ShameItem => !!i)
      .sort((a, b) => a.rank - b.rank);
    if (items.length === 0) continue;
    const [hero, ...rest] = items;
    // a beat about the repo the hero's example already shows would say it twice (oldest-repo vs ghost-towns)
    const heroRepo = hero.receipts[0]?.label.split(/[#@]/)[0];
    const sameRepo = (b: StoryBeat) => !!heroRepo && `${b.headline} ${b.body ?? ''}`.includes(heroRepo);
    const folded = def.beats
      .map((id) => beats.get(id))
      .filter((b): b is StoryBeat => !!b && !sameRepo(b));
    const also: AlsoLine[] = [];
    for (let i = 0; also.length < 2 && (i < rest.length || i < folded.length); i++) {
      if (i < rest.length) also.push({ kind: 'offense', item: rest[i] });
      if (also.length < 2 && i < folded.length) also.push({ kind: 'beat', beat: folded[i] });
    }
    groups.push({ def, hero, also });
  }
  return groups;
}
