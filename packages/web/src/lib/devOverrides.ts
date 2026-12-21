/**
 * Dev-only query overrides for exercising states. Only called when import.meta.env.DEV.
 *   ?drop=github,claude  ?quotes=0  ?gh=partial|rest  ?quiet=1  ?charges=0  ?viewer=0  ?score=N
 * Type imports only: this file runs under node --test.
 */

import type { GitHubStats, Stats, StoryAct } from '../api/types';

function deleteQuotes(value: unknown): void {
  if (Array.isArray(value)) {
    for (const v of value) deleteQuotes(v);
  } else if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('quote' in obj) delete obj.quote;
    if ('quotes' in obj) delete obj.quotes;
    if ('shareLine' in obj) delete obj.loop;
    if ('misspellings' in obj) delete obj.misspellings;
    for (const v of Object.values(obj)) deleteQuotes(v);
  }
}

/** Same labels as the CLI's shameLabel. */
export function scoreLabel(score: number): string {
  if (score < 15) return 'Squeaky Clean';
  if (score < 40) return 'Mildly Chaotic';
  if (score < 70) return 'Menace';
  return 'Legendary Disaster';
}

const CLEAN = {
  id: 'clean',
  name: 'Suspiciously Clean',
  line: 'Nobody is this tidy.',
  sentence: 'Do something worth mentioning.',
} as const;

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/** Like a run where GitHub was readable but some lists were cut short. */
function partial(gh: GitHubStats): void {
  gh.meta.partial = true;
  gh.meta.skipped = ['commits'];
  gh.meta.warnings = ['Search API rate limit hit; commits were read from 7 of 13 months.'];
  gh.meta.coverage.commits = { ...gh.meta.coverage.commits, monthsRead: 7, complete: false };
}

/** Like the REST fallback: no calendar, no monthly data, only beats that do not need them. */
function rest(gh: GitHubStats): void {
  gh.meta.source = 'rest';
  gh.calendar = [];
  const story = gh.story;
  story.shape = 'unknown';
  story.months = [];
  const keep = new Set(['blink-merge', 'oldest-repo', 'closed-unmerged']);
  story.acts = story.acts
    .map((act) => ({ ...act, beats: act.beats.filter((b) => b.kind === 'teaser' || keep.has(b.id)) }))
    .filter((act) => act.beats.some((b) => b.kind === 'full'));
  story.opening = {
    headline: `${gh.meta.coverage.prs.read} pull requests and ${gh.meta.coverage.commits.read} commits, read one by one.`,
    body: 'GitHub kept the calendar to itself. We made do.',
    basis: 'sample',
  };
  gh.shame.callbacks = gh.shame.callbacks.filter((c) => !c.includes('remain unexplained'));
}

/** A low-volume year: about one active day in ten. */
function quiet(gh: GitHubStats): void {
  gh.calendar = gh.calendar.map((d, i) => ({ date: d.date, count: i % 10 === 3 ? 1 + (i % 3) : 0 }));
  const peak = gh.calendar.findIndex((d) => d.count > 0);
  if (peak >= 0) gh.calendar[peak].count = 6;
  const n = sum(gh.calendar.map((d) => d.count));
  const active = gh.calendar.filter((d) => d.count > 0).length;
  gh.totals = { ...gh.totals, contributions: n };
  gh.story.shape = 'quiet';
  gh.story.months = gh.story.months.map((m) => ({
    ...m,
    contributions: sum(gh.calendar.filter((d) => d.date >= m.from && d.date <= m.to).map((d) => d.count)),
  }));
  gh.story.opening = {
    headline: `${n} contributions across ${active} days.`,
    body: 'Quality over quantity. Allegedly.',
    basis: 'exact',
  };
  const custom = gh.meta.period.kind === 'custom';
  const quietAct: StoryAct = {
    id: 'quiet-year',
    title: custom ? 'The Quiet Period' : 'The Quiet Year',
    intro: 'You kept a low profile.',
    beats: [
      {
        id: 'quiet-day',
        kind: 'full',
        basis: 'exact',
        headline: `${gh.calendar[peak]?.date ?? ''}: 6 contributions.`,
        body: 'The wild night.',
        receipts: [],
        ...(peak >= 0 ? { mark: { from: gh.calendar[peak].date, to: gh.calendar[peak].date } } : {}),
      },
      {
        id: 'quiet-count',
        kind: 'full',
        basis: 'exact',
        headline: `${active} active days out of ${gh.meta.period.days}.`,
        body: 'Respect.',
        receipts: [],
      },
    ],
  };
  gh.story.acts = [quietAct, ...gh.story.acts.filter((a) => a.id === 'bodies')];
  gh.shame.callbacks = gh.shame.callbacks.filter((c) => !c.includes('remain unexplained'));
}

