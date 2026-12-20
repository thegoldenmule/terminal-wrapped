process.env.TZ = 'UTC';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { ClaudeStats } from '../analytics/models';
import type { Logger } from '../util/logger';
import { loadClaudeStats } from './index';
import { listTranscriptFiles, resolveClaudeRoots } from './discovery';

const FIXTURES = path.join(__dirname, '__fixtures__');
const SECRET = 'ghp_abcdefghijklmnopqrstuvwxyzABCDEFGHIJ';

const logs: string[] = [];
const logger: Logger = {
  log: (...a) => logs.push(`log ${a.join(' ')}`),
  warn: (...a) => logs.push(`warn ${a.join(' ')}`),
  error: (...a) => logs.push(`error ${a.join(' ')}`),
  verbose: (...a) => logs.push(`verbose ${a.join(' ')}`),
};

let stats: ClaudeStats;
let noQuotes: ClaudeStats;

before(async () => {
  stats = (await loadClaudeStats({ claudeDir: FIXTURES, range: {}, quotes: true, logger }))!;
  noQuotes = (await loadClaudeStats({ claudeDir: FIXTURES, range: {}, quotes: false, logger }))!;
  assert.ok(stats, 'stats loaded');
  assert.ok(noQuotes, 'no-quotes stats loaded');
});

test('meta + totals', () => {
  assert.equal(stats.meta.filesScanned, 7);
  assert.equal(stats.meta.malformedLines, 1);
  assert.equal(stats.meta.sessions, 6);
  assert.deepEqual(stats.meta.versions, ['2.1.0', '1.0.0']);
  assert.equal(stats.meta.quotesIncluded, true);
  assert.equal(noQuotes.meta.quotesIncluded, false);
  // 13 typed alpha + 1 rejection feedback + 1 resumed + 6 beta + 1 gamma; sidechain/meta/wrappers excluded
  assert.equal(stats.totals.prompts, 22);
  assert.equal(stats.totals.sessions, 6);
  assert.equal(stats.totals.projects, 3);
  assert.equal(stats.totals.subagentRuns, 1);
  assert.equal(stats.totals.toolCalls, 5); // Bash x3, Edit, Grep (subagent)
  assert.equal(stats.prompts.imagesPasted, 1);
  assert.equal(stats.prompts.bashModeCommands, 1);
  assert.deepEqual(stats.prompts.slashCommands, [{ name: '/clear', count: 1 }]);
});

test('token dedupe by message.id, subagent tokens count, synthetic excluded', () => {
  // outputs: alpha 100+200+50+6000(x3 rows -> once)+20+30+10, subagent 400, beta 3x100, gamma 50, resumed 70
  assert.equal(stats.tokens.output, 6410 + 400 + 300 + 50 + 70);
  assert.equal(stats.tokens.cacheRead, 1000);
  assert.equal(stats.tokens.cacheCreation, 500); // msg_a1 repeated in resumed copy counts once
  assert.equal(stats.tokens.input, 130);
  assert.equal(stats.tokens.total, stats.tokens.input + stats.tokens.output + stats.tokens.cacheCreation + stats.tokens.cacheRead);
  assert.equal(stats.totals.assistantMessages, 14);
  assert.ok(!stats.models.some((m) => m.id === '<synthetic>'));
  assert.deepEqual(
    stats.models.map((m) => [m.name, m.messages]),
    [['Sonnet 4.5', 9], ['Sonnet 3.5', 4], ['Opus 4.1', 1]],
  );
  assert.deepEqual(stats.claudeTopShellCommands, [{ name: 'npm', count: 2 }, { name: 'rm', count: 1 }]);
});

test('temper', () => {
  const t = stats.embarrassing.temper;
  assert.equal(t.heatedPrompts, 2); // ALL-CAPS profane prompt + "no wtf stop" feedback
  assert.equal(t.profanity, 2);
  assert.equal(t.capsLockPrompts, 1);
  assert.equal(t.topSwears.length, 2);
  assert.ok(t.topSwears.every((s) => s.word.includes('*')), 'swears are censored');
  assert.ok(t.angriest?.quote);
  assert.ok(!/fuck/i.test(JSON.stringify(t)), 'no uncensored swear');
});

test('self corrections and groveling', () => {
  assert.equal(stats.embarrassing.selfCorrections.count, 2); // "sorry I meant", "oops, the token"
  assert.equal(stats.embarrassing.selfCorrections.youWereRight, 1);
  const g = stats.embarrassing.groveling;
  assert.equal(g.absolutelyRight, 1); // subagent "absolutely right" ignored
  assert.equal(g.apologies, 1);
  assert.equal(g.goodCatch, 0);
  assert.equal(g.receipts.length, 1);
  assert.equal(g.receipts[0].quote, 'ok try a different approach');
});

