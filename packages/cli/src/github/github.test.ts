import { strict as assert } from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import type { GitHubStats, Receipt } from '../analytics/models';
import type { Logger } from '../util/logger';
import { FROM, LOGIN, NOW } from './__fixtures__/factories';
import { buildSampleDataset, PLANTED_TOKEN } from './__fixtures__/sampleDataset';
import { DETECTORS } from './detectors/registry';
import { buildGitHubStats, collectGitHubStats } from './index';
import { createFixtureRunner } from './runner/fixtureRunner';
import type { GitHubDataset } from './types';

process.env.TZ = 'UTC';

const FIX = join(__dirname, '__fixtures__');
const silent: Logger = { log: () => {}, warn: () => {}, error: () => {}, verbose: () => {} };
const capture = () => {
  const lines: string[] = [];
  const l: Logger = { log: (...a) => lines.push(a.join(' ')), warn: (...a) => lines.push(a.join(' ')), error: () => {}, verbose: () => {} };
  return { l, lines };
};

const build = (ds: GitHubDataset, o: { quotes?: boolean; redactPrivate?: boolean } = {}): GitHubStats =>
  buildGitHubStats(ds, { from: FROM, to: NOW, now: NOW, deep: false, quotes: o.quotes ?? true, redactPrivate: o.redactPrivate ?? false });

function allReceipts(s: GitHubStats): Receipt[] {
  const out: Receipt[] = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.source === 'string' && typeof o.label === 'string') out.push(o as unknown as Receipt);
      Object.values(o).forEach(visit);
    }
  };
  visit(s);
  return out;
}

test('dataset.sample.json is up to date with sampleDataset.ts', () => {
  const onDisk = JSON.parse(readFileSync(join(FIX, 'dataset.sample.json'), 'utf8'));
  assert.deepEqual(onDisk, JSON.parse(JSON.stringify(buildSampleDataset())), 'run: npx tsx src/github/__fixtures__/generate.ts');
});

test('e2e: dataset.sample.json triggers every detector and produces a well-formed GitHubStats', () => {
  const ds: GitHubDataset = JSON.parse(readFileSync(join(FIX, 'dataset.sample.json'), 'utf8'));
  const s = build(ds);
  const ids = new Set(s.shame.items.map((i) => i.id));
  assert.deepEqual(DETECTORS.map((d) => d.id).filter((id) => !ids.has(id)), [], 'every detector fires');
  // contract shape
  for (const i of s.shame.items) {
    assert.equal(i.source, 'github');
    assert.ok(i.stat && i.title && i.summary);
    assert.ok([1, 2, 3].includes(i.severity));
    assert.ok(i.receipts.length <= 5);
    assert.ok(!('facts' in i), 'internal facts are stripped');
    assert.doesNotMatch(i.summary, /<[a-z/]/i, 'no HTML in summaries');
  }
  for (let k = 1; k < s.shame.items.length; k++) {
    const a = s.shame.items[k - 1];
    const b = s.shame.items[k];
    assert.ok(a.severity > b.severity || (a.severity === b.severity && a.count >= b.count), 'sorted severity desc, count desc');
  }
  assert.ok(s.shame.score > 0 && s.shame.score <= 100);
  assert.ok(['Squeaky Clean', 'Mildly Chaotic', 'Menace', 'Legendary Disaster'].includes(s.shame.scoreLabel));
  assert.equal(
    s.shame.wrongTally.total,
    s.shame.wrongTally.reverted + s.shame.wrongTally.selfReverts + s.shame.wrongTally.concessions + s.shame.wrongTally.notPlanned + s.shame.wrongTally.changesRequested,
  );
  assert.equal(s.shame.wrongTally.changesRequested, 3);
  // baseline aggregates
  assert.equal(s.meta.login, LOGIN);
  assert.equal(s.totals.prsOpened, 21);
  assert.equal(s.activity.byHour.length, 24);
  assert.equal(s.activity.byWeekday.length, 7);
  assert.ok(s.activity.longestStreak.days >= 12);
  assert.ok(s.topRepos.length > 0 && s.topRepos.length <= 10);
  assert.ok(Math.abs(s.languages.reduce((t, l) => t + l.share, 0) - 1) < 1e-9);
  assert.equal(s.prs.biggest?.metric, '+12,034 / −8,201 across 214 files');
  assert.ok(s.commits.aiCoauthored >= 6);
  assert.ok(s.reviews.topAuthorsYouReviewed.length > 0);
  // highlights
  assert.ok(s.highlights.length >= 2 && s.highlights.length <= 8);
  assert.ok(s.highlights.every((h) => h.id.startsWith('gh-')));
  assert.ok(s.highlights.some((h) => ['gh-streak', 'gh-reviewer', 'gh-shipper', 'gh-top-repo'].includes(h.id)), 'at least one positive');
  assert.ok(s.highlights.every((h) => !/<[a-z/]/i.test(h.description)));
  // receipts carry timestamps
  const ghost = s.shame.items.find((i) => i.id === 'ghost-towns')!;
  assert.ok(ghost.receipts.every((r) => r.at));
  const crimes = s.shame.items.find((i) => i.id === 'commit-crimes')!;
  assert.ok(crimes.receipts.every((r) => r.title), 'commit receipts carry the subject in title');
});

