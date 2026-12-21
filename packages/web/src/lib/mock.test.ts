import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** The invented account and repos in public/stats.json. A new invented repo has to be added here. */
const MOCK_LOGIN = 'octocat';
const MOCK_REPOS: ReadonlySet<string> = new Set([
  'acme/api',
  'acme/web',
  'octocat/blog-v3',
  'octocat/dotfiles-legacy',
  'octocat/half-baked-game',
  'octocat/jquery-plugin-2014',
  'octocat/secret-sauce',
  'octocat/tool',
]);

const WARNING =
  'Real data may have been saved over the mock, packages/web/public/stats.json. Do not commit it: this repo is public. ' +
  'Restore the mock with `git checkout -- packages/web/public/stats.json`.';

/** Repos named by a whole string ("a/b", "a/b#1", "a/b@c0ffee1"), a GitHub link or bold text. */
const REPO_PATTERNS = [
  /^([\w.-]+\/[\w.-]+)(?:[#@].*)?$/g,
  /github\.com\/([\w.-]+(?:\/[\w.-]+)?)/g,
  /\*\*([\w.-]+\/[\w.-]+)\*\*/g,
];

function reposIn(value: unknown): string[] {
  if (typeof value === 'string') return REPO_PATTERNS.flatMap((re) => [...value.matchAll(re)].map((m) => m[1]));
  if (value && typeof value === 'object') {
    // a unit can look like a repo ("lines/min")
    return Object.entries(value).flatMap(([key, v]) => (key === 'unit' ? [] : reposIn(v)));
  }
  return [];
}

test('reposIn: labels, links and bold text', () => {
  assert.deepEqual(reposIn({ a: ['x/y#1', 'x/y@c0ffee1'], b: { topRepo: 'x/z' } }), ['x/y', 'x/y', 'x/z']);
  assert.deepEqual(reposIn('https://github.com/x/y/pull/1'), ['x/y']);
  assert.deepEqual(reposIn('**x/y** took most of them.'), ['x/y']);
  assert.deepEqual(reposIn({ label: 'shell history', unit: 'lines/min' }), []);
});

test('public/stats.json is the invented mock, not real data', () => {
  const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8'));
  assert.ok(mock.github?.meta?.login === MOCK_LOGIN, `The login is not the mock's. ${WARNING}`);
  const { story, shame } = mock.github;
  const repos = reposIn({ story, shame });
  assert.ok(repos.length > 0, `No repos found. ${WARNING}`);
  // count only: the names could be private, and test output ends up in CI logs
  const unknown = new Set(repos.filter((r) => !MOCK_REPOS.has(r)));
  assert.equal(unknown.size, 0, `${unknown.size} repo name(s) are not the mock's. ${WARNING}`);
});
