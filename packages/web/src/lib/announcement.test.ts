import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Basis, GitHubStats, Stats } from '../api/types.ts';
import { announcement, plainText } from './announcement.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

/** `cowboy`: the unreviewed self-merges offense, or none. */
function gh(prsMerged: number | null, cowboy?: { count: number; basis: Basis }): GitHubStats {
  const g = structuredClone(mock.github!);
  g.totals.prsMerged = prsMerged;
  const item = g.shame.items.find((i) => i.id === 'cowboy-merge')!;
  g.shame.items = g.shame.items.filter((i) => i !== item);
  if (cowboy) g.shame.items.push({ ...item, ...cowboy });
  return g;
}

test('intro: plural, with en-US thousands separators', () => {
  const post = announcement(gh(2000, { count: 1234, basis: 'exact' }))!;
  assert.deepEqual(post, { intro: '**1,234** blindly merged pull requests taught me 3 things about B2B sales:' });
  assert.equal(plainText(post.intro), '1,234 blindly merged pull requests taught me 3 things about B2B sales:');
});

test('intro: "blindly" only with an exact count of unreviewed self-merges, else every merge without the word', () => {
  assert.equal(announcement(gh(50, { count: 40, basis: 'exact' }))!.intro, '**40** blindly merged pull requests taught me 3 things about B2B sales:');
  assert.equal(announcement(gh(50, { count: 40, basis: 'sample' }))!.intro, '**50** merged pull requests taught me 3 things about B2B sales:');
  assert.equal(announcement(gh(12))!.intro, '**12** merged pull requests taught me 3 things about B2B sales:');
  assert.equal(announcement(gh(null, { count: 40, basis: 'exact' }))!.intro, '**40** blindly merged pull requests taught me 3 things about B2B sales:');
});

test('intro: one merge says "pull request"', () => {
  assert.equal(announcement(gh(1))!.intro, '**1** merged pull request taught me 3 things about B2B sales:');
  assert.equal(announcement(gh(9, { count: 1, basis: 'exact' }))!.intro, '**1** blindly merged pull request taught me 3 things about B2B sales:');
});

test('no merges: no post', () => {
  assert.equal(announcement(gh(0)), null);
  assert.equal(announcement(gh(null)), null);
  assert.equal(announcement(gh(null, { count: 40, basis: 'sample' })), null);
});
