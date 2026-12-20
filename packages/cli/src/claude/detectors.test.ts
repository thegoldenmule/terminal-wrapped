process.env.TZ = 'UTC';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildContext } from './context';
import type { ClaudeMessage } from './models';
import { buildSessions } from './sessions';
import { detectRageRetries, detectVague, detectAbandonedProjects, detectInterruptions } from './aggregates/behavioral';
import { detectPoliteness, politenessVerdict } from './aggregates/emotional';
import { modelDisplayName, toolDisplayName } from './aggregates/baseline';
import { buildShame } from './shame';
import { runDetectors } from './index';

let n = 0;
function msg(kind: ClaudeMessage['kind'], at: string, extra: Partial<ClaudeMessage> = {}): ClaudeMessage {
  return {
    uuid: `m${++n}`,
    sessionId: 's1',
    kind,
    timestamp: new Date(at),
    cwd: '/w/proj',
    projectDir: '-w-proj',
    isSidechain: false,
    fromSubagentFile: false,
    file: 'f',
    ...extra,
  };
}
function prompt(at: string, text: string, extra: Partial<ClaudeMessage> = {}) {
  return msg('human_prompt', at, { text, chars: text.length, words: text.split(/\s+/).length, source: 'typed', ...extra });
}
function ctxOf(messages: ClaudeMessage[], quotes = true) {
  const { sessions, prompts } = buildSessions(messages, {});
  return buildContext(sessions, prompts, new Map(), quotes);
}

test('rage retries chain into streaks and ignore vague / slow / short repeats', () => {
  const ctx = ctxOf([
    prompt('2025-01-01T10:00:00Z', 'make the login button blue'),
    prompt('2025-01-01T10:02:00Z', 'make the login button blue'),
    prompt('2025-01-01T10:04:00Z', 'make the login button blue!!'),
    prompt('2025-01-01T10:06:00Z', 'make the login button blue'),
    prompt('2025-01-01T11:00:00Z', 'try again'),
    prompt('2025-01-01T11:01:00Z', 'try again'),
    prompt('2025-01-01T12:00:00Z', 'update the changelog file'),
    prompt('2025-01-01T12:30:00Z', 'update the changelog file'), // > 10 min apart
  ]);
  const r = detectRageRetries(ctx);
  assert.equal(r.count, 3);
  assert.equal(r.longestStreak, 4);
  assert.equal(r.receipts.length, 1);
  assert.equal(r.receipts[0].metric, 'x4 in 6 min');
});

test('laziest requires >= 5,000 output tokens and <= 5 words', () => {
  const ctx = ctxOf([
    prompt('2025-01-01T10:00:00Z', 'fix it'),
    msg('assistant', '2025-01-01T10:01:00Z', { messageKey: 'k1', usage: { input: 0, output: 4000, cacheCreation: 0, cacheRead: 0 } }),
    prompt('2025-01-01T10:05:00Z', 'please write the whole test suite for me now'),
    msg('assistant', '2025-01-01T10:06:00Z', { messageKey: 'k2', usage: { input: 0, output: 90000, cacheCreation: 0, cacheRead: 0 } }),
  ]);
  const v = detectVague(ctx);
  assert.equal(v.count, 1);
  assert.equal(v.laziest, null);
});

test('interrupt receipts name the interrupted tool or mid-reply', () => {
  const ctx = ctxOf([
    prompt('2025-01-01T10:00:00Z', 'write the docs'),
    msg('assistant', '2025-01-01T10:00:10Z', { messageKey: 'k1' }),
    msg('interrupt', '2025-01-01T10:00:20Z'),
    prompt('2025-01-01T10:01:00Z', 'shorter please'),
    msg('assistant', '2025-01-01T10:01:10Z', { messageKey: 'k2', toolUses: [{ id: 't', name: 'mcp__github__create_pr' }] }),
    msg('interrupt', '2025-01-01T10:01:20Z'),
    prompt('2025-01-01T10:20:00Z', 'too late for a receipt'),
  ]);
  const i = detectInterruptions(ctx);
  assert.equal(i.count, 2);
  assert.deepEqual(i.receipts.map((r) => r.metric), ['after interrupting Claude mid-reply']);
  assert.equal(i.maxInSession?.count, 2);
  assert.equal(i.rageQuits, 0);
});

