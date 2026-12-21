import { strict as assert } from 'assert';
import { test } from 'node:test';
import { makeCommit, makeRepoRef, plusSecs } from './__fixtures__/factories';
import { editsOf, longestLoop, planReads, readSubject, rewrites } from './fixLoop';
import type { CommitEdits, GhCommit } from './types';

process.env.TZ = 'UTC';

const T0 = '2026-10-05T09:00:00.000Z';
const REPO = makeRepoRef('acme/api');

/** One commit: subject, minutes after T0, the version of the line it removes and the one it writes. */
type Row = [subject: string, min: number, from: number, to: number, file?: string];
const line = (v: number) => `const retries = attempts(${v});`;

function history(rows: Row[], repo = REPO): { commits: GhCommit[]; edits: Record<string, CommitEdits> } {
  const commits = rows.map(([subject, min], i) =>
    makeCommit(subject, { repo, sha: `${repo.name}-${String(i).padStart(4, '0')}`, authoredAt: plusSecs(T0, min * 60) }));
  const edits = Object.fromEntries(rows.map(([, , from, to, file = 'src/a.ts'], i) => [commits[i].sha, { added: { [file]: [line(to)] }, removed: { [file]: [line(from)] } }]));
  return { commits, edits };
}
const loopOf = (rows: Row[]) => {
  const { commits, edits } = history(rows);
  return longestLoop(commits, edits).map((c) => c.message);
};

test('what counts as a fix', () => {
  const fix = (s: string) => readSubject(s).isFix;
  for (const s of ['fix build', 'Fixed the login', 'fix(api): retry', 'hotfix: prod', 'try again', 'oops', 'ci: fix the build', 'Actually fix it', 'typo', 'fix!: drop it']) assert.ok(fix(s), s);
  for (const s of ['Add retry', 'test: wait instead of a fixed sleep', 'chore: mark T-13 fixed at abc', 'Revert "fix build"', 'revert: fix build', 'fix: revert the cache change', "Merge branch 'fix-build'", 'feat: prefix ids'])
    assert.ok(!fix(s), s);
});

test('a loop is a chain of fixes that each change what the one before wrote', () => {
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['fix b', 6, 1, 2], ['fix c', 20, 2, 3], ['fix d', 30, 3, 4]]), ['fix a', 'fix b', 'fix c', 'fix d']);
  // the same file, but nobody touched anybody's lines
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['fix b', 6, 10, 11], ['fix c', 20, 20, 21]]), []);
  // the same line in another file is another line
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['fix b', 6, 1, 2, 'src/b.ts'], ['fix c', 20, 2, 3]]), []);
  // two is a fix and a follow-up
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['fix b', 6, 1, 2]]), []);
});

test('other commits in between neither break a loop nor join it', () => {
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['Add docs', 3, 1, 1.5], ['fix b', 6, 1, 2], ['fix unrelated', 9, 50, 51], ['fix c', 20, 2, 3]]), ['fix a', 'fix b', 'fix c']);
});

test('one batch is one step: twenty commits twenty seconds apart are not a loop', () => {
  assert.deepEqual(loopOf(Array.from({ length: 20 }, (_, i): Row => [`fix ${i}`, i / 3, i, i + 1])), []);
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['fix a2', 0.5, 1, 2], ['fix b', 6, 2, 3], ['fix c', 12, 3, 4]]).length, 3);
});

test('two hours between steps at most', () => {
  assert.equal(loopOf([['fix a', 0, 0, 1], ['fix b', 120, 1, 2], ['fix c', 240, 2, 3]]).length, 3);
  assert.equal(loopOf([['fix a', 0, 0, 1], ['fix b', 121, 1, 2], ['fix c', 240, 2, 3]]).length, 0);
});

test('merges, reverts and copies of a change are not steps', () => {
  assert.deepEqual(loopOf([['fix a', 0, 0, 1], ['Revert "fix a"', 5, 1, 0], ['fix a, properly', 10, 0, 1], ['Merge the fix', 12, 1, 2]]), []);
  const { commits, edits } = history([['fix a', 0, 0, 1], ['fix b', 6, 1, 2], ['fix b', 6, 1, 2], ['fix c', 20, 2, 3]]);
  assert.equal(longestLoop(commits, edits).length, 3);
});

