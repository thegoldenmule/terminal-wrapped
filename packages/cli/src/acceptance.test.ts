/**
 * Contract §10 item 5: privacy assertions over the JSON the CLI actually writes for the offline
 * fixture run (`--no-shell`, so this machine's shell history never enters a test), and over the
 * share content the web builds from it: the drawn cards, the copied text, and the stats a slide's image is drawn from.
 */
import { strict as assert } from 'assert';
import { execFile } from 'child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { after, before, test } from 'node:test';
import { promisify } from 'util';
import type { GitHubStats, Stats } from './analytics/models';
import { PLANTED_DIFF_TEXT } from './github/__fixtures__/sampleDataset';

const run = promisify(execFile);
const CLI_ROOT = join(__dirname, '..');
const WEB = join(CLI_ROOT, '..', 'web', 'src');
const WEB_SHARE = join(WEB, 'share');
const CLAUDE_FIX = join(__dirname, 'claude', '__fixtures__');
const GH_FIX = join(__dirname, 'github', '__fixtures__');

// ------------------------------------------------------------ fixture facts

/** Every object in every gh fixture file. */
function fixtureObjects(): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      out.push(v as Record<string, unknown>);
      Object.values(v).forEach(walk);
    }
  };
  for (const sub of ['graphql', 'rest']) {
    for (const f of readdirSync(join(GH_FIX, sub)).filter((n) => n.endsWith('.json'))) {
      walk(JSON.parse(readFileSync(join(GH_FIX, sub, f), 'utf8')));
    }
  }
  return out;
}

interface RepoRef { nameWithOwner?: string; full_name?: string; isPrivate?: boolean; private?: boolean; url?: string; html_url?: string }
const repoName = (r: RepoRef) => r.nameWithOwner ?? r.full_name;
const repoPrivate = (r: RepoRef) => r.isPrivate === true || r.private === true;

const OBJECTS = fixtureObjects();
const REPOS = new Map<string, boolean>();
const LOGINS = new Set<string>();
const PRIVATE_TEXT = new Set<string>();
for (const o of OBJECTS) {
  const r = o as RepoRef;
  const name = repoName(r);
  if (name) REPOS.set(name, (REPOS.get(name) ?? false) || repoPrivate(r));
  if (typeof o.login === 'string' && !o.login.endsWith('[bot]')) LOGINS.add(o.login);
}
for (const o of OBJECTS) {
  const repo = o.repository as RepoRef | undefined;
  if (!repo || !repoPrivate(repo)) continue;
  for (const k of ['title', 'url', 'html_url'] as const) if (typeof o[k] === 'string') PRIVATE_TEXT.add(o[k] as string);
}
const PRIVATE_REPOS = [...REPOS].filter(([, p]) => p).map(([n]) => n);
for (const n of PRIVATE_REPOS) {
  PRIVATE_TEXT.add(n);
  PRIVATE_TEXT.add(n.split('/')[1]);
  PRIVATE_TEXT.add(`github.com/${n}`);
}
/** Full names, plus short names distinctive enough to search for ("todo-app-9000", not "api"). */
const REPO_WORDS = [...REPOS.keys()].flatMap((n) => {
  const short = n.split('/')[1];
  return /[-\d]/.test(short) ? [n, short] : [n];
});

/** Planted in the fixtures; each must never reach the output. */
const PLANTED_SECRETS = ['ghp_abcdefghijklmnopqrstuvwxyzABCDEFGHIJ', 'AKIAABCDEFGHIJKLMNOP'];
const SECRET_PATTERNS = [/ghp_[A-Za-z0-9]{20,}/, /AKIA[A-Z0-9]{16}/];
const HOME_PATHS = [/\/Users\/[A-Za-z]/, /\/home\/[A-Za-z]/];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]*[A-Za-z]{2,}/;
/** Claude fixture project dirs (-tmp-alpha …) and the planted client-like names. */
const PROJECT_WORDS = readdirSync(join(CLAUDE_FIX, 'projects')).flatMap((d) => d.split('-').filter((w) => w.length >= 3));
const CLIENT_NAMES = ['globex', 'priya', 'prisma', 'initech', 'jdoe'];
const FORBIDDEN_KEYS = ['originalCommand', 'commitMessages', 'commitEdits', 'patch', 'project', 'sessionId', 'uuid', 'cwd', 'avatarUrl'];