test('interruptions and rejections', () => {
  const i = stats.embarrassing.interruptions;
  assert.equal(i.count, 2);
  assert.equal(i.sessionsAffected, 2);
  assert.equal(i.rageQuits, 1);
  assert.equal(i.receipts.length, 1);
  assert.equal(i.receipts[0].metric, 'after interrupting Bash');
  const r = stats.embarrassing.rejections;
  assert.equal(r.count, 1);
  assert.deepEqual(r.byTool, [{ name: 'Bash', count: 1 }]);
  assert.deepEqual(r.topRejectedCommands, [{ name: 'rm', count: 1 }]);
  assert.equal(r.receipts.length, 1);
  assert.equal(r.receipts[0].metric, 'vetoed Bash: rm');
  assert.match(r.receipts[0].quote ?? '', /^no w\*f stop$/);
});

test('typos', () => {
  const t = stats.embarrassing.typos;
  const top = Object.fromEntries(t.top.map((x) => [x.typo, x.correction]));
  assert.equal(top.fucntion, 'function');
  assert.equal(top.teh, 'the');
  assert.equal(t.total, 2);
  assert.equal(t.doubledWords, 1);
  assert.equal(t.worstPrompt?.metric, '2 typos');
});

test('abandoned projects', () => {
  const a = stats.embarrassing.abandonedProjects;
  assert.equal(a.referenceDate, '2025-06-03');
  assert.equal(a.thresholdDays, 60);
  assert.deepEqual(a.projects.map((p) => [p.name, p.sessions, p.prompts, p.lastActive]), [['beta', 3, 6, '2025-01-12']]);
  assert.equal(a.projects[0].daysSince, 141);
  assert.equal(a.oneNightStands, 1); // gamma
});

test('politeness, rage retries, late night, vague, yes-man, bankruptcy', () => {
  const e = stats.embarrassing;
  assert.deepEqual(
    [e.politeness.please, e.politeness.thanks, e.politeness.sorryToClaude, e.politeness.politePrompts],
    [1, 1, 1, 3],
  );
  assert.equal(e.politeness.rate, 0.136);
  assert.equal(e.politeness.verdict, 'Courteous');
  assert.equal(e.rageRetries.count, 1);
  assert.equal(e.rageRetries.longestStreak, 2);
  assert.equal(e.rageRetries.stillBroken, 1);
  assert.equal(e.rageRetries.receipts[0].metric, 'x2 in 3 min');
  assert.equal(e.lateNight.prompts, 4);
  assert.equal(e.lateNight.sessions, 1);
  assert.equal(e.lateNight.latest?.metric, '3:40 AM');
  assert.equal(e.lateNight.latest?.quote, undefined);
  assert.equal(e.vague.count, 2);
  assert.deepEqual(e.vague.top.map((x) => x.text).sort(), ['continue', 'fix it']);
  assert.equal(e.vague.laziest?.metric, '2 words -> 6,000 tokens, 2 tool calls');
  assert.deepEqual(e.yesMan, { count: 1, top: [{ text: 'yes', count: 1 }] });
  assert.deepEqual(e.contextBankruptcy, { compactions: 1, clears: 1 });
});

test('shame items + highlights are well-formed', () => {
  const ids = stats.shame.items.map((i) => i.id);
  assert.ok(ids.includes('temper') && ids.includes('typos') && ids.includes('abandonedProjects'));
  assert.ok(!ids.includes('politeness'), 'politeness is only shame when rate < 0.02');
  for (const item of stats.shame.items) {
    assert.equal(item.source, 'claude');
    assert.ok(item.count > 0);
    assert.ok(item.receipts.length <= 5);
    assert.ok(item.stat && item.title && item.summary);
    assert.ok(!/[<>`]/.test(item.summary), `no html/markdown in ${item.id}`);
    assert.equal((item.summary.match(/\*\*/g) ?? []).length % 2, 0, `balanced bold in ${item.id}`);
    for (const r of item.receipts) assert.equal(r.source, 'claude');
  }
  for (let i = 1; i < stats.shame.items.length; i++) {
    const a = stats.shame.items[i - 1];
    const b = stats.shame.items[i];
    assert.ok(a.severity > b.severity || (a.severity === b.severity && a.count >= b.count), 'sorted');
  }
  assert.equal(typeof stats.shame.score, 'number');
  assert.ok(stats.shame.scoreLabel);
  const ids2 = stats.highlights.map((h) => h.id);
  assert.ok(ids2.includes('claude-tokens'));
  assert.ok(ids2.includes('claude-graveyard'));
  assert.ok(ids2.includes('claude-delegation'));
  for (const h of stats.highlights) {
    assert.ok(!/[<>`]/.test(h.description));
    assert.ok(!h.description.includes('fix it'), 'highlights never carry prompt quotes');
  }
});

