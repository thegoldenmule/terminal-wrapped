import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubStats, Stats } from '../api/types.ts';
import { announcement, linkedInShareUrl, plainText } from './announcement.ts';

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

test('LinkedIn share: composer URL with the plain intro, encoded', () => {
  const url = linkedInShareUrl(announcement(gh(1234))!.intro);
  assert.equal(
    url,
    'https://www.linkedin.com/feed/?shareActive=true&text=1%2C234%20blindly%20merged%20pull%20requests%20taught%20me%203%20things%20about%20B2B%20sales%3A',
  );
  assert.equal(
    new URL(url).searchParams.get('text'),
    '1,234 blindly merged pull requests taught me 3 things about B2B sales:',
  );
  assert.ok(!url.includes('**') && !url.includes('%2A'));
});