test('abandoned threshold and one-night stands', () => {
  const ctx = ctxOf([
    prompt('2025-01-01T10:00:00Z', 'a b c', { sessionId: 'old1', cwd: '/w/old' }),
    prompt('2025-01-02T10:00:00Z', 'a b c d', { sessionId: 'old2', cwd: '/w/old' }),
    prompt('2025-01-05T10:00:00Z', 'tiny', { sessionId: 'tiny', cwd: '/w/tiny' }),
    prompt('2025-02-20T10:00:00Z', 'recent', { sessionId: 'r1', cwd: '/w/recent' }),
    prompt('2025-02-21T10:00:00Z', 'recent2', { sessionId: 'r2', cwd: '/w/recent' }),
    prompt('2025-03-10T10:00:00Z', 'now', { sessionId: 'now', cwd: '/w/now' }),
  ]);
  const a = detectAbandonedProjects(ctx);
  assert.deepEqual(a.projects.map((p) => p.name), ['old']); // 'recent' is < 60 days, 'tiny' too small
  assert.equal(a.oneNightStands, 2); // tiny, now
});

test('project display names disambiguate basename collisions', () => {
  const { sessions } = buildSessions(
    [prompt('2025-01-01T10:00:00Z', 'x', { sessionId: 'a', cwd: '/w/one/app' }), prompt('2025-01-01T11:00:00Z', 'y', { sessionId: 'b', cwd: '/w/two/app' })],
    {},
  );
  assert.deepEqual(sessions.map((s) => s.project).sort(), ['one/app', 'two/app']);
});

test('politeness verdict tiers and politeness shame only when rude', () => {
  assert.equal(politenessVerdict(0.3), 'Robot Whisperer');
  assert.equal(politenessVerdict(0.1), 'Courteous');
  assert.equal(politenessVerdict(0.05), 'Transactional');
  assert.equal(politenessVerdict(0), 'First Against the Wall When the Robots Rise');
  const msgs = Array.from({ length: 12 }, (_, i) => prompt(`2025-01-01T10:${String(i).padStart(2, '0')}:00Z`, `do task number ${i} now`));
  const ctx = ctxOf(msgs);
  const p = detectPoliteness(ctx);
  assert.equal(p.rate, 0);
  const shame = buildShame(runDetectors(ctx), ctx.prompts.length);
  const item = shame.items.find((i) => i.id === 'politeness');
  assert.ok(item);
  assert.equal(item!.count, 12);
});

test('display names', () => {
  assert.equal(modelDisplayName('claude-3-5-sonnet-20241022'), 'Sonnet 3.5');
  assert.equal(modelDisplayName('claude-sonnet-4-5-20250929'), 'Sonnet 4.5');
  assert.equal(modelDisplayName('claude-opus-4-1-20250805'), 'Opus 4.1');
  assert.equal(modelDisplayName('claude-haiku-4-5'), 'Haiku 4.5');
  assert.equal(toolDisplayName('mcp__github__create_pr'), 'github:create_pr');
  assert.equal(toolDisplayName('Bash'), 'Bash');
});

test('duplicate prompts (same session, time and text) are dropped', () => {
  const ctx = ctxOf([
    prompt('2025-01-01T10:00:00Z', 'refactor the payment module'),
    prompt('2025-01-01T10:00:00Z', 'refactor the payment module'),
  ]);
  assert.equal(ctx.prompts.length, 1);
  assert.equal(detectRageRetries(ctx).count, 0);
});

test('boldSafe keeps in-word masks, drops delimiters and html', async () => {
  const { boldSafe } = await import('./text');
  assert.equal(boldSafe('f**k'), 'f**k');
  assert.equal(boldSafe('**evil** <b>x</b>'), 'evil bx/b');
  assert.equal(boldSafe('my_project'), 'my_project');
});

test('swear roast keeps the masked word inside bold', () => {
  const msgs = [
    prompt('2025-01-01T10:00:00Z', 'this is fucking broken, fuck'),
    prompt('2025-01-01T10:05:00Z', 'what the fuck did you do'),
    prompt('2025-01-01T10:09:00Z', 'fuck this shit'),
  ];
  const ctx = ctxOf(msgs);
  const e = runDetectors(ctx);
  assert.equal(e.temper.topSwears[0].word, 'f**k');
  const item = buildShame(e, ctx.prompts.length).items.find((i) => i.id === 'temper')!;
  assert.ok(!/fuck/i.test(item.summary));
});