test('a planted ghp_ token never appears in the output', () => {
  const s = build(buildSampleDataset({ plantToken: true }));
  const json = JSON.stringify(s);
  assert.ok(!json.includes(PLANTED_TOKEN));
  assert.ok(!/ghp_[A-Za-z0-9]{20,}/.test(json));
});

test('--no-quotes: every Receipt.quote is absent and summaries carry no user text', () => {
  const s = build(buildSampleDataset(), { quotes: false });
  assert.ok(allReceipts(s).every((r) => !('quote' in r)));
  assert.doesNotMatch(JSON.stringify(s.shame.items.map((i) => i.summary)), /"\*\*wip\*\*"/);
  assert.deepEqual(s.shell?.commitMessages, []);
  const withQuotes = build(buildSampleDataset());
  assert.ok(allReceipts(withQuotes).some((r) => r.quote));
});

test('--gh-redact-private: private repo names aliased, titles/urls/quotes dropped', () => {
  const s = build(buildSampleDataset({ plantToken: true }), { redactPrivate: true });
  const json = JSON.stringify(s);
  assert.ok(!json.includes('secret-sauce'));
  assert.ok(!json.includes('Top secret launch plan'));
  assert.equal(s.meta.redactedPrivate, true);
  const priv = allReceipts(s).filter((r) => r.label.startsWith('private-repo-'));
  assert.ok(priv.length > 0);
  for (const r of priv) {
    assert.equal(r.url, undefined);
    assert.equal(r.title, undefined);
    assert.equal(r.quote, undefined);
  }
  const top = s.topRepos.find((r) => r.name.startsWith('private-repo-'))!;
  assert.ok(top && top.isPrivate && !top.url);
});

test('collectGitHubStats via --gh-fixtures dir: full pipeline, progress lines, no crash', async () => {
  const { l, lines } = capture();
  const s = await collectGitHubStats({
    fixturesDir: join(FIX, 'graphql'),
    filters: {},
    maxCalls: 60,
    deep: false,
    refresh: false,
    cache: false,
    redactPrivate: false,
    quotes: true,
    logger: l,
    shellEvents: [],
    now: NOW,
  });
  assert.ok(s);
  assert.equal(s!.meta.source, 'fixtures');
  assert.ok(s!.meta.apiCalls > 5 && s!.meta.apiCalls <= 60);
  assert.ok(s!.shame.items.length >= 20);
  assert.ok(lines[0].startsWith('GitHub: signed in as @octocat'));
  assert.ok(lines.some((x) => x.startsWith('GitHub: profile ✓')));
  assert.ok(lines.some((x) => x.startsWith('GitHub: done in')));
});

test('collectGitHubStats: gh missing / not authed -> undefined with a single log line', async () => {
  for (const [fail, msg] of [
    ['not-installed', /gh not installed/],
    ['auth', /gh auth login/],
  ] as const) {
    const { l, lines } = capture();
    const runner = createFixtureRunner({ fail: fail === 'not-installed' ? { version: 'not-installed' } : { user: 'auth' } });
    const s = await collectGitHubStats({ runner, filters: {}, maxCalls: 60, deep: false, refresh: false, cache: false, redactPrivate: false, quotes: true, logger: l, shellEvents: [], now: NOW });
    assert.equal(s, undefined);
    assert.equal(lines.length, 1);
    assert.match(lines[0], msg);
  }
});

test('collectGitHubStats never throws on unexpected runner failures', async () => {
  const runner = createFixtureRunner({ rest: { user: { login: LOGIN } }, graphql: { Profile: () => { throw new Error('kaboom'); } } });
  const s = await collectGitHubStats({ runner, filters: {}, maxCalls: 10, deep: false, refresh: false, cache: false, redactPrivate: false, quotes: true, logger: silent, shellEvents: [], now: NOW });
  assert.ok(s, 'falls back to REST and returns partial stats');
  assert.equal(s!.meta.source, 'fixtures');
});