function noCharges(gh: GitHubStats): void {
  gh.shame.items = [];
  gh.shame.score = 0;
  gh.shame.scoreLabel = scoreLabel(0);
  gh.shame.persona = { ...CLEAN };
  gh.shame.callbacks = [];
  gh.shame.wrongTally = { total: 0, reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0 };
  // blink-merge is a solo slide; without it the deck shows the clean state
  for (const act of gh.story.acts) act.beats = act.beats.filter((b) => b.kind !== 'teaser' && b.id !== 'blink-merge');
  gh.story.closing = 'Nothing to report. Suspicious.';
}

const SHELL_ONLY = new Set(['admin-merges', 'terminal-approvals', 'ci-babysitter']);

/**
 * Like --gh-user naming someone else: not the viewer, so no Claude and no shell history
 * (shell-only offenses go, the rest are re-ranked).
 */
function notViewer(stats: Stats, gh: GitHubStats): void {
  gh.meta.isViewer = false;
  gh.meta.login = 'someone-else';
  delete stats.testimony;
  stats.meta.sources.claude = false;
  stats.meta.sources.shell = false;
  gh.shame.items = gh.shame.items
    .filter((i) => !SHELL_ONLY.has(i.id))
    .map((i, n) => ({ ...i, rank: n + 1, tier: n < 3 ? 'count' : n < 9 ? 'charge' : 'misdemeanor' }));
  for (const item of gh.shame.items) {
    item.receipts = item.receipts.filter((r) => r.source !== 'shell');
    // e.g. ai-coauthor's "Your shell history has claude …" sentence: someone else's page has no shell history
    item.summary = item.summary.replace(/\s*[^.]*shell history[^.]*\./gi, '');
  }
}

export function applyDevOverrides(input: Stats, search: string): Stats {
  const params = new URLSearchParams(search);
  if ([...params.keys()].length === 0) return input;
  const stats: Stats = structuredClone(input);
  const drops = new Set(
    (params.get('drop') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  if (drops.has('github')) {
    delete stats.github;
    stats.meta.sources.github = false;
    stats.meta.sources.shell = false;
  }
  if (drops.has('claude')) {
    delete stats.testimony;
    stats.meta.sources.claude = false;
  }

  if (params.get('quotes') === '0') {
    deleteQuotes(stats);
    stats.meta.quotesIncluded = false;
  }

  const gh = stats.github;
  if (gh) {
    const mode = params.get('gh');
    if (mode === 'partial') partial(gh);
    if (mode === 'rest') rest(gh);
    if (params.get('quiet') === '1') quiet(gh);
    if (params.get('charges') === '0') noCharges(gh);
    if (params.get('viewer') === '0') notViewer(stats, gh);

    const score = params.get('score');
    if (score !== null && score !== '' && Number.isFinite(Number(score))) {
      const value = Math.round(Math.max(0, Math.min(100, Number(score))));
      gh.shame.score = value;
      gh.shame.scoreLabel = scoreLabel(value);
    }
  }

  return stats;
}
