import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubShameId, GitHubStats, ShameItem, Testimony } from '../api/types';
import {
  CLEAN_LINE,
  SAMPLE_NOTE,
  formatPeriodDates,
  labelSlug,
  shareFilename,
  shareText,
  sortedBars,
  toShareData,
  type ShareCardSpec,
  type ShareData,
} from './data.ts';
import { CARD_COPY, CARD_SIZES, cardSize, fitText, lowlightEyebrow, layoutCard, MARGIN, opBounds, wrapLines, type Box, type DrawOp, type Font, type Measure } from './layout.ts';
import { savedWithout, SHARE_COPY, slideshowProgress } from './copy.ts';
import { contrast, PERSONA_THEME, THEMES, themeFor } from './theme.ts';

/** Conservative fake: caps and digits wide, heavy weights wider. */
const measure: Measure = (text: string, font: Font) => {
  let w = 0;
  for (const ch of text) {
    if (ch === ' ') w += 0.28;
    else if (/[A-Z0-9%@]/.test(ch)) w += 0.7;
    else if (/[a-z]/.test(ch)) w += 0.56;
    else w += 0.5;
  }
  return w * font.size * (font.weight >= 800 ? 1.08 : 1);
};

const sample = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as {
  github: GitHubStats;
  testimony?: Testimony;
};

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