// ------------------------------------------------------------- generation

const runs: Record<'base' | 'noQuotes' | 'redact', Stats> = {} as never;
let dir = '';

async function generate(name: keyof typeof runs, extra: string[]): Promise<void> {
  const out = join(dir, `${name}.json`);
  await run(
    process.execPath,
    ['--import', 'tsx', join(__dirname, 'index.ts'), '--no-shell', '--no-gh-cache',
      '--claude-dir', CLAUDE_FIX, '--gh-fixtures', join(GH_FIX, 'graphql'), ...extra, '--json', out],
    { cwd: CLI_ROOT, env: { ...process.env, NO_COLOR: '1' } },
  );
  runs[name] = JSON.parse(readFileSync(out, 'utf8')) as Stats;
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'gw-acceptance-'));
  await Promise.all([generate('base', []), generate('noQuotes', ['--no-quotes']), generate('redact', ['--gh-redact-private'])]);
});
after(() => {
  if (dir && statSync(dir).isDirectory()) rmSync(dir, { recursive: true, force: true });
});

const text = (v: unknown) => JSON.stringify(v);
const has = (hay: string, needle: string) => hay.toLowerCase().includes(needle.toLowerCase());

// ------------------------------------------------------------------ tests

test('the fixture run produced a full case file', () => {
  const gh = runs.base.github!;
  assert.ok(gh.story.acts.length >= 4);
  assert.ok(gh.shame.items.length > 0);
  assert.ok(runs.base.testimony && runs.base.testimony.sightings.length >= 3);
  assert.ok(PRIVATE_REPOS.length > 0, 'the fixtures plant at least one private repo');
  assert.ok(PRIVATE_REPOS.some((n) => has(text(gh), n)), 'without redaction the private repo shows, so the redact test means something');
});

/**
 * wrapped-redesign §1: no courtroom words in anything the user sees. "count" and "charge" are banned
 * only as legal terms, so the plural "charges" stands in for them; the bare words have honest uses.
 */
const BANNED = new RegExp(
  '\\b(' +
    [
      'prosecution', 'prosecutors?', 'witness(es)?', 'testimony', 'verdicts?', 'sentenc(e|es|ed|ing)', 'felon(y|ies)',
      'misdemeanou?rs?', 'charges', 'the people v', 'mugshots?', 'rap sheet', 'exhibits?', 'evidence', 'guilty', 'sealed',
      'court(room)?s?', 'trials?', 'defendants?', 'alibis?', 'statutes?', 'on the record', 'strike from the record',
      'case dismissed', 'dockets?', 'booking', 'asked and answered', 'restraining order', 'confessions?', 'rests',
    ].join('|') +
    ')\\b',
  'i',
);
/** sarcastic-deck §1: the whole app is the joke, so it never calls itself one. */
const ROAST = /\broast(s|ed|ing)?\b/i;
/** Identifier values (ids, enums) and user-written text (receipts, quotes) are not our copy. */
const NOT_COPY = new Set(['id', 'tier', 'kind', 'basis', 'shape', 'type', 'chargeId', 'source', 'receipts', 'loop', 'quote', 'quotes', 'misspellings', 'prompt', 'url']);

function copyStrings(v: unknown, path: string, out: { path: string; text: string }[]): void {
  if (typeof v === 'string') out.push({ path, text: v });
  else if (Array.isArray(v)) v.forEach((x, i) => copyStrings(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) if (!NOT_COPY.has(k)) copyStrings(x, `${path}.${k}`, out);
  }
}

