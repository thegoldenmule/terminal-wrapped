import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { mergeSourceStats, buildWrongTally } from './merge';
import { calculateStats } from './index';
import { computeShameScore } from './shameScore';
import type { ClaudeStats, GitHubStats, ShameItem, SourceId, Highlight } from './models';
import type { CommandEvent } from '../history/models';

function item(id: string, source: SourceId, severity: 1 | 2 | 3, count: number): ShameItem {
  return { id, source, title: id, stat: `${count}`, summary: '', count, severity, receipts: [] };
}
const hl = (id: string): Highlight => ({ id, title: id, description: id });

function fakeClaude(items: ShameItem[], selfCorrections = { count: 0, youWereRight: 0 }): ClaudeStats {
  return {
    embarrassing: { selfCorrections: { ...selfCorrections, receipts: [] } },
    shame: { items, score: 0, scoreLabel: 'Squeaky Clean' },
    highlights: [hl('claude-tokens')],
  } as unknown as ClaudeStats;
}

function fakeGitHub(items: ShameItem[], wrong: Partial<GitHubStats['shame']['wrongTally']> = {}): GitHubStats {
  const wrongTally = { total: 0, reverted: 0, selfReverts: 0, concessions: 0, notPlanned: 0, changesRequested: 0, ...wrong };
  return {
    shame: { items, score: 0, scoreLabel: 'Squeaky Clean', wrongTally },
    highlights: [hl('gh-rubber-stamp')],
  } as unknown as GitHubStats;
}

const ev = (command: string): CommandEvent => ({ command, argv: command.split(' '), rawLine: command, shell: 'zsh' });

describe('calculateStats with no events', () => {
  test('is safe and NaN-free', () => {
    const stats = calculateStats([]);
    assert.equal(stats.meta.totalCommands, 0);
    assert.deepEqual(stats.topCommands, []);
    assert.equal(stats.activityByHour.length, 24);
    assert.ok(!JSON.stringify(stats).includes('NaN'));
    assert.ok(!JSON.stringify(stats).includes('null'));
    assert.deepEqual(stats.meta.sources, { shell: false, claude: false, github: false });
  });
});

describe('mergeSourceStats', () => {
  test('no sources: sources flags, no shame, highlights tagged shell', () => {
    const stats = mergeSourceStats(calculateStats([ev('git status'), ev('ls')]), {});
    assert.deepEqual(stats.meta.sources, { shell: true, claude: false, github: false });
    assert.equal(stats.shame, undefined);
    assert.equal(stats.claude, undefined);
    assert.equal(stats.github, undefined);
    assert.ok(stats.highlights.every((h) => h.source === 'shell'));
  });

  test('combines items, score, wrongTally and highlights across sources', () => {
    const cItems = [item('temper', 'claude', 2, 37), item('typos', 'claude', 1, 9)];
    const gItems = [item('rubber-stamp', 'github', 3, 4), item('ghost-towns', 'github', 2, 3)];
    const claude = fakeClaude(cItems, { count: 14, youWereRight: 3 });
    const github = fakeGitHub(gItems, { total: 7, reverted: 2, selfReverts: 1, concessions: 4, notPlanned: 0 });

    const stats = mergeSourceStats(calculateStats([]), { claude, github });

    assert.deepEqual(stats.meta.sources, { shell: false, claude: true, github: true });
    assert.equal(stats.claude, claude);
    assert.equal(stats.github, github);
    assert.ok(stats.shame);
    const shame = stats.shame!;
    // sorted severity desc, then count desc; same object identity as per-source items
    assert.deepEqual(shame.items.map((i) => `${i.source}:${i.id}`), [
      'github:rubber-stamp', 'claude:temper', 'github:ghost-towns', 'claude:typos',
    ]);
    assert.equal(shame.items[0], gItems[0]);
    assert.equal(shame.items[1], cItems[0]);
    // combined score: raw / sqrt(2 sources)
    assert.equal(shame.score, computeShameScore([...cItems, ...gItems], {}, { sourceCount: 2 }));
    assert.ok(shame.score < computeShameScore([...cItems, ...gItems]));
    assert.equal(typeof shame.scoreLabel, 'string');

    assert.equal(shame.wrongTally.github, 7);
    assert.equal(shame.wrongTally.claude, 17);
    assert.equal(shame.wrongTally.total, 24);
    assert.deepEqual(shame.wrongTally.breakdown, [
      { label: 'Admitted to Claude you were wrong', count: 14 },
      { label: 'Admitted you were wrong on GitHub', count: 4 },
      { label: 'Told Claude it was right', count: 3 },
      { label: 'PRs reverted', count: 2 },
      { label: 'Commits you reverted yourself', count: 1 },
    ]);

    const ids = stats.highlights.map((h) => `${h.source}:${h.id}`);
    assert.ok(ids.includes('claude:claude-tokens'));
    assert.ok(ids.includes('github:gh-rubber-stamp'));
    assert.ok(ids.indexOf('claude:claude-tokens') < ids.indexOf('github:gh-rubber-stamp'));
  });

  test('single source: shame present with plain score', () => {
    const cItems = [item('temper', 'claude', 2, 10)];
    const stats = mergeSourceStats(calculateStats([]), { claude: fakeClaude(cItems) });
    assert.equal(stats.shame!.score, computeShameScore(cItems));
    assert.equal(stats.shame!.wrongTally.total, 0);
    assert.deepEqual(stats.meta.sources, { shell: false, claude: true, github: false });
  });

  test('shame omitted when no items and wrongTally is 0; kept when only wrongTally', () => {
    let stats = mergeSourceStats(calculateStats([]), { claude: fakeClaude([]), github: fakeGitHub([]) });
    assert.equal(stats.shame, undefined);
    stats = mergeSourceStats(calculateStats([]), { claude: fakeClaude([], { count: 2, youWereRight: 0 }) });
    assert.ok(stats.shame);
    assert.equal(stats.shame!.items.length, 0);
    assert.equal(stats.shame!.wrongTally.total, 2);
  });

  test('github total falls back to the sum of fields', () => {
    const t = buildWrongTally({ github: fakeGitHub([], { total: 0, reverted: 1, changesRequested: 5 }) });
    assert.equal(t.github, 6);
    assert.deepEqual(t.breakdown, [
      { label: 'Rounds of changes requested', count: 5 },
      { label: 'PRs reverted', count: 1 },
    ]);
  });
});
