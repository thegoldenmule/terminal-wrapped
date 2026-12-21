import { strict as assert } from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import { test } from 'node:test';
import type { GitHubStats, Receipt } from '../analytics/models';
import type { Logger } from '../util/logger';
import { LOGIN, makeCtx, NOW, PERIOD, RANGE } from './__fixtures__/factories';
import { buildSampleDataset, PLANTED_TOKEN } from './__fixtures__/sampleDataset';
import { DETECTORS, runDetectors } from './detectors/registry';
import { buildGitHubStats, collectGitHubStats, type CollectGitHubOptions } from './index';
import { createFixtureRunner } from './runner/fixtureRunner';
import { scoreGitHub } from './score';
import type { GitHubDataset } from './types';

process.env.TZ = 'UTC';

const FIX = join(__dirname, '__fixtures__');
const silent: Logger = { log: () => {}, warn: () => {}, error: () => {}, verbose: () => {} };
const capture = () => {
  const lines: string[] = [];
  const l: Logger = { log: (...a) => lines.push(a.join(' ')), warn: (...a) => lines.push(a.join(' ')), error: () => {}, verbose: () => {} };
  return { l, lines };
};

const build = (ds: GitHubDataset, o: { quotes?: boolean; redactPrivate?: boolean; isViewer?: boolean } = {}): GitHubStats =>
  buildGitHubStats(ds, {
    range: RANGE,
    now: NOW,
    isViewer: o.isViewer ?? true,
    deep: false,
    quotes: o.quotes ?? true,
    redactPrivate: o.redactPrivate ?? false,
  });

const collect = (o: Partial<CollectGitHubOptions>) =>
  collectGitHubStats({
    filters: {},
    maxCalls: 60,
    deep: false,
    refresh: false,
    cache: false,
    redactPrivate: false,
    quotes: true,
    logger: silent,
    shellEvents: [],
    ...o,
  });

/** Every receipt a detector produced, as buildGitHubStats would see it. */
function draftReceipts(ds: GitHubDataset, o: { quotes?: boolean; redactPrivate?: boolean } = {}): Receipt[] {
  return runDetectors(ds, makeCtx(ds, o)).items.flatMap((i) => i.receipts);
}

test('dataset.sample.json is up to date with sampleDataset.ts', () => {
  const onDisk = JSON.parse(readFileSync(join(FIX, 'dataset.sample.json'), 'utf8'));
  assert.deepEqual(onDisk, JSON.parse(JSON.stringify(buildSampleDataset())), 'run: npx tsx src/github/__fixtures__/generate.ts');
});

test('sample dataset: calendar, months and totals agree', () => {
  const ds = buildSampleDataset();
  const c = ds.contributions!;
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  assert.equal(c.calendar.length, 365);
  assert.equal(c.calendar[0].date, PERIOD.from);
  assert.equal(c.calendar[364].date, PERIOD.to);
  assert.equal(sum(c.calendar.map((d) => d.count)), c.total);
  assert.equal(ds.months!.length, 13);
  assert.equal(sum(ds.months!.map((m) => m.commits)), c.commits);
  assert.equal(sum(ds.months!.map((m) => m.restricted)), c.restricted);
  assert.equal(sum(ds.monthlyPrs!.map((m) => m.opened)), ds.counts!.prsOpened);
  assert.equal(sum(ds.monthlyPrs!.map((m) => m.merged)), ds.counts!.prsMerged);
  assert.deepEqual(ds.months!.map((m) => m.full), [false, ...Array(11).fill(true), false]);
});

test('every detector fires on the sample dataset, and every charge is ranked', () => {
  const ds = buildSampleDataset();
  const { items } = runDetectors(ds, makeCtx(ds));
  const ids = new Set(items.map((i) => i.id));
  assert.deepEqual(DETECTORS.map((d) => d.id).filter((id) => !ids.has(id)), []);
  const ranked = build(ds).shame.items;
  assert.equal(ranked.length, DETECTORS.length);
  assert.deepEqual(ranked.map((i) => i.rank), ranked.map((_, i) => i + 1));
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].contribution >= ranked[i].contribution);
  for (const i of ranked) {
    assert.ok(i.shareLine, i.id);
    assert.equal(i.tier, i.rank <= 3 ? 'count' : i.rank <= 9 ? 'charge' : 'misdemeanor');
    if (i.basis === 'sample') assert.ok(i.footnote, `${i.id} needs a footnote`);
  }
});

