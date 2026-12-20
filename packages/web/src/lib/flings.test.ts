import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoryMonth } from '../api/types.ts';
import { flingSegments, repoShortName } from './flings.ts';

test('repoShortName drops the owner', () => {
  assert.equal(repoShortName('acme-inc/billing-api'), 'billing-api');
  assert.equal(repoShortName('no-owner'), 'no-owner');
  assert.equal(repoShortName('acme/'), 'acme/');
});

const m = (label: string, topRepo?: string): StoryMonth => ({
  label, from: '', to: '', full: true, contributions: 1, prsOpened: null, prsMerged: null, topRepo,
});

test('merges runs and marks the favourite', () => {
  const segs = flingSegments([m('Jan 2026', 'a/x'), m('Feb 2026', 'a/x'), m('Mar 2026', 'b/y'), m('Apr 2026'), m('May 2026', 'a/x')]);
  assert.deepEqual(segs.map((s) => [s.span, s.repo, s.months, s.favourite]), [
    ['Jan–Feb', 'a/x', 2, true],
    ['Mar', 'b/y', 1, false],
    ['Apr', undefined, 1, false],
    ['May', 'a/x', 1, true],
  ]);
});

test('no favourite when every repo led once', () => {
  assert.ok(flingSegments([m('Jan 2026', 'a/x'), m('Feb 2026', 'b/y')]).every((s) => !s.favourite));
});
