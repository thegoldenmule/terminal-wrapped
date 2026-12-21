import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GitHubShameId, ShameItem } from '../api/types.ts';
import { PRACTICE_TEXT, PRACTICES_MAX, practicesFollowed } from './practices.ts';
import { COPY } from './copy.ts';
import { OFFENSE_THEMES } from './themes.ts';

function item(id: GitHubShameId, rank: number): ShameItem {
  return {
    id,
    title: `T ${id}`,
    stat: `${rank * 3} things`,
    summary: '',
    shareLine: `Share ${id}`,
    count: 3,
    severity: 2,
    receipts: [],
    basis: 'exact',
    contribution: 10 - rank,
    rank,
    tier: 'charge',
  };
}

const ids = (h: ShameItem, items: ShameItem[]) => practicesFollowed(h, items).map((r) => r.item.id);

test('practicesFollowed: the hero first, then the rest by rank', () => {
  const hero = item('merged-red', 5);
  const items = [item('friday-merges', 9), hero, item('force-pushes', 2)];
  assert.deepEqual(ids(hero, items), ['merged-red', 'force-pushes', 'friday-merges']);
  assert.deepEqual(
    practicesFollowed(hero, items).map((r) => r.text),
    ['Red means ship it.', 'If git objects, --force.', 'Ship Friday. Log off.'],
  );
});

test('practicesFollowed: at most 4 practices', () => {
  const hero = item('late-night', 1);
  const items = [hero, item('reverted', 2), item('red-pr-rate', 3), item('ci-babysitter', 4), item('admin-merges', 5), item('merged-red', 6)];
  assert.equal(PRACTICES_MAX, 4);
  assert.deepEqual(ids(hero, items), ['late-night', 'reverted', 'red-pr-rate', 'ci-babysitter']);
});

test('practicesFollowed: ids without a practice are skipped, the hero too', () => {
  const hero = item('typos', 1);
  const items = [hero, item('stale-prs', 2), item('reverted', 3)];
  assert.deepEqual(ids(hero, items), ['reverted']);
  assert.deepEqual(ids(item('typos', 1), []), []);
});

test('every Vibe Coding Best Practices offense has a practice, and nothing else does', () => {
  const rules = OFFENSE_THEMES.find((t) => t.id === 'rules')!;
  assert.deepEqual(Object.keys(PRACTICE_TEXT).sort(), [...rules.offenses].sort());
});

test('the best practices words pass the banned-word scan', () => {
  const banned = /\b(roast\w*|prosecut\w*|witness\w*|testimony|verdict|sentenc\w*|felony|misdemeanor|mugshot|exhibit|evidence|guilty|court|trial|defendant|alibi|docket|confession)\b/i;
  for (const text of [...Object.values(PRACTICE_TEXT), COPY.practicesTitle('2026'), COPY.practicesPunchline, COPY.practicesHeading('2026')]) assert.ok(!banned.test(text!), text);
});
