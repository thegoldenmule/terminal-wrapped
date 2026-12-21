/**
 * The Announcement: a parody of a professional-network post. "N merged PRs taught me 3 things
 * about leadership", where every lesson is undercut by one of the user's own offenses, and the only
 * reaction is from their AI. No real site's name, logo or colours.
 * Pure; type imports only (runs under node --test).
 */

import type { GitHubStats, ShameItem } from '../api/types';
import { aiName, BYLINE_ID } from './themes.ts';

export interface Lesson {
  /** the platitude: "Trust the process." */
  lesson: string;
  /** what undercuts it: the offense's own stat, e.g. "12 red merges" */
  stat: string;
}

export interface Announcement {
  /** the opening line; **bold** allowed (RichText). Also the slide's heading. */
  intro: string;
  /** the numbered lessons; empty for the short post */
  lessons: Lesson[];
  /** the last line of the post */
  outro: string;
  /** the reactions row: "Claude and 0 others" */
  reactions: string;
}

/**
 * Platitude per offense id. Only offenses whose stat contradicts the platitude on sight, and only
 * exact ones (a sampled stat would need a footnote the post has no room for).
 */
export const LESSONS: Partial<Record<ShameItem['id'], string>> = {
  'cowboy-merge': 'Trust your team.',
  'merged-red': 'Trust the process.',
  'force-pushes': 'Trust yourself.',
  'lgtm-huge': 'Pay attention to detail.',
  'ghost-towns': 'Finish what you start.',
  'stale-prs': 'Close the loop.',
  'ignored-reviews': 'Be there for your team.',
  'friday-merges': 'Protect your weekends.',
  'fix-spiral': 'Get it right the first time.',
  'abandoned-new-repos': 'Commit to your vision.',
  'admin-merges': 'Respect the guardrails.',
  'rubber-stamp': 'Read before you sign.',
};

export const MAX_LESSONS = 3;
export const MIN_LESSONS = 2;

const n = (x: number) => x.toLocaleString('en-US');
const NUMBER_WORDS = ['zero', 'one', 'two', 'three'];

/**
 * Needs prsMerged > 0. With at least two lessons (best-ranked first) it is the leadership post;
 * otherwise the short "incredible team" post. The reaction is the AI co-author when there is one,
 * else the user themself.
 */
export function announcement(github: GitHubStats): Announcement | null {
  const { prsMerged } = github.totals;
  if (prsMerged == null || prsMerged <= 0) return null;
  const items = github.shame.items;
  const ai = items.find((i) => i.id === BYLINE_ID);
  const reactions = `${ai ? aiName(ai) : 'You'} and 0 others`;
  const prs = prsMerged === 1 ? 'pull request' : 'pull requests';

  const lessons: Lesson[] = [...items]
    .sort((a, b) => a.rank - b.rank)
    .filter((i) => i.basis === 'exact' && LESSONS[i.id])
    .slice(0, MAX_LESSONS)
    .map((i) => ({ lesson: LESSONS[i.id]!, stat: i.stat }));

  if (lessons.length >= MIN_LESSONS) {
    return {
      intro: `**${n(prsMerged)}** merged ${prs} taught me ${NUMBER_WORDS[lessons.length]} things about leadership: 🧵`,
      lessons,
      outro: 'Agree?',
      reactions,
    };
  }
  const custom = github.meta.period.kind === 'custom';
  return {
    intro: `Humbled to share I merged **${n(prsMerged)}** ${prs} ${custom ? 'lately' : 'this year'}. 🚀`,
    lessons: [],
    outro: "Couldn't have done it without my incredible team.",
    reactions,
  };
}

/** Plain text of a **bold** string, for headings and announcements. */
export function plainText(s: string): string {
  return s.replace(/\*\*/g, '');
}
