import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubStats, Stats } from '../api/types.ts';
import { announcement, plainText } from './announcement.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

function gh(prsMerged: number | null): GitHubStats {
  const g = structuredClone(mock.github!);
  g.totals.prsMerged = prsMerged;
  return g;
}

test('intro: plural, with en-US thousands separators', () => {
  const post = announcement(gh(1234))!;
  assert.deepEqual(post, { intro: '**1,234** blindly merged pull requests taught me 3 things about B2B sales:' });
  assert.equal(plainText(post.intro), '1,234 blindly merged pull requests taught me 3 things about B2B sales:');
  assert.equal(announcement(gh(40))!.intro, '**40** blindly merged pull requests taught me 3 things about B2B sales:');
});

test('intro: one merge says "pull request"', () => {
  assert.equal(announcement(gh(1))!.intro, '**1** blindly merged pull request taught me 3 things about B2B sales:');
});

test('no merges: no post', () => {
  assert.equal(announcement(gh(0)), null);
  assert.equal(announcement(gh(null)), null);
});