test('quotes=false omits every quote and free-text prompt lists', () => {
  const json = JSON.stringify(noQuotes);
  assert.equal(json.includes('"quote"'), false);
  assert.ok(noQuotes.prompts.shortest.every((s) => ['fix it', 'yes', 'continue'].includes(s.text)));
  assert.equal(noQuotes.prompts.mostRepeated, null);
  // counts are unaffected
  assert.deepEqual(noQuotes.embarrassing.temper.heatedPrompts, stats.embarrassing.temper.heatedPrompts);
  assert.ok(json.includes('"quote"') === false && JSON.stringify(stats).includes('"quote"'));
});

test('privacy: no secrets, paths, tool I/O, assistant text, titles in output', () => {
  for (const s of [stats, noQuotes]) {
    const json = JSON.stringify(s);
    assert.equal(json.includes(SECRET), false, 'fixture secret leaked');
    assert.equal(json.includes('ghp_abc'), false, 'partial secret leaked');
    assert.equal(json.includes('/tmp/alpha'), false, 'full path leaked');
    for (const sentinel of [
      'ASSISTANT_SENTINEL', 'THINKING_SENTINEL', 'TOOL_OUTPUT_SENTINEL', 'EDIT_INPUT_SENTINEL', 'META_SENTINEL',
      'LOCAL_STDOUT_SENTINEL', 'SUMMARY_SENTINEL', 'AI_TITLE_SENTINEL', 'PEER_SENTINEL', 'SUBAGENT_PROMPT_SENTINEL',
    ]) {
      assert.equal(json.includes(sentinel), false, `${sentinel} leaked`);
    }
    assert.equal(json.includes('rm -rf'), false, 'full tool input leaked');
  }
  // the secret-bearing prompt is a self-correction receipt, so it was exercised (and redacted)
  assert.ok(stats.embarrassing.selfCorrections.receipts.some((r) => r.quote?.startsWith('oops')));
});

test('logging', () => {
  assert.ok(logs.some((l) => /^log Reading Claude Code transcripts from .* \(6 sessions, 3 projects\)$/.test(l)));
  assert.ok(logs.some((l) => l.startsWith('verbose') && l.includes('1 malformed')));
});

test('invalid --claude-dir warns and returns undefined', async () => {
  const local: string[] = [];
  const l: Logger = { ...logger, warn: (...a) => local.push(a.join(' ')) };
  const r = await loadClaudeStats({ claudeDir: path.join(FIXTURES, 'nope'), range: {}, quotes: true, logger: l });
  assert.equal(r, undefined);
  assert.equal(local.length, 1);
});

test('empty projects dir returns undefined', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-claude-empty-'));
  fs.mkdirSync(path.join(dir, 'projects'));
  try {
    assert.equal(await loadClaudeStats({ claudeDir: dir, range: {}, quotes: true, logger }), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('date range: mtime skip + year exclusion', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-claude-'));
  try {
    fs.cpSync(path.join(FIXTURES, 'projects'), path.join(dir, 'projects'), { recursive: true });
    const gamma = path.join(dir, 'projects', '-tmp-gamma', '44444444-4444-4444-8444-444444444444.jsonl');
    const old = new Date('2024-03-02T00:00:00Z');
    fs.utimesSync(gamma, old, old);
    const range = { since: new Date('2025-01-01T00:00:00Z'), until: new Date('2025-12-31T23:59:59.999Z') };

    const { roots } = resolveClaudeRoots({ claudeDir: dir });
    const listed = await listTranscriptFiles(roots, range);
    assert.equal(listed.skippedByMtime, 1);
    assert.equal(listed.files.length, 6);

    // keep gamma's mtime fresh so the row-level range filter is what excludes it
    fs.utimesSync(gamma, new Date(), new Date());
    const s = (await loadClaudeStats({ claudeDir: dir, range, quotes: true, logger }))!;
    assert.equal(s.totals.prompts, 21);
    assert.equal(s.totals.projects, 2);
    assert.ok(!s.topProjects.some((p) => p.name === 'gamma'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('config dir root (contains projects/) and projects dir root resolve the same', () => {
  const a = resolveClaudeRoots({ claudeDir: FIXTURES });
  const b = resolveClaudeRoots({ claudeDir: path.join(FIXTURES, 'projects') });
  assert.equal(a.roots[0].dir, b.roots[0].dir);
});
