/**
 * GitHub highlights / roast lines: up to 6 roasts by severity × log2(1+count), plus at least
 * one positive, max 8. `**bold**` only; never includes quotes of user text.
 */
import type { GitHubStats, Highlight } from '../analytics/models';
import type { GhShameResult } from './types';
import { DEFAULT_SHAME_WEIGHTS } from '../analytics/shameScore';
import { fmt, plural } from './util';

type Builder = (item: GhShameResult, f: Record<string, string | number>) => Omit<Highlight, 'id'> & { id?: string };

const B: Partial<Record<string, Builder>> = {
  'rubber-stamp': (i, f) => ({
    title: 'Rubber Stamp Champion',
    description: `You approved **${fmt(i.count)}** PRs faster than humanly readable. Record: **${f.lines}** lines in **${f.secs}**. Bold.`,
    iconKey: 'stamp',
  }),
  'lgtm-huge': (i) => ({
    title: 'LGTM, Allegedly',
    description: `**${fmt(i.count)}** approvals on 1,000+ line diffs with zero comments. You either trust everyone or read nothing.`,
    iconKey: 'eye-off',
  }),
  'ignored-reviews': (i, f) => {
    const parts: string[] = [];
    if (Number(f.pending) > 0) parts.push(`**${fmt(Number(f.pending))}** review requests still waiting on you, the oldest for **${f.days} days**.`);
    if (Number(f.closed) > 0) parts.push(`**${fmt(Number(f.closed))}** PRs gave up and closed without you.`);
    return { id: 'gh-left-on-read', title: 'Left on Read', description: parts.join(' ') || i.summary, iconKey: 'inbox' };
  },
  'ghost-towns': (i, f) => ({
    title: 'Mayor of Ghost Town',
    description: `**${fmt(i.count)}** of your repos haven't seen a push in 6+ months. **${f.oldest}** last saw you **${f.days}** days ago.`,
    iconKey: 'ghost',
  }),
  'cowboy-merge': (i) => ({
    id: 'gh-cowboy',
    title: 'Cowboy Merger',
    description: `You self-merged **${fmt(i.count)}** PRs in shared repos without a single review. Yeehaw.`,
    iconKey: 'cowboy',
  }),
  'merged-red': (i) => ({
    title: 'Merged on Red',
    description: `**${fmt(i.count)}** PRs merged with failing checks. CI is just a suggestion, right?`,
    iconKey: 'traffic-light',
  }),
  reverted: (i, f) => ({
    id: 'gh-reverted',
    title: 'Ctrl+Z Energy',
    description: `**${fmt(i.count)}** of your PRs got reverted.${f.hours ? ` Fastest: **${f.hours}** after merge.` : ''}`,
    iconKey: 'undo',
  }),
  'self-revert': (i) => ({
    id: 'gh-reverted',
    title: 'Ctrl+Z Energy',
    description: `You reverted your own work **${fmt(i.count)}** times. Measure twice, push once.`,
    iconKey: 'undo',
  }),
  'commit-crimes': (i) => ({
    title: 'Commit Message Crimes',
    description: `**${fmt(i.count)}** commits with messages future you will never decipher. Future you is furious.`,
    iconKey: 'siren',
  }),
  'fix-spiral': (_i, f) => ({
    title: 'The Fix Spiral',
    description: Number(f.mins) > 0
      ? `**${f.k}** "fix" commits in **${f.mins}** minutes in **${f.repo}**. It worked eventually. Probably.`
      : `**${f.k}** "fix" commits in a row in **${f.repo}**. It worked eventually. Probably.`,
    iconKey: 'spiral',
  }),
  typos: (_i, f) => ({
    title: 'Speling Bee',
    description: `You typed **${f.typo}** **${fmt(Number(f.n))}** times. It's "${f.fix}".`,
    iconKey: 'spellcheck',
  }),
  temper: (i) => ({
    title: 'Keyboard Warrior',
    description: `**${fmt(i.count)}** messages where the caps lock and exclamation marks came out. We've redacted the worst.`,
    iconKey: 'flame',
  }),
  concessions: (i) => ({
    id: 'gh-humble-pie',
    title: 'Humble Pie',
    description: `You said "good catch" or "you're right" **${fmt(i.count)}** times. Growth!`,
    iconKey: 'pie',
  }),
  'stale-prs': (i, f) => ({
    title: 'PR Graveyard',
    description: `**${fmt(i.count)}** of your PRs are rotting open. The oldest turns **${f.days}** days old today.`,
    iconKey: 'tombstone',
  }),
  'ai-coauthor': (_i, f) => ({
    id: 'gh-ai',
    title: 'Co-Authored-By: Robots',
    description: `**${f.pct}%** of your commits had an AI co-author. **${f.top}** did a lot of typing.`,
    iconKey: 'robot',
  }),
  'late-night': (i, f) => ({
    title: 'Commit After Midnight',
    description: `**${fmt(i.count)}** commits between midnight and 5am. Latest: **${f.time}**.`,
    iconKey: 'moon',
  }),
  'friday-merges': (i) => ({
    id: 'gh-friday',
    title: 'Friday Deployer',
    description: `**${fmt(i.count)}** merges on Friday afternoon or the weekend. Living dangerously.`,
    iconKey: 'calendar-alert',
  }),
};

