import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Receipt, Stats } from '../api/types.ts';
import { contrast } from './palette.ts';
import { mergedLater, PR_COLOURS, pullRequestCard, splitPullRequestLabel } from './pullRequestCard.ts';

const receipt: Receipt = {
  source: 'github',
  label: 'octocat/tool#12',
  title: 'Fix the thing',
  metric: 'merged 5s after opening',
  url: 'https://github.com/octocat/tool/pull/12',
};
const headline = 'Merged 5 seconds after opening. Diligent.';

test('the label splits into repo and number', () => {
  assert.deepEqual(splitPullRequestLabel('octocat/tool#12'), { repo: 'octocat/tool', number: '#12' });
  assert.deepEqual(splitPullRequestLabel('private-repo-3#4071'), { repo: 'private-repo-3', number: '#4071' });
  assert.deepEqual(splitPullRequestLabel('octocat/tool'), { repo: 'octocat/tool' });
  assert.deepEqual(splitPullRequestLabel('octocat/tool@a1b2c3d'), { repo: 'octocat/tool@a1b2c3d' });
});

test('the merge time comes from the metric, then the headline, and is never made up', () => {
  assert.equal(mergedLater('merged 5s after opening', headline), 'Merged 5 seconds later');
  assert.equal(mergedLater('merged 1s after opening', ''), 'Merged 1 second later');
  assert.equal(mergedLater('merged 0s after opening', 'Merged in under a second. Diligent.'), 'Merged less than a second later');
  assert.equal(mergedLater(undefined, 'Merged 13 seconds after opening.'), 'Merged 13 seconds later');
  assert.equal(mergedLater(undefined, 'Merged 1 second after opening. Diligent.'), 'Merged 1 second later');
  assert.equal(mergedLater(undefined, 'Merged in under a second. Diligent.'), 'Merged less than a second later');
  assert.equal(mergedLater('1,240 lines in 47s', 'Fast.'), 'Merged');
});

test('the card is the first receipt', () => {
  assert.deepEqual(pullRequestCard({ headline, receipts: [receipt] }), {
    title: 'Fix the thing',
    repo: 'octocat/tool',
    number: '#12',
    url: 'https://github.com/octocat/tool/pull/12',
    private: false,
    timeline: { opened: 'Opened this pull request', merged: 'Merged 5 seconds later' },
  });
  assert.equal(pullRequestCard({ headline, receipts: [{ ...receipt, private: true }] })?.private, true);
});

test('only an https url is a link', () => {
  assert.equal(pullRequestCard({ headline, receipts: [{ ...receipt, url: undefined }] })?.url, undefined);
  assert.equal(pullRequestCard({ headline, receipts: [{ ...receipt, url: 'javascript:alert(1)' }] })?.url, undefined);
});

test('no receipt or no title: no card', () => {
  assert.equal(pullRequestCard({ headline, receipts: [] }), null);
  assert.equal(pullRequestCard({ headline, receipts: [{ ...receipt, title: undefined }] }), null);
  assert.equal(pullRequestCard({ headline, receipts: [{ ...receipt, title: '  ' }] }), null);
});

test('the mock has a card for its blink-merge beat', () => {
  const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;
  const beat = mock.github!.story.acts.flatMap((a) => a.beats).find((b) => b.id === 'blink-merge');
  assert.ok(beat);
  const card = pullRequestCard(beat);
  assert.equal(card?.repo, 'octocat/tool');
  assert.equal(card?.timeline.merged, 'Merged 13 seconds later');
});

test('card text holds 4.5:1', () => {
  const c = PR_COLOURS;
  for (const text of [c.fg, c.muted, c.link]) assert.ok(contrast(text, c.bg) >= 4.5, text);
  assert.ok(contrast(c.onMerged, c.merged) >= 4.5);
});