test('no courtroom words and no "roast" in stats.json copy or the --help text', async () => {
  for (const [name, s] of Object.entries(runs)) {
    const strings: { path: string; text: string }[] = [];
    copyStrings(s, name, strings);
    assert.ok(strings.length > 50, `${name}: scanned real copy`);
    for (const { path, text: t } of strings) {
      assert.doesNotMatch(t, BANNED, path);
      assert.doesNotMatch(t, ROAST, path);
    }
  }
  const { stdout } = await run(process.execPath, ['--import', 'tsx', join(__dirname, 'index.ts'), '--help'], { cwd: CLI_ROOT });
  assert.match(stdout, /^GitHub Wrapped: /m);
  assert.doesNotMatch(stdout, BANNED);
  assert.doesNotMatch(stdout, ROAST);
});

test('no internal keys anywhere', () => {
  for (const [name, s] of Object.entries(runs)) {
    const json = text(s);
    for (const k of FORBIDDEN_KEYS) assert.ok(!json.includes(`"${k}":`), `${name}: key ${k}`);
  }
});

test('no planted secret, home path or email address anywhere', () => {
  for (const [name, s] of Object.entries(runs)) {
    const json = text(s);
    for (const secret of PLANTED_SECRETS) assert.ok(!json.includes(secret), `${name}: ${secret.slice(0, 6)}…`);
    for (const re of [...SECRET_PATTERNS, ...HOME_PATHS, EMAIL]) {
      const m = json.match(re);
      assert.equal(m, null, `${name}: ${re} matched ${m?.[0]}`);
    }
  }
});

test('no sighting names a fixture project or a planted client-like name', () => {
  for (const [name, s] of Object.entries(runs)) {
    const sightings = text(s.testimony?.sightings ?? []);
    for (const w of [...PROJECT_WORDS, ...CLIENT_NAMES]) {
      assert.ok(!new RegExp(`\\b${w}`, 'i').test(sightings), `${name}: sighting mentions ${w}`);
    }
  }
});

test('--no-quotes: no quote key anywhere', () => {
  assert.equal(runs.noQuotes.meta.quotesIncluded, false);
  assert.ok(!text(runs.noQuotes).includes('"quote":'));
  assert.ok(!text(runs.noQuotes).includes('"quotes":'));
  assert.ok(text(runs.base).includes('"quote":'), 'the default run has quotes, so the check means something');
  assert.ok(text(runs.base).includes('"quotes":'), 'and the quote lists');
});