const WEIGHT: Record<string, number> = DEFAULT_SHAME_WEIGHTS;

const ICONS: Record<string, string> = {
  'approved-then-reverted': 'undo',
  'bot-babysitter': 'robot',
  'red-pr-rate': 'traffic-light',
  'changes-requested': 'pencil',
  'draft-forever': 'hourglass',
  'left-to-die': 'skull',
  'force-pushes': 'hammer',
  'abandoned-new-repos': 'ghost',
  'rejected-issues': 'x-circle',
  'ghosted-issues': 'ghost',
  'admin-merges': 'key',
  'terminal-approvals': 'terminal',
  'ci-babysitter': 'eye',
};

export function buildGitHubHighlights(
  results: GhShameResult[],
  stats: Pick<GitHubStats, 'totals' | 'activity' | 'topRepos' | 'prs' | 'shame'>,
): Highlight[] {
  const roasts: (Highlight & { rank: number })[] = [];
  const used = new Set<string>();
  const ranked = [...results].sort(
    (a, b) => b.severity * Math.log2(1 + b.count) * (WEIGHT[b.id] ?? 1) - a.severity * Math.log2(1 + a.count) * (WEIGHT[a.id] ?? 1),
  );
  for (const item of ranked) {
    const build = B[item.id];
    const h = build
      ? build(item, item.facts ?? {})
      : { title: item.title, description: item.summary, iconKey: ICONS[item.id] as string | undefined };
    const id = h.id ?? `gh-${item.id}`;
    if (used.has(id) || !h.description) continue;
    used.add(id);
    roasts.push({ id, title: h.title, description: h.description, ...(h.iconKey ? { iconKey: h.iconKey } : {}), rank: item.severity * Math.log2(1 + item.count) });
  }
  const w = stats.shame.wrongTally;
  if (w.total >= 5) {
    const parts = [
      w.reverted ? plural(w.reverted, 'revert') : '',
      w.selfReverts ? plural(w.selfReverts, 'self-revert') : '',
      w.concessions ? plural(w.concessions, 'concession') : '',
      w.notPlanned ? plural(w.notPlanned, 'rejected issue') : '',
      w.changesRequested ? `${plural(w.changesRequested, 'round')} of changes requested` : '',
    ].filter(Boolean);
    roasts.splice(Math.min(2, roasts.length), 0, {
      id: 'gh-wrong',
      title: 'Times You Were Wrong',
      description: `**${fmt(w.total)}** documented instances: ${parts.join(', ')}.`,
      iconKey: 'x-circle',
      rank: 0,
    });
  }

  const positives: Highlight[] = [];
  const t = stats.totals;
  if (stats.activity.longestStreak.days >= 7) {
    positives.push({ id: 'gh-streak', title: 'Contribution Streak', description: `**${fmt(stats.activity.longestStreak.days)}** days in a row of green squares.`, iconKey: 'flame-green' });
  }
  if (t.reviewsGiven > t.prsOpened && t.reviewsGiven >= 20) {
    positives.push({ id: 'gh-reviewer', title: 'Review Hero', description: `You reviewed **${fmt(t.reviewsGiven)}** PRs and opened **${fmt(t.prsOpened)}**. Team player.`, iconKey: 'shield' });
  }
  if (t.prsMerged >= 50) {
    const med = stats.prs.medianHoursToMerge;
    positives.push({
      id: 'gh-shipper',
      title: 'Shipping Machine',
      description: `**${fmt(t.prsMerged)}** PRs merged${med !== null ? `, median **${med}h** to merge` : ''}.`,
      iconKey: 'rocket',
    });
  }
  const top = stats.topRepos[0];
  if (top && top.commits > 0) {
    positives.push({ id: 'gh-top-repo', title: 'Home Repo', description: `**${top.name}** got **${fmt(top.commits)}** of your commits this year.`, iconKey: 'home' });
  }

  const out: Highlight[] = roasts.slice(0, 6).map(({ rank: _rank, ...h }) => h);
  for (const p of positives) if (out.length < 8) out.push(p);
  return out;
}