/** Every repo-ish name, title, summary and quote in the stats, prompts to Claude included (8 characters or more: "ship" is only a word). */
function forbiddenStrings(g: GitHubStats, testimony?: Testimony): string[] {
  const out = new Set<string>();
  for (const s of testimony?.sightings ?? []) for (const q of [s.quote, ...(s.quotes ?? [])]) if (q && q.length >= 8) out.add(q);
  for (const m of testimony?.misspellings ?? []) out.add(m.word);
  for (const item of g.shame.items) {
    out.add(item.summary.replace(/\*\*/g, ''));
    if (item.footnote) out.add(item.footnote);
    for (const s of item.loop ?? []) out.add(s.title);
    for (const r of item.receipts) {
      out.add(r.label);
      const repo = r.label.split(/[#@]/)[0];
      if (repo.includes('/')) {
        out.add(repo);
        out.add(repo.split('/')[1]);
      }
      if (r.title) out.add(r.title);
      if (r.quote) out.add(r.quote);
      if (r.url) out.add(r.url);
    }
  }
  for (const m of g.story.months) if (m.topRepo) out.add(m.topRepo);
  for (const a of g.story.acts) for (const b of a.beats) for (const r of b.receipts) out.add(r.label);
  for (const c of g.shame.callbacks) out.add(c);
  return [...out].filter((s) => s.length >= 4);
}

function allCardSpecs(data: ShareData): ShareCardSpec[] {
  return [{ card: 'summary' }, ...data.charges.map((c) => ({ card: 'offense' as const, chargeId: c.id }))];
}

function texts(ops: DrawOp[]): string[] {
  return ops.flatMap((op) => (op.kind === 'text' ? [op.text] : op.kind === 'group' ? texts(op.ops) : []));
}

// ----------------------------------------------------------------- data

test('no repo name, summary, receipt, quote or prompt on any card or in the copied text', () => {
  const g = sample.github;
  const data = toShareData(g);
  const json = JSON.stringify(data);
  const forbidden = forbiddenStrings(g, sample.testimony);
  assert.ok(sample.testimony!.sightings.some((s) => s.quote && forbidden.includes(s.quote)), 'the prompts are among them');
  for (const s of forbidden) assert.ok(!json.includes(s), `leaked: ${s}`);
  for (const spec of allCardSpecs(data)) {
    const out = shareText(spec, data) + '\n' + texts(layoutCard(spec, data, measure)).join('\n');
    for (const s of forbidden) assert.ok(!out.includes(s), `${spec.card} leaked: ${s}`);
  }
});

test('toShareData reads only the allowed fields', () => {
  const g = clone(sample.github);
  const SENT = 'ZZSENTINELZZ';
  for (const item of g.shame.items) {
    item.summary = SENT;
    item.footnote = SENT;
    item.receipts = [{ source: 'github', label: SENT, title: SENT, quote: SENT, url: SENT }];
  }
  g.story.opening.headline = SENT;
  g.story.closing = SENT;
  g.shame.callbacks = [SENT];
  g.meta.login = SENT;
  g.meta.isViewer = false;
  g.meta.warnings = [SENT];
  const data = toShareData(g);
  assert.ok(!JSON.stringify(data).includes(SENT));
  for (const spec of allCardSpecs(data)) assert.ok(!texts(layoutCard(spec, data, measure)).join(' ').includes(SENT));
});

test("the viewer's own handle is on every card and in the copied text; nobody else's is", () => {
  const g = clone(sample.github);
  g.meta.login = 'octo-cat';
  g.meta.isViewer = true;
  const data = toShareData(g);
  assert.equal(data.handle, '@octo-cat');
  for (const spec of allCardSpecs(data)) {
    assert.ok(texts(layoutCard(spec, data, measure)).includes('@octo-cat'), `${spec.card} shows the handle`);
    assert.ok(shareText(spec, data).includes('(@octo-cat)'), `${spec.card} text has the handle`);
  }
  g.meta.isViewer = false;
  const other = toShareData(g);
  assert.equal(other.handle, undefined);
  for (const spec of allCardSpecs(other)) {
    assert.ok(![...texts(layoutCard(spec, other, measure)), shareText(spec, other)].join(' ').includes('octo-cat'), spec.card);
  }
  g.meta.isViewer = true;
  g.meta.login = 'bad handle!';
  assert.equal(toShareData(g).handle, undefined);
});

test('no date reaches a card except the period dates', () => {
  const data = toShareData(sample.github);
  const DATE = /\b(19|20)\d\d-\d\d|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/;
  for (const spec of allCardSpecs(data)) {
    for (const t of texts(layoutCard(spec, data, measure))) {
      if (t === data.dates) continue;
      assert.ok(!DATE.test(t) || t === `GITHUB WRAPPED ${data.label}`.toUpperCase(), `${spec.card}: ${t}`);
    }
  }
});

test('bars: tallest first, at most 60, no zero days', () => {
  const bars = sortedBars(sample.github.calendar.map((d) => d.count));
  assert.ok(bars.length <= 60);
  for (let i = 1; i < bars.length; i++) assert.ok(bars[i - 1] >= bars[i]);
  assert.ok(bars.every((b) => b > 0));
  assert.deepEqual(sortedBars([0, 3, 1, 2]), [3, 2, 1]);
});

test('copied text is the humblebrag (sarcastic-deck §4)', () => {
  const g = clone(sample.github);
  g.meta.period.label = '2026';
  g.meta.login = 'octo';
  const items: Partial<ShameItem>[] = [
    { id: 'force-pushes', title: 'Force Push Enthusiast', stat: '104 force pushes', shareLine: 'History is whatever I say it is.', basis: 'exact', rank: 1, tier: 'count' },
    { id: 'ghost-towns', title: 'Mayor of Ghost Town', stat: '57 ghost repos', shareLine: 'Population: zero', basis: 'exact', rank: 2, tier: 'count' },
    { id: 'ai-coauthor', title: 'Co-Authored-By: Robots', stat: '62% credit Claude', shareLine: 'x', basis: 'exact', rank: 3, tier: 'count' },
  ];
  g.shame.items = items.map((x) => ({ ...g.shame.items[0], ...x }) as ShameItem);
  g.shame.score = 81;
  g.shame.scoreLabel = 'Legendary Disaster';
  g.shame.persona = { id: 'outlaw', name: 'The Outlaw', line: 'x', sentence: '90 days without --force.', sideOf: 'The Undertaker' };
  const expected =
    "Thrilled to share my GitHub Wrapped 2026 (@octo) 🚀 I'm The Outlaw, with a side of The Undertaker. Shame score: 81 (Legendary Disaster). " +
    "Key achievements: 104 force pushes · 57 ghost repos · 62% credit Claude. New Year's resolution: 90 days without --force. Agree? #grateful #shipping";
  assert.equal(shareText({ card: 'summary' }, toShareData(g)), expected);
  // "New Year's resolution:" never carries a year of its own
  assert.ok(!/resolution\W+(19|20)\d\d/i.test(expected));
  // a resolution without a full stop still ends its sentence before the sign-off
  g.shame.persona.sentence = 'Ship less';
  assert.ok(shareText({ card: 'summary' }, toShareData(g)).includes("New Year's resolution: Ship less. Agree?"));
  g.shame.persona.sentence = '90 days without --force.';
  g.shame.items[1].basis = 'sample';
  const t = shareText({ card: 'summary' }, toShareData(g));
  assert.ok(t.includes('· 57 ghost repos* ·'));
  assert.ok(t.endsWith(`#shipping\n${SAMPLE_NOTE}`));
  assert.ok(SAMPLE_NOTE.includes('sample'), 'sampled numbers stay labelled as samples');
  const one = shareText({ card: 'offense', chargeId: 'ghost-towns' }, toShareData(g));
  assert.equal(
    one,
    `Thrilled to share my GitHub Wrapped 2026 (@octo) 🚀 Humbled to announce lowlight #2: Mayor of Ghost Town (57 ghost repos*). Population: zero. I'm The Outlaw. Agree? #grateful #shipping\n${SAMPLE_NOTE}`,
  );
  g.meta.isViewer = false;
  assert.ok(shareText({ card: 'summary' }, toShareData(g)).startsWith("Thrilled to share my GitHub Wrapped 2026 🚀 I'm The Outlaw"));
  g.shame.items = [];
  const clean = shareText({ card: 'summary' }, toShareData(g));
  assert.ok(clean.includes('Key achievements: none, which is the suspicious part.'), clean);
  assert.ok(!clean.includes('*'));
});

test('a missing offense falls back to the summary; no offenses still makes a card', () => {
  const g = clone(sample.github);
  g.shame.items = [];
  const data = toShareData(g);
  const ops = layoutCard({ card: 'offense', chargeId: 'typos' }, data, measure);
  assert.equal(ops[0].kind === 'rect' && ops[0].w, CARD_SIZES.summary.w);
  assert.deepEqual(cardSize({ card: 'offense', chargeId: 'typos' }, data), CARD_SIZES.summary);
  assert.equal(shareFilename({ card: 'offense', chargeId: 'typos' }, data), `github-wrapped-${labelSlug(data.label)}-summary.png`);
  assert.ok(texts(layoutCard({ card: 'summary' }, data, measure)).join(' ').includes(CLEAN_LINE));
});

test('filenames and dates', () => {
  assert.equal(labelSlug('2025–26'), '2025-26');
  assert.equal(labelSlug('Mar–May 2026'), 'mar-may-2026');
  assert.equal(labelSlug('Nov 2025 – Feb 2026'), 'nov-2025-feb-2026');
  const data = toShareData(sample.github);
  assert.equal(shareFilename({ card: 'summary' }, data), `github-wrapped-${labelSlug(data.label)}-summary.png`);
  assert.equal(shareFilename({ card: 'offense', chargeId: data.charges[0].id }, data), `github-wrapped-${labelSlug(data.label)}-offense-${data.charges[0].id}.png`);
  assert.equal(formatPeriodDates('2025-12-21', '2026-12-20'), 'Dec 21, 2025 – Dec 20, 2026');
  assert.equal(formatPeriodDates('2026-03-04', '2026-03-04'), 'Mar 4, 2026');
});

// ---------------------------------------------------------------- layout

function worstCase(): GitHubStats {
  const g = clone(sample.github);
  g.meta.period = { ...g.meta.period, label: 'Nov 2025 – Feb 2026', from: '2025-11-30', to: '2026-02-28', kind: 'custom' };
  g.totals.contributions = 999_999;
  g.totals.prsMerged = 999_999;
  g.shame.score = 100;
  g.shame.scoreLabel = 'Legendary Disaster, Somehow Worse';
  g.shame.persona = {
    id: 'robot-manager',
    name: 'The Middle Manager of Robots',
    line: 'Delegates upward, downward and to a language model.',
    sentence: 'Write one function by hand. Unassisted. Then write a second one, also by hand, without asking.',
    sideOf: 'The Arsonist Firefighter',
  };
  const ids: GitHubShameId[] = ['approved-then-reverted', 'abandoned-new-repos', 'changes-requested', 'bot-babysitter', 'terminal-approvals', 'ignored-reviews', 'rejected-issues', 'ci-babysitter', 'late-night'];
  g.shame.items = ids.map((id, i) => ({
    ...sample.github.shame.items[0],
    id,
    rank: i + 1,
    tier: i < 3 ? 'count' : i < 9 ? 'charge' : 'misdemeanor',
    title: i % 2 ? 'Back to the Drawing Board, Again and Again' : 'Approved, Then Reverted',
    stat: `999,999 ${i % 2 ? 'pull requests approved without reading' : 'force pushes'}`,
    shareLine: 'They asked for a review. They are still asking. They will keep asking until the heat death of the universe.',
    basis: i % 2 ? 'sample' : 'exact',
  })) as ShameItem[];
  return g;
}

function sizeOf(ops: DrawOp[]): { w: number; h: number } {
  const bg = ops[0];
  assert.ok(bg.kind === 'rect' && bg.x === 0 && bg.y === 0, 'first op is the background');
  return { w: bg.w, h: bg.h };
}

function insideCircle(b: Box, c: { x: number; y: number; r: number }): boolean {
  return [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].every(([x, y]) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r ** 2 + 0.01);
}

function assertInside(spec: ShareCardSpec, data: ShareData, label: string) {
  const ops = layoutCard(spec, data, measure);
  const size = sizeOf(ops);
  assert.deepEqual(size, cardSize(spec, data), `${label}: background is the card size`);
  const textBoxes: { text: string; box: Box; group?: DrawOp }[] = [];
  for (const { op, box, group } of opBounds(ops, measure)) {
    const where = `${label}: ${op.kind === 'text' ? op.text : op.kind}`;
    const bleeds = (op.kind === 'rect' || op.kind === 'circle') && op.bleed;
    if (!bleeds) assert.ok(box.x0 >= -0.01 && box.y0 >= -0.01 && box.x1 <= size.w + 0.01 && box.y1 <= size.h + 0.01, `outside card: ${where} ${JSON.stringify(box)}`);
    if (op.kind === 'text') {
      assert.ok(op.text.length > 0, `empty text: ${where}`);
      const m = MARGIN - 0.01;
      assert.ok(box.x0 >= m && box.y0 >= m && box.x1 <= size.w - m && box.y1 <= size.h - m, `outside margins: ${where} ${JSON.stringify(box)}`);
      textBoxes.push({ text: op.text, box, group });
    }
  }
  const overlaps = (a: Box, b: Box) => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;
  for (let i = 0; i < textBoxes.length; i++) {
    for (let j = i + 1; j < textBoxes.length; j++) {
      // inside one group, compare in the group's own coordinates (below)
      if (textBoxes[i].group && textBoxes[i].group === textBoxes[j].group) continue;
      assert.ok(!overlaps(textBoxes[i].box, textBoxes[j].box), `${label}: "${textBoxes[i].text}" overlaps "${textBoxes[j].text}"`);
    }
  }
  for (const g of ops) {
    if (g.kind !== 'group') continue;
    const local = opBounds(g.ops, measure);
    const frame = g.ops.find((o) => o.kind === 'circle' || o.kind === 'rect')!;
    const inner = local.filter((l) => l.op.kind === 'text');
    for (const t of inner) {
      const b = t.box;
      const ok = frame.kind === 'circle' ? insideCircle(b, frame) : frame.kind === 'rect' && b.x0 >= frame.x && b.x1 <= frame.x + frame.w && b.y0 >= frame.y && b.y1 <= frame.y + frame.h;
      assert.ok(ok, `${label}: badge text outside its badge: ${(t.op as { text: string }).text}`);
    }
    for (let i = 0; i < inner.length; i++) for (let j = i + 1; j < inner.length; j++) assert.ok(!overlaps(inner[i].box, inner[j].box), `${label}: badge texts overlap`);
  }
  return ops;
}

const ALL_CARDS: ShareCardSpec[] = [
  { card: 'summary' },
  { card: 'offense', chargeId: 'abandoned-new-repos' },
  { card: 'offense', chargeId: 'approved-then-reverted' },
  { card: 'offense', chargeId: 'late-night' },
];

/** With the longest login GitHub allows, and without one (someone else's year). */
function worstVariants(g: GitHubStats): [string, ShareData][] {
  const with_ = (login: string, isViewer: boolean) => toShareData({ ...g, meta: { ...g.meta, login, isViewer } });
  return [
    ['no handle', with_('someone', false)],
    ['handle', with_('someone', true)],
    ['long handle', with_('a'.repeat(39), true)],
    ['wide handle', with_('W'.repeat(39), true)],
  ];
}

test('layout: every card stays inside, inside its margins, without overlaps (worst case)', () => {
  const g = worstCase();
  const single = clone(g);
  single.shame.items = single.shame.items.slice(0, 1);
  const none = clone(g);
  none.shame.items = [];
  for (const [set, stats] of [['many', g], ['one', single], ['none', none]] as [string, GitHubStats][]) {
    for (const [name, data] of worstVariants(stats)) {
      for (const spec of ALL_CARDS) assertInside(spec, data, `${set}/${name}/${spec.card}${spec.card === 'offense' ? `/${spec.chargeId}` : ''}`);
    }
  }
});

test('layout: the highlights show 3 offenses', () => {
  for (const [name, data] of worstVariants(worstCase())) {
    const summary = texts(layoutCard({ card: 'summary' }, data, measure));
    for (const n of ['1', '2', '3']) assert.ok(summary.includes(n), `${name}: rank ${n}`);
    assert.ok(!summary.includes('4'));
  }
});

test('layout: sample stats carry * and the card says so; exact-only cards do not', () => {
  const g = worstCase();
  const data = toShareData(g);
  const exact = texts(layoutCard({ card: 'offense', chargeId: 'approved-then-reverted' }, data, measure));
  assert.ok(!exact.includes(SAMPLE_NOTE));
  const sampled = texts(layoutCard({ card: 'offense', chargeId: 'abandoned-new-repos' }, data, measure));
  assert.ok(sampled.includes(SAMPLE_NOTE));
  assert.ok(sampled.some((t) => t.endsWith('*')));
  const summary = texts(layoutCard({ card: 'summary' }, data, measure));
  assert.ok(summary.includes(SAMPLE_NOTE), 'summary footnote');
  assert.ok(summary.some((x) => x.endsWith('*')), 'summary star');
});

test('layout: real sample data fits on every card', () => {
  const data = toShareData(sample.github);
  for (const spec of allCardSpecs(data)) assertInside(spec, data, `sample/${spec.card}`);
  const clean = clone(sample.github);
  clean.shame.items = [];
  clean.shame.persona = { id: 'clean', name: 'Suspiciously Clean', line: 'Nobody is this innocent.', sentence: 'Released, pending further investigation.' };
  clean.calendar = [];
  assertInside({ card: 'summary' }, toShareData(clean), 'clean/summary');
});

test('layout helpers: wrap, shrink, and cut', () => {
  const font: Font = { size: 10, weight: 400 };
  assert.deepEqual(wrapLines('aa bb cc', font, measure('aa bb', font), measure), ['aa bb', 'cc']);
  // a word longer than the line is broken by characters
  assert.ok(wrapLines('x'.repeat(50), font, 60, measure).every((l) => measure(l, font) <= 60));
  const fit = fitText('The Middle Manager of Robots', { max: 96, min: 56, weight: 900, maxWidth: 760, maxLines: 2 }, measure);
  assert.ok(fit.lines.length <= 2 && fit.font.size <= 96 && fit.font.size >= 56);
  const cut = fitText('word '.repeat(80), { max: 20, min: 20, weight: 400, maxWidth: 200, maxLines: 2 }, measure);
  assert.equal(cut.lines.length, 2);
  assert.ok(cut.lines[1].endsWith('…'));
});

// ---------------------------------------------------------------- colour

/** Every point of every text box, against the topmost shape drawn under it before the text. */
function assertContrast(ops: DrawOp[], label: string) {
  type Shape = { kind: 'rect' | 'circle'; fill: string; x: number; y: number; w?: number; h?: number; r?: number };
  const flat: (Shape | { kind: 'text'; color: string; box: Box; text: string })[] = [];
  const walk = (list: readonly DrawOp[], dx: number, dy: number) => {
    for (const op of list) {
      if (op.kind === 'group') {
        assert.equal(op.rotate, 0, 'contrast check assumes unrotated groups');
        walk(op.ops, dx + op.x, dy + op.y);
      } else if (op.kind === 'rect' && op.fill) flat.push({ kind: 'rect', fill: op.fill, x: op.x + dx, y: op.y + dy, w: op.w, h: op.h });
      else if (op.kind === 'circle') flat.push({ kind: 'circle', fill: op.fill, x: op.x + dx, y: op.y + dy, r: op.r });
      else if (op.kind === 'text') {
        const box = opBounds([op], measure)[0].box;
        flat.push({ kind: 'text', color: op.color, text: op.text, box: { x0: box.x0 + dx, x1: box.x1 + dx, y0: box.y0 + dy, y1: box.y1 + dy } });
      }
    }
  };
  walk(ops, 0, 0);
  const contains = (s: Shape, x: number, y: number) =>
    s.kind === 'rect' ? x >= s.x && x <= s.x + s.w! && y >= s.y && y <= s.y + s.h! : (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r! ** 2;
  flat.forEach((op, i) => {
    if (op.kind !== 'text') return;
    for (let gx = 0; gx <= 8; gx++) {
      for (let gy = 0; gy <= 4; gy++) {
        const x = op.box.x0 + ((op.box.x1 - op.box.x0) * gx) / 8;
        const y = op.box.y0 + ((op.box.y1 - op.box.y0) * gy) / 4;
        let under: Shape | undefined;
        for (let j = 0; j < i; j++) {
          const s = flat[j];
          if (s.kind !== 'text' && contains(s, x, y)) under = s;
        }
        assert.ok(under, `${label}: nothing under "${op.text}"`);
        const c = contrast(op.color, under.fill);
        assert.ok(c >= 4.5, `${label}: "${op.text}" ${op.color} on ${under.fill} is ${c.toFixed(2)}:1`);
      }
    }
  });
}

test('colour: every word on every card reads at 4.5:1 or better, for every persona', () => {
  for (const t of Object.values(THEMES)) {
    assert.ok(contrast(t.ink, t.bg) >= 4.5, `${t.name} ink`);
    assert.ok(contrast(t.ink, t.deco) >= contrast(t.ink, t.bg), `${t.name} deco only raises contrast`);
  }
  const g = worstCase();
  for (const id of Object.keys(PERSONA_THEME)) {
    const gp = clone(g);
    gp.shame.persona.id = id as GitHubStats['shame']['persona']['id'];
    for (const [name, data] of worstVariants(gp)) {
      for (const spec of ALL_CARDS) assertContrast(layoutCard(spec, data, measure), `${id}/${name}/${spec.card}`);
    }
  }
  for (const spec of allCardSpecs(toShareData(sample.github))) assertContrast(layoutCard(spec, toShareData(sample.github), measure), `sample/${spec.card}`);
});

test('colour: one person gets one colour on every card; unknown personas still get a stable one', () => {
  const data = toShareData(sample.github);
  const fills = allCardSpecs(data).map((spec) => {
    const bg = layoutCard(spec, data, measure)[0];
    return bg.kind === 'rect' ? bg.fill : undefined;
  });
  assert.equal(new Set(fills).size, 1);
  assert.equal(fills[0], themeFor(data.persona.id).bg);
  assert.equal(themeFor('someone-new').bg, themeFor('someone-new').bg);
  assert.ok(Object.values(THEMES).some((t) => t.bg === themeFor('someone-new').bg));
});

// ---------------------------------------------------------------- voice

/** wrapped-redesign §1: never in a user-visible string. */
const BANNED = [
  'prosecution', 'prosecutor', 'witness', 'testimony', 'verdict', 'sentence', 'sentencing', 'felony', 'misdemeanor',
  'count', 'counts', 'charge', 'charges', 'the people v', 'mugshot', 'rap sheet', 'exhibit', 'evidence', 'guilty', 'sealed',
  'court', 'trial', 'defendant', 'alibi', 'statute', 'on the record', 'strike from the record', 'case dismissed', 'docket',
  'booking', 'asked and answered', 'hostile witness', 'restraining order', 'confession', 'rests',
];
/** sarcastic-deck §1: the app is sarcastic; it never says so. */
const ROAST_RE = /\broast(s|ed|ing)?\b/i;
const BANNED_RE = new RegExp(`\\b(${BANNED.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');

test('voice: no "roast" and no trial words on any card or in the copied text', () => {
  // Neutral data, so this checks the cards' own words rather than the CLI's copy.
  const g = worstCase();
  g.shame.persona = { ...g.shame.persona, name: 'The Neutral One', line: 'Plain.', sentence: 'Do the thing.', sideOf: 'The Other One' };
  g.shame.scoreLabel = 'Quite A Lot';
  g.shame.items = g.shame.items.map((it, i) => ({ ...it, title: `Title ${i}`, stat: `${i + 1}0 things`, shareLine: 'A plain line.' }));
  const none = clone(g);
  none.shame.items = [];
  for (const stats of [g, none]) {
    for (const [name, data] of worstVariants(stats)) {
      for (const spec of allCardSpecs(data)) {
        const all = [...texts(layoutCard(spec, data, measure)), shareText(spec, data), shareFilename(spec, data)];
        for (const t of all) {
          assert.ok(!BANNED_RE.test(t), `${name}/${spec.card}: "${t.match(BANNED_RE)?.[0]}" in ${t}`);
          assert.ok(!ROAST_RE.test(t), `${name}/${spec.card}: "${t.match(ROAST_RE)?.[0]}" in ${t}`);
        }
      }
    }
  }
});

test('voice: the card chrome is in voice, and the fixed words pass the word checks', () => {
  const fixed = [
    ...Object.values(CARD_COPY), CLEAN_LINE, SAMPLE_NOTE, lowlightEyebrow(1, 18), lowlightEyebrow(4, 18),
    ...Object.values(SHARE_COPY), slideshowProgress(4, 12), savedWithout(1), savedWithout(2),
  ];
  assert.equal(SHARE_COPY.download, 'Save image');
  assert.equal(SHARE_COPY.copyText, 'Copy the humblebrag');
  assert.equal(SHARE_COPY.copied, 'Copied. No take-backs.');
  assert.equal(slideshowProgress(4, 12), 'Slide 4 of 12…');
  for (const t of fixed) {
    assert.ok(!BANNED_RE.test(t), `"${t.match(BANNED_RE)?.[0]}" in ${t}`);
    assert.ok(!ROAST_RE.test(t), t);
  }
  assert.ok(ROAST_RE.test('Roasted') && BANNED_RE.test('the verdict'), 'the checks themselves work');
  // the flat labels are gone from every card, and the straight year line with them
  const data = toShareData(sample.github);
  const flat = /^(TOP OFFENSES|OFFENSES|SHAME SCORE|YOUR GITHUB PERSONALITY|YOUR #\d+ OFFENSE|Personality: .*)$/;
  const yearLine = /\d contributions? · [\d,]+ PRs? merged/;
  for (const spec of allCardSpecs(data)) {
    for (const t of texts(layoutCard(spec, data, measure))) {
      assert.ok(!flat.test(t), `${spec.card}: flat label ${t}`);
      assert.ok(!yearLine.test(t), `${spec.card}: straight year line ${t}`);
    }
  }
  const summary = texts(layoutCard({ card: 'summary' }, data, measure));
  assert.ok(summary.includes(CARD_COPY.persona) && summary.includes(CARD_COPY.scoreDisc));
  const first = texts(layoutCard({ card: 'offense', chargeId: data.charges[0].id }, data, measure));
  assert.ok(first.includes('LOWLIGHT #1. THE HEADLINER.'));
  assert.ok(first.some((t) => t.startsWith(`${CARD_COPY.filedUnder} `)));
  const later = texts(layoutCard({ card: 'offense', chargeId: data.charges[3].id }, data, measure));
  assert.ok(later.includes(`LOWLIGHT #4 OF ${data.charges.length}. NOT EVEN THE WORST.`));
});