test('repos do not mix, and an unread commit confirms nothing', () => {
  const a = history([['fix a', 0, 0, 1], ['fix c', 20, 2, 3]]);
  const b = history([['fix b', 6, 1, 2]], makeRepoRef('acme/web'));
  assert.deepEqual(longestLoop([...a.commits, ...b.commits], { ...a.edits, ...b.edits }), []);
  const c = history([['fix a', 0, 0, 1], ['fix b', 6, 1, 2], ['fix c', 20, 2, 3]]);
  delete c.edits[c.commits[1].sha];
  assert.deepEqual(longestLoop(c.commits, c.edits), []);
});

test('evidence: real lines only, and renames followed', () => {
  const patch = (minus: string[], plus: string[]) => ['@@ -1 +1 @@', ...minus.map((l) => `-${l}`), ...plus.map((l) => `+${l}`)].join('\n');
  const first = editsOf({
    files: [
      { filename: 'src/a.ts', patch: patch([], ['const total = sum(rows);', '}', "import { sum } from './sum';", '  const moved = here(now);']) },
      { filename: 'package.json', patch: patch([], ['  "version": "1.2.3",', '  "left-pad": "^1.0.0",', '  "build": "tsc --noEmit",']) },
      { filename: 'pnpm-lock.yaml', patch: patch([], ['resolution: integrity-abcdef']) },
      { filename: 'CHANGELOG.md', patch: patch([], ['- Fixed the rows total']) },
      { filename: 'src/generated/api.ts', patch: patch([], ['export const generatedThing = 1;']) },
      { filename: 'logo.png' },
    ],
  });
  assert.deepEqual(first.added, { 'src/a.ts': ['const total = sum(rows);', 'const moved = here(now);'], 'package.json': ['"build": "tsc --noEmit",'] });
  const then = (filename: string, minus: string[], plus: string[], previous_filename?: string) => editsOf({ files: [{ filename, previous_filename, patch: patch(minus, plus) }] });
  assert.equal(rewrites(then('src/a.ts', ['const total = sum(rows);'], ['const total = 0;']), first), true);
  assert.equal(rewrites(then('src/b.ts', ['const total = sum(rows);'], ['const total = 0;'], 'src/a.ts'), first), true);
  assert.equal(rewrites(then('src/a.ts', ['const moved = here(now);'], ['    const moved = here(now);']), first), false, 'only re-indented');
  assert.equal(rewrites(then('src/a.ts', ['}'], []), first), false);
  assert.deepEqual(editsOf({ parents: [{}, {}], files: [{ filename: 'a.ts', patch: patch(['const total = 1;'], ['const total = 2;']) }] }), { added: {}, removed: {} }, 'a merge');
  assert.deepEqual(editsOf(null), { added: {}, removed: {} });
});

/** Reads what the plan asks for until it is done. */
function read(commits: GhCommit[], all: Record<string, CommitEdits>, max: number) {
  const next = planReads(commits, max);
  const edits: Record<string, CommitEdits> = {};
  for (let shas = next(edits); shas.length; shas = next(edits)) for (const s of shas) edits[s] = all[s];
  return { reads: Object.keys(edits).length, loop: longestLoop(commits, edits).map((c) => c.message) };
}

test('planReads: finds the loop among hundreds of fixes without reading them all', () => {
  const noise = Array.from({ length: 400 }, (_, i): Row => [`fix(m${i % 7}): handle case${i} of thing${i % 90}`, 3000 + i * 11, 9000 + i, 9500 + i]);
  const loop = ['link the avatar cache', 'link the avatar cache on boot', 'never link a stale avatar', 'expire the avatar cache', 'expire avatars once']
    .map((s, i): Row => [`fix(ui): ${s}`, 3005 + i * 17, i, i + 1]);
  const { commits, edits } = history([...noise, ...loop]);
  const got = read(commits, edits, 40);
  assert.equal(got.loop.length, 5);
  assert.ok(got.reads <= 40);
  assert.ok(read(commits, edits, 6).reads <= 6);
});

test('planReads: wordless subjects are still read; a repo with too few fixes is not', () => {
  const { commits, edits } = history([['fix', 0, 0, 1], ['fix again', 5, 1, 2], ['oops', 11, 2, 3], ['try again', 17, 3, 4]]);
  assert.deepEqual(read(commits, edits, 40), { reads: 4, loop: ['fix', 'fix again', 'oops', 'try again'] });
  const few = history([['fix a', 0, 0, 1], ['fix b', 5, 1, 2]]);
  assert.equal(read(few.commits, few.edits, 40).reads, 0);
});
