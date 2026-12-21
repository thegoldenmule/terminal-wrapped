import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubShameId, GitHubStats, ShameItem, Stats } from '../api/types.ts';
import { announcement, LESSONS, MAX_LESSONS, plainText } from './announcement.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

function item(id: GitHubShameId, rank: number, extra: Partial<ShameItem> = {}): ShameItem {
  return {
    id,
    title: `T ${id}`,
    stat: `${rank * 7} widgets`,
    summary: '',
    shareLine: `Share ${id}`,
    count: 3,
    severity: 2,
    receipts: [],
    basis: 'exact',
    contribution: 20 - rank,
    rank,
    tier: 'charge',
    ...extra,
  };
}

function gh(prsMerged: number | null, items: ShameItem[], kind: GitHubStats['meta']['period']['kind'] = 'rolling'): GitHubStats {
  const g = structuredClone(mock.github!);
  g.totals.prsMerged = prsMerged;
  g.shame.items = items;
  g.meta.period.kind = kind;
  return g;
}

const claude = item('ai-coauthor', 9, { metric: { label: 'mention Claude', value: 50, unit: '%' } });

test('leadership post: best rank first, at most three lessons, each with its own stat', () => {
  // out of rank order on purpose; four mapped ones, so the worst-ranked is dropped
  const items = [
    item('stale-prs', 6),
    item('merged-red', 2),
    item('friday-merges', 8),
    item('cowboy-merge', 1),
    item('ghost-towns', 4),
    claude,
  ];
  const post = announcement(gh(1234, items))!;
  assert.equal(post.intro, '**1,234** merged pull requests taught me three things about leadership: 🧵');
  assert.equal(plainText(post.intro), '1,234 merged pull requests taught me three things about leadership: 🧵');
  assert.equal(post.lessons.length, MAX_LESSONS);
  assert.deepEqual(post.lessons, [
    { lesson: LESSONS['cowboy-merge'], stat: '7 widgets' },
    { lesson: LESSONS['merged-red'], stat: '14 widgets' },
    { lesson: LESSONS['ghost-towns'], stat: '28 widgets' },
  ]);
  assert.equal(post.outro, 'Agree?');
  assert.equal(post.reactions, 'Claude and 0 others');
});

test('sampled items and ids without a lesson are skipped; two lessons say "two"', () => {
  const items = [
    item('cowboy-merge', 1, { basis: 'sample', footnote: 'sampled' }),
    item('typos', 2),
    item('late-night', 3),
    item('force-pushes', 4),
    item('admin-merges', 5),
  ];
  const post = announcement(gh(40, items))!;
  assert.equal(post.intro, '**40** merged pull requests taught me two things about leadership: 🧵');
  assert.deepEqual(post.lessons.map((l) => l.lesson), [LESSONS['force-pushes'], LESSONS['admin-merges']]);
});

test('one merge: "pull request", singular', () => {
  const post = announcement(gh(1, [item('stale-prs', 1), item('rubber-stamp', 2)]))!;
  assert.equal(post.intro, '**1** merged pull request taught me two things about leadership: 🧵');
  assert.equal(announcement(gh(1, []))!.intro, 'Humbled to share I merged **1** pull request this year. 🚀');
});

test('fallback: fewer than two lessons', () => {
  const fallback = {
    intro: 'Humbled to share I merged **912** pull requests this year. 🚀',
    lessons: [],
    outro: "Couldn't have done it without my incredible team.",
    reactions: 'You and 0 others',
  };
  assert.deepEqual(announcement(gh(912, [])), fallback, 'no offenses');
  assert.deepEqual(announcement(gh(912, [item('ghost-towns', 1)])), fallback, 'one lesson');
  assert.deepEqual(
    announcement(gh(912, [item('ghost-towns', 1), item('stale-prs', 2, { basis: 'sample', footnote: 'sampled' })])),
    fallback,
    'the second is sampled',
  );
  assert.equal(announcement(gh(5, [], 'custom'))!.intro, 'Humbled to share I merged **5** pull requests lately. 🚀');
});

test('reactions: the AI by its metric label, else Your AI, else You', () => {
  const two = [item('ghost-towns', 1), item('stale-prs', 2)];
  assert.equal(announcement(gh(10, [...two, claude]))!.reactions, 'Claude and 0 others');
  assert.equal(announcement(gh(10, [claude]))!.reactions, 'Claude and 0 others', 'the fallback too');
  assert.equal(
    announcement(gh(10, [...two, item('ai-coauthor', 3, { metric: { label: 'something else', value: 1 } })]))!.reactions,
    'Your AI and 0 others',
  );
  assert.equal(announcement(gh(10, two))!.reactions, 'You and 0 others');
});

test('no merges: no post', () => {
  assert.equal(announcement(gh(0, [item('ghost-towns', 1), item('stale-prs', 2)])), null);
  assert.equal(announcement(gh(null, [item('ghost-towns', 1), item('stale-prs', 2)])), null);
});