test('misspellings: only the word, its everyday fix and a count; no name, secret or pasted text; absent under --no-quotes', () => {
  assert.ok(!text(runs.noQuotes).includes('"misspellings"'));
  for (const name of ['base', 'redact'] as const) {
    const list = runs[name].testimony!.misspellings!;
    assert.ok(list.length >= 8, `${name}: the fixtures plant enough to test`);
    for (const m of list) {
      assert.deepEqual(Object.keys(m).sort(), ['count', 'fix', 'word']);
      assert.match(m.word, /^[a-z']+$/);
      assert.match(m.fix, /^[a-z']+$/);
      assert.ok(Number.isInteger(m.count) && m.count >= 1);
    }
    // planted: misspelled client names, a private word, and typos inside code, quotes and a paste
    for (const w of [...PROJECT_WORDS, ...CLIENT_NAMES, 'globx', 'prizma', 'salary', 'salery', 'recieved', 'occured', 'brokn']) {
      assert.ok(!list.some((m) => m.word === w || m.fix === w), `${name}: ${w}`);
    }
  }
});

test('the fix loop: subjects and times only, on its own offense; absent under --no-quotes; no diff text anywhere', () => {
  for (const name of ['base', 'redact'] as const) {
    const items = runs[name].github!.shame.items;
    const loop = items.find((i) => i.id === 'fix-spiral')!.loop!;
    assert.deepEqual(loop.map((s) => s.title), ['fix build', 'fix build again', 'fix teh recieve handler typo', 'try again']);
    for (const s of loop) assert.deepEqual(Object.keys(s).sort(), ['at', 'title']);
    assert.deepEqual(items.filter((i) => i.loop).map((i) => i.id), ['fix-spiral']);
  }
  assert.ok(runs.noQuotes.github!.shame.items.some((i) => i.id === 'fix-spiral'), 'the offense itself stays');
  assert.ok(!text(runs.noQuotes).includes('"loop":'));
  for (const [name, s] of Object.entries(runs)) {
    for (const t of [PLANTED_DIFF_TEXT, 'timeoutMs', 'timeouts.ts']) assert.ok(!has(text(s), t), `${name}: ${t}`);
  }
});

test('--gh-redact-private: no private repo name, title or URL anywhere, story included', () => {
  const gh = runs.redact.github!;
  assert.equal(gh.meta.redactedPrivate, true);
  const json = text(runs.redact);
  for (const t of PRIVATE_TEXT) assert.ok(!has(json, t), `private text leaked: ${t}`);
  for (const t of PRIVATE_TEXT) assert.ok(!has(text(gh.story), t), `story: ${t}`);
});

/**
 * Repo names, logins, every receipt title and quote, and every fix-loop subject in this run. Quotes under 8 characters
 * ("LGTM") are stock phrases, not user text a title could leak, so they are skipped.
 */
function forbiddenInShareCopy(gh: GitHubStats): string[] {
  const receiptText = gh.shame.items.flatMap((i) => [...i.receipts.flatMap((r) => [r.title, r.quote]), ...(i.loop ?? []).map((s) => s.title)])
    .filter((t): t is string => !!t && t.length >= 8);
  return [...REPO_WORDS, ...LOGINS, gh.meta.login, ...receiptText];
}

test('every charge: title, stat and shareLine hold no repo name, login, receipt title or quote', () => {
  for (const [name, s] of Object.entries(runs)) {
    const gh = s.github!;
    const bad = forbiddenInShareCopy(gh);
    for (const item of gh.shame.items) {
      for (const field of [item.title, item.stat, item.shareLine]) {
        for (const b of bad) {
          const re = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          assert.ok(!re.test(field), `${name}/${item.id}: "${field}" contains ${b}`);
        }
      }
    }
  }
});

// ---------------------------------------------------------------- share

type ShareModule = typeof import('../../web/src/share/data');
type LayoutModule = typeof import('../../web/src/share/layout');
type ScreensModule = typeof import('../../web/src/share/screens');
type SlidesModule = typeof import('../../web/src/lib/slides');
type ImageStatsModule = typeof import('../../web/src/lib/imageStats');

const measure = (t: string, font: { size: number }) => t.length * font.size * 0.6;
const MONTH = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}\b/;
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/;
const YEAR = /\b(19|20)\d{2}\b/;

test('share content (every card and the copied text): signed by the viewer, nothing private, no "roast", no dates outside the period line', async () => {
  const data: ShareModule = await import(pathToFileURL(join(WEB_SHARE, 'data.ts')).href);
  const layout: LayoutModule = await import(pathToFileURL(join(WEB_SHARE, 'layout.ts')).href);
  for (const [name, s] of Object.entries(runs)) {
    const gh = s.github!;
    const share = data.toShareData(gh);
    assert.equal(gh.meta.isViewer, true);
    assert.equal(share.handle, `@${gh.meta.login}`);
    const specs = [
      { card: 'summary' as const },
      ...gh.shame.items.map((i) => ({ card: 'offense' as const, chargeId: i.id })),
    ];
    // prompts to Claude and misspelled words stay on their slides
    const notes = runs.base.testimony!;
    const prompts = notes.sightings.flatMap((s) => [s.quote, ...(s.quotes ?? [])]).filter((q): q is string => !!q && q.length >= 8);
    assert.ok(prompts.length > 0, 'there are prompts to leak, so the check means something');
    const bad = [...forbiddenInShareCopy(gh), ...prompts, ...(notes.misspellings ?? []).map((m) => m.word)];
    for (const spec of specs) {
      const texts: string[] = [];
      const collect = (ops: readonly { kind: string; text?: string; ops?: unknown[] }[]) => {
        for (const op of ops) {
          if (op.kind === 'text' && op.text) texts.push(op.text);
          if (op.kind === 'group') collect(op.ops as never);
        }
      };
      collect(layout.layoutCard(spec, share, measure) as never);
      texts.push(data.shareText(spec, share));
      const label = `${name}/${spec.card}${'chargeId' in spec ? `/${spec.chargeId}` : ''}`;
      assert.ok(texts.includes(share.handle!), `${label}: signed`);
      // the handle is the one login allowed: drop it, then look for any other mention
      const all = texts.join('\n').split(share.handle!).join(' ');
      assert.ok(all.includes(share.dates), `${label}: the exact dates travel with the label`);
      // Card text is built from share-safe fields only (no repo names, receipts or quotes).
      assert.doesNotMatch(all, ROAST, label);
      for (const b of bad) {
        const re = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        assert.ok(!re.test(all), `${label}: contains ${b}`);
      }
      for (const re of [...SECRET_PATTERNS, ...HOME_PATHS, EMAIL]) assert.equal(all.match(re), null, `${label}: ${re}`);
      // Only the period line may carry a date: drop it and the label, then look for any other.
      const rest = all.split(share.dates).join(' ').split(share.label).join(' ');
      for (const re of [MONTH, ISO_DATE, YEAR]) {
        const m = rest.match(re);
        assert.equal(m, null, `${label}: date outside the period line: ${m?.[0]}`);
      }
    }
  }
});

/**
 * A slide's image shows what the slide shows (the user picks it and sees it first), except anything
 * from a private repo. The images are drawn from `publicOnly` stats and nothing else.
 */
test('slide images: no private repo name, title, subject or URL is there to be drawn; what is public stays', async () => {
  const { publicOnly }: ImageStatsModule = await import(pathToFileURL(join(WEB, 'lib', 'imageStats.ts')).href);
  const { buildSlides }: SlidesModule = await import(pathToFileURL(join(WEB, 'lib', 'slides.ts')).href);
  for (const [name, s] of Object.entries(runs)) {
    const gh = s.github!;
    const shown = publicOnly(gh);
    for (const t of PRIVATE_TEXT) assert.ok(!has(text(shown), t), `${name}: private text for the images: ${t}`);
    const keys = (github: GitHubStats) => buildSlides({ github, testimony: s.testimony }).map((x) => x.key);
    assert.deepEqual(keys(shown), keys(gh), `${name}: every slide has an image`);
    const receipts = (github: GitHubStats) => github.shame.items.flatMap((i) => i.receipts);
    assert.deepEqual(receipts(shown), receipts(gh).filter((r) => !r.private));
  }
  assert.ok([...PRIVATE_TEXT].some((t) => has(text(runs.base.github), t)), 'there is private text to leave out, so the check means something');
});

test('the text copied with a slide: no repo name, login, receipt title, prompt or misspelling', async () => {
  const data: ShareModule = await import(pathToFileURL(join(WEB_SHARE, 'data.ts')).href);
  const screens: ScreensModule = await import(pathToFileURL(join(WEB_SHARE, 'screens.ts')).href);
  const { buildSlides }: SlidesModule = await import(pathToFileURL(join(WEB, 'lib', 'slides.ts')).href);
  for (const [name, s] of Object.entries(runs)) {
    const gh = s.github!;
    const share = data.toShareData(gh);
    const slides = buildSlides({ github: gh, testimony: s.testimony });
    const notes = runs.base.testimony!;
    const prompts = notes.sightings.flatMap((x) => [x.quote, ...(x.quotes ?? [])]).filter((q): q is string => !!q && q.length >= 8);
    const bad = [...forbiddenInShareCopy(gh), ...prompts, ...(notes.misspellings ?? []).map((m) => m.word)];
    for (const slide of screens.sharedSlides(slides)) {
      const copied = screens.choiceText({ card: 'slide', key: slide.key }, slides, share).split(share.handle!).join(' ');
      assert.doesNotMatch(copied, ROAST, `${name}/${slide.key}`);
      for (const b of bad) {
        const re = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        assert.ok(!re.test(copied), `${name}/${slide.key}: contains ${b}`);
      }
    }
  }
});