test('buildGitHubStats: meta, exact totals, calendar, story, ranked charges, persona and tally', () => {
  const ds = buildSampleDataset();
  const s = build(ds);
  assert.equal(s.meta.login, LOGIN);
  assert.equal(s.meta.isViewer, true);
  assert.deepEqual(s.meta.period, PERIOD);
  assert.deepEqual(s.meta.coverage, ds.coverage);
  assert.equal(s.totals.contributions, ds.contributions!.total);
  assert.equal(s.totals.prsOpened, ds.counts!.prsOpened);
  assert.equal(s.totals.reviewsGiven, null, 'some contributions are in repos GitHub will not name, reviews included');
  assert.equal(s.calendar.length, 365);
  assert.ok(!('weekday' in s.calendar[0]));
  assert.ok(s.story.acts.length >= 4, 'acceptance: a story with 4+ acts');
  assert.equal(s.story.months.length, 13);
  assert.match(s.story.closing, /^\d+ things we couldn't help noticing\. Worst first\.$/);
  assert.notEqual(s.shame.persona.id, 'clean');
  assert.ok(s.shame.callbacks.length >= 1 && s.shame.callbacks.length <= 3);
  assert.ok(s.shame.score >= 0 && s.shame.score <= 100);
  const t = s.shame.wrongTally;
  assert.equal(t.total, t.reverted + t.selfReverts + t.concessions + t.notPlanned + t.changesRequested);
  const json = JSON.stringify(s);
  for (const key of ['shell', 'highlights', 'avatarUrl', 'accountCreatedAt', 'commitMessages', 'facts']) {
    assert.ok(!json.includes(`"${key}":`), key);
  }
});

test('a dismissed case has no wrong tally, even when the data shows change requests and reverts', () => {
  const ds = buildSampleDataset();
  const ctx = makeCtx(ds);
  const withCharges = scoreGitHub(runDetectors(ds, ctx).items, ds, ctx);
  assert.ok(withCharges.wrongTally.total > 0, 'the sample dataset has a tally to hide');
  // Without charges the same data would still produce that tally; a clean persona hides it.
  const none = scoreGitHub([], ds, ctx);
  assert.equal(none.persona.id, 'clean');
  assert.deepEqual(none.items, []);
  assert.deepEqual(none.wrongTally, { total: 0, reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0 });
});

/** Every login in the dataset that is neither the user nor a bot. */
function otherLogins(ds: GitHubDataset): string[] {
  const out = new Set<string>();
  const add = (l?: string) => l && out.add(l);
  for (const pr of [...(ds.authoredPrs ?? []), ...(ds.reviewedPrs ?? []), ...(ds.openAuthoredPrs ?? []), ...(ds.pendingReviewRequests ?? [])]) {
    add(pr.author);
    add(pr.mergedBy);
    pr.reviews.forEach((r) => add(r.author));
    Object.keys(pr.reviewRequestedAt ?? {}).forEach(add);
    (pr.revertedBy ?? []).forEach((r) => add(r.author));
  }
  for (const i of ds.issues ?? []) i.comments.forEach((c) => add(c.author));
  return [...out].filter((l) => l.toLowerCase() !== LOGIN && !/\[bot\]$|^(dependabot|renovate|github-actions)/i.test(l));
}

/** Free text the user (or someone else) wrote: commit subjects, titles, comment and review bodies. */
function userTexts(ds: GitHubDataset): string[] {
  const out: string[] = [];
  for (const c of ds.commits ?? []) out.push(c.message.split('\n')[0]);
  for (const pr of [...(ds.authoredPrs ?? []), ...(ds.reviewedPrs ?? []), ...(ds.openAuthoredPrs ?? []), ...(ds.pendingReviewRequests ?? [])]) {
    out.push(pr.title);
    for (const r of pr.reviews) if (r.body) out.push(r.body);
  }
  for (const i of ds.issues ?? []) out.push(i.title);
  for (const c of ds.comments ?? []) out.push(c.body, c.title);
  for (const r of ds.repos ?? []) if (r.description) out.push(r.description);
  for (const m of ds.shell?.commitMessages ?? []) out.push(m.message);
  return [...new Set(out.map((t) => t.trim()).filter((t) => t.length >= 8))];
}

/** All copy the page or a share card shows, with where it came from. */
function copyOf(s: GitHubStats): { where: string; text: string; shareable?: boolean; userTextFree?: boolean }[] {
  const out: { where: string; text: string; shareable?: boolean; userTextFree?: boolean }[] = [];
  for (const i of s.shame.items) {
    out.push({ where: `${i.id}.title`, text: i.title, shareable: true, userTextFree: true });
    out.push({ where: `${i.id}.stat`, text: i.stat, shareable: true, userTextFree: true });
    out.push({ where: `${i.id}.shareLine`, text: i.shareLine, shareable: true, userTextFree: true });
    out.push({ where: `${i.id}.summary`, text: i.summary, userTextFree: true });
    if (i.footnote) out.push({ where: `${i.id}.footnote`, text: i.footnote, userTextFree: true });
    if (i.metric) out.push({ where: `${i.id}.metric`, text: i.metric.label, userTextFree: true });
    i.receipts.forEach((r, k) => r.metric && out.push({ where: `${i.id}.receipts[${k}].metric`, text: r.metric }));
  }
  out.push({ where: 'opening', text: `${s.story.opening.headline} ${s.story.opening.body}`, userTextFree: true });
  out.push({ where: 'closing', text: s.story.closing, userTextFree: true });
  for (const a of s.story.acts) {
    out.push({ where: `${a.id}.intro`, text: `${a.title} ${a.intro}`, userTextFree: true });
    for (const b of a.beats) {
      out.push({ where: `${b.id}.headline`, text: b.headline, userTextFree: true });
      if (b.body) out.push({ where: `${b.id}.body`, text: b.body, userTextFree: true });
      if (b.footnote) out.push({ where: `${b.id}.footnote`, text: b.footnote, userTextFree: true });
    }
  }
  s.shame.callbacks.forEach((c, k) => out.push({ where: `callbacks[${k}]`, text: c, userTextFree: true }));
  const p = s.shame.persona;
  out.push({ where: 'persona', text: [p.name, p.line, p.sentence, p.sideOf ?? ''].join(' '), shareable: true, userTextFree: true });
  return out;
}

test('truth rule 5: no login other than the user and bots in any copy or metric', () => {
  const ds = buildSampleDataset();
  const logins = otherLogins(ds);
  assert.ok(logins.includes('alice') && logins.includes('erin'), 'the sample has other people in it');
  for (const s of [build(ds), build(ds, { quotes: false }), build(ds, { redactPrivate: true })]) {
    for (const { where, text } of copyOf(s)) {
      for (const l of logins) {
        // repo names may carry an owner ("alice/x"); a bare login or @mention may not appear
        assert.doesNotMatch(text, new RegExp(`(^|[^\\w/.-])@?${l}($|[^\\w/-])`, 'i'), `${where} names ${l}: ${text}`);
      }
    }
  }
});

test('truth rule 7: no user-written text in title, stat, summary, headline, body or callbacks', () => {
  const ds = buildSampleDataset();
  const texts = userTexts(ds);
  assert.ok(texts.length > 20);
  for (const { where, text, userTextFree } of copyOf(build(ds))) {
    if (!userTextFree) continue;
    for (const t of texts) assert.ok(!text.toLowerCase().includes(t.toLowerCase()), `${where} quotes "${t}"`);
  }
});

test('acceptance: title, stat and share line hold no repo name, login, receipt title or quote', () => {
  const ds = buildSampleDataset();
  const s = build(ds);
  const repoNames = new Set<string>();
  for (const i of s.shame.items) for (const r of i.receipts) if (r.source === 'github') repoNames.add(r.label.replace(/[#@].*$/, ''));
  const forbidden = [...repoNames, ...repoNames].flatMap((n) => [n, n.split('/')[1]]).filter((x) => x && x.length > 3);
  forbidden.push(LOGIN, ...otherLogins(ds));
  for (const i of s.shame.items) for (const r of i.receipts) for (const t of [r.title, r.quote]) if (t && t.length >= 8) forbidden.push(t);
  for (const { where, text, shareable } of copyOf(s)) {
    if (!shareable || where === 'persona') continue;
    for (const f of forbidden) assert.ok(!text.toLowerCase().includes(f.toLowerCase()), `${where} contains "${f}"`);
  }
});

test('truth rule 6: no "1 ... s" plurals; truth rule 1: sample claims never say never or always', () => {
  const s = build(buildSampleDataset());
  for (const { where, text } of copyOf(s)) assert.doesNotMatch(text, /(^|[^\d.,])1 (PRs|commits|contributions|days|reviews|repos|charges|stars|issues|times)\b/, where);
  for (const i of s.shame.items.filter((x) => x.basis === 'sample')) assert.doesNotMatch(i.summary, /\b(never|always|biggest)\b/i, i.id);
  for (const b of s.story.acts.flatMap((a) => a.beats).filter((x) => x.basis === 'sample')) assert.doesNotMatch(`${b.headline} ${b.body}`, /\b(never|always|biggest)\b/i, b.id);
});

test('totals are null, not zero, when GitHub reported nothing', () => {
  const ds = { ...buildSampleDataset(), contributions: null, counts: null };
  const s = build(ds);
  assert.deepEqual(Object.values(s.totals), Array(8).fill(null));
  assert.deepEqual(s.calendar, []);
});

test('a planted ghp_ token never appears in the output', () => {
  const ds = buildSampleDataset({ plantToken: true });
  for (const out of [JSON.stringify(build(ds)), JSON.stringify(draftReceipts(ds))]) {
    assert.ok(!out.includes(PLANTED_TOKEN));
    assert.ok(!/ghp_[A-Za-z0-9]{20,}/.test(out));
  }
});

test('--no-quotes: no quote key anywhere', () => {
  const ds = buildSampleDataset();
  assert.ok(!JSON.stringify(build(ds, { quotes: false })).includes('"quote"'));
  assert.ok(draftReceipts(ds, { quotes: false }).every((r) => !('quote' in r)));
  assert.ok(draftReceipts(ds).some((r) => r.quote));
});

test('Receipt.private marks private repos; redaction also aliases them and drops titles, urls and quotes', () => {
  const ds = buildSampleDataset({ plantToken: true });
  const plain = draftReceipts(ds).filter((r) => r.label.includes('secret-sauce'));
  assert.ok(plain.length > 0 && plain.every((r) => r.private === true));
  assert.ok(draftReceipts(ds).filter((r) => r.label.startsWith('acme/')).every((r) => !('private' in r)));

  const redacted = draftReceipts(ds, { redactPrivate: true });
  assert.ok(!JSON.stringify(redacted).includes('secret-sauce'));
  assert.ok(!JSON.stringify(redacted).includes('Top secret launch plan'));
  const priv = redacted.filter((r) => r.label.startsWith('private-repo-'));
  assert.ok(priv.length > 0);
  for (const r of priv) {
    assert.equal(r.private, true);
    assert.equal(r.url, undefined);
    assert.equal(r.title, undefined);
    assert.equal(r.quote, undefined);
  }
  const s = build(ds, { redactPrivate: true });
  assert.equal(s.meta.redactedPrivate, true);
  assert.ok(!JSON.stringify(s).includes('secret-sauce'));
});

test('privacy: repos named only in monthly leaders are known private; unknown names are treated as private', () => {
  const ds = buildSampleDataset();
  const ctx = makeCtx({ ...ds, repos: [], authoredPrs: [], commits: [], comments: [] }, { redactPrivate: true });
  assert.equal(ctx.isPrivate(`${LOGIN}/secret-sauce`), true);
  assert.match(ctx.repoName(`${LOGIN}/secret-sauce`), /^private-repo-\d+$/);
  assert.equal(ctx.repoName('acme/api'), 'acme/api');
  assert.equal(ctx.isPrivate('nobody/never-seen'), true);
});

test('collectGitHubStats via --gh-fixtures dir: full pipeline, clock from now.json, progress lines', async () => {
  const { l, lines } = capture();
  const s = await collect({ fixturesDir: join(FIX, 'graphql'), logger: l });
  assert.ok(s);
  assert.equal(s!.meta.source, 'fixtures');
  assert.deepEqual(s!.meta.period, PERIOD, 'now.json sets the clock');
  assert.ok(s!.meta.apiCalls > 5 && s!.meta.apiCalls <= 60);
  assert.equal(s!.calendar.length, 365);
  assert.ok(lines[0].startsWith('GitHub: signed in as @octocat'));
  assert.ok(lines.some((x) => x.startsWith('GitHub: profile ✓')));
  assert.ok(lines.some((x) => x.startsWith('GitHub: done in')));
});

test('--gh-user: someone else is not the viewer; the same login in any case is the viewer', async () => {
  const shellEvents = [{ command: 'gh pr merge 1 --admin', argv: ['gh', 'pr', 'merge', '1', '--admin'], rawLine: '', shell: 'zsh' as const, timestamp: new Date('2026-11-01T10:00:00Z') }];
  const other = await collect({ fixturesDir: join(FIX, 'graphql'), login: 'someone-else', shellEvents });
  assert.equal(other!.meta.isViewer, false);
  assert.equal(other!.meta.login, 'someone-else');
  const self = await collect({ fixturesDir: join(FIX, 'graphql'), login: 'OctoCat', shellEvents });
  assert.equal(self!.meta.isViewer, true);
  assert.equal(self!.meta.login, LOGIN);
});

test('collectGitHubStats: gh missing / not authed -> undefined with a single log line', async () => {
  for (const [fail, msg] of [
    ['not-installed', /gh not installed/],
    ['auth', /gh auth login/],
  ] as const) {
    const { l, lines } = capture();
    const runner = createFixtureRunner({ fail: fail === 'not-installed' ? { version: 'not-installed' } : { user: 'auth' } });
    const s = await collect({ runner, logger: l, now: NOW });
    assert.equal(s, undefined);
    assert.equal(lines.length, 1);
    assert.match(lines[0], msg);
  }
});

test('collectGitHubStats never throws on unexpected runner failures', async () => {
  const runner = createFixtureRunner({ rest: { user: { login: LOGIN } }, graphql: { Profile: () => { throw new Error('kaboom'); } } });
  const s = await collect({ runner, maxCalls: 10, now: NOW });
  assert.ok(s, 'falls back to REST and returns partial stats');
  assert.equal(s!.meta.source, 'fixtures');
  assert.deepEqual(s!.calendar, [], 'no calendar in REST mode');
});
