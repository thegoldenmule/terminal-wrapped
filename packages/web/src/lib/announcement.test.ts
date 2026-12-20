import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubStats, Stats } from '../api/types.ts';
import { announcement, plainText } from './announcement.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;

function totals(prsMerged: number | null, reviewsGiven: number | null, kind: GitHubStats['meta']['period']['kind'] = 'rolling'): GitHubStats {
  const g = structuredClone(mock.github!);
  g.totals.prsMerged = prsMerged;
  g.totals.reviewsGiven = reviewsGiven;
  g.meta.period.kind = kind;
  return g;
}

test('collaboration post: 20+ merges and reviews at most a quarter of them', () => {
  const post = announcement(totals(1234, 120))!;
  assert.deepEqual(post.lines, [
    'Collaboration is my love language. 🤝',
    "This year I merged **1,234** pull requests and reviewed **120** of my teammates'.",
    'Giving back matters. Agree?',
  ]);
  assert.equal(post.translation, 'I took 1,234. I gave back 120.');
  assert.equal(plainText(post.lines[0]), 'Collaboration is my love language. 🤝');

  // the edges: exactly a quarter, exactly 20, zero reviews
  assert.equal(announcement(totals(100, 25))!.translation, 'I took 100. I gave back 25.');
  assert.equal(announcement(totals(20, 5))!.translation, 'I took 20. I gave back 5.');
  assert.equal(announcement(totals(40, 0))!.translation, 'I took 40. I gave back 0.');
  assert.match(announcement(totals(40, 0, 'custom'))!.lines[1], /^Lately I merged/);
});

test('fallback: too few merges, too many reviews, or reviews unknown', () => {
  const fallback = (n: string) => ({
    lines: [`Humbled to share I merged **${n}** pull requests this year. 🙏 No further questions. Agree?`],
    translation: `${n}. That's the whole post.`,
  });
  assert.deepEqual(announcement(totals(912, 640)), fallback('912'), 'reviews over a quarter');
  assert.deepEqual(announcement(totals(101, 26)), fallback('101'), 'one over a quarter');
  assert.deepEqual(announcement(totals(1500, null)), fallback('1,500'), 'reviews unknown');
  assert.deepEqual(announcement(totals(19, 0)), fallback('19'), 'under 20 merges');
  assert.equal(announcement(totals(1, null))!.lines[0], 'Humbled to share I merged **1** pull request this year. 🙏 No further questions. Agree?');
  assert.equal(announcement(totals(1, null))!.translation, "1. That's the whole post.");
  assert.match(announcement(totals(5, null, 'custom'))!.lines[0], / pull requests lately\. /);
});

test('no merges: no post', () => {
  assert.equal(announcement(totals(0, 3)), null);
  assert.equal(announcement(totals(null, 3)), null);
});
