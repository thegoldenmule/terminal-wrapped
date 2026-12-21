process.env.TZ = 'UTC';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { Logger } from '../util/logger';
import { loadTestimony, readTranscripts } from './index';
import { listTranscriptFiles, resolveClaudeRoots } from './discovery';

const FIXTURES = path.join(__dirname, '__fixtures__');
const logger: Logger = { log: () => {}, warn: () => {}, error: () => {}, verbose: () => {} };

test('readTranscripts: sessions and prompts, deduped; sidechain, meta and wrapper rows are not prompts', async () => {
  const r = (await readTranscripts({ claudeDir: FIXTURES, range: {}, logger }))!;
  assert.equal(r.sessions.length, 15);
  // 13 typed alpha + 1 rejection feedback + 1 resumed + 6 beta + 1 gamma + 22 delta + 4 globex
  // (delta drops a side-agent note, a peer note, an accepted suggestion and a paste-only row;
  // it keeps a planted email + home-path prompt that the safety gate must reject)
  assert.equal(r.prompts.length, 48);
  const text = JSON.stringify(r.prompts.map((p) => p.text));
  for (const s of [
    'META_SENTINEL', 'LOCAL_STDOUT_SENTINEL', 'PEER_SENTINEL', 'SUBAGENT_PROMPT_SENTINEL', 'ASSISTANT_SENTINEL',
    'SIDE_AGENT_SENTINEL', 'PEER_NOTE_SENTINEL', 'PASTE_SENTINEL',
  ]) {
    assert.ok(!text.includes(s), s);
  }
});

test('invalid --claude-dir warns and returns undefined', async () => {
  const local: string[] = [];
  const l: Logger = { ...logger, warn: (...a) => local.push(a.join(' ')) };
  const r = await loadTestimony({ claudeDir: path.join(FIXTURES, 'nope'), range: {}, quotes: true, logger: l });
  assert.equal(r, undefined);
  assert.equal(local.length, 1);
});

test('empty projects dir returns undefined', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-claude-empty-'));
  fs.mkdirSync(path.join(dir, 'projects'));
  try {
    assert.equal(await loadTestimony({ claudeDir: dir, range: {}, quotes: true, logger }), undefined);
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
    assert.equal(listed.files.length, 15);

    // keep gamma's mtime fresh so the row-level range filter is what excludes it
    fs.utimesSync(gamma, new Date(), new Date());
    const r = (await readTranscripts({ claudeDir: dir, range, logger }))!;
    assert.equal(r.prompts.length, 21);
    assert.ok(!r.sessions.some((s) => s.project === 'gamma'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('config dir root (contains projects/) and projects dir root resolve the same', () => {
  const a = resolveClaudeRoots({ claudeDir: FIXTURES });
  const b = resolveClaudeRoots({ claudeDir: path.join(FIXTURES, 'projects') });
  assert.equal(a.roots[0].dir, b.roots[0].dir);
});
