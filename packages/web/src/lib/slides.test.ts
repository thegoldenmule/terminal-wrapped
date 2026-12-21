import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubShameId, GitHubStats, ShameItem, Sighting, SightingType, Stats, StoryMonth } from '../api/types.ts';
import { topArtists } from './artists.ts';
import { busiestDays } from './calendar.ts';
import { COPY, revealCallbacks, runnerUp, scoreKicker } from './copy.ts';
import { applyDevOverrides } from './devOverrides.ts';
import { buildSlides, slideNumberOf, storyMarks, type Slide } from './slides.ts';
import { aiName, interleave, OFFENSE_THEMES, offenseSection, themeGroups } from './themes.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;
const none = new Set<SightingType>();
const deck = (s: Stats, hidden: ReadonlySet<SightingType> = none) => buildSlides({ github: s.github, testimony: s.testimony, hidden });
const kinds = (s: Stats, hidden: ReadonlySet<SightingType> = none) => deck(s, hidden).map((x) => x.kind);
const clone = <T>(x: T): T => structuredClone(x);

function item(id: GitHubShameId, rank: number, extra: Partial<ShameItem> = {}): ShameItem {
  return {
    id,
    title: `T ${id}`,
    stat: `${rank * 3} things`,
    summary: '',
    shareLine: `Share ${id}`,
    count: 3,
    severity: 2,
    receipts: [],
    basis: 'exact',
    contribution: 10 - rank,
    rank,
    tier: rank <= 3 ? 'count' : rank <= 9 ? 'charge' : 'misdemeanor',
    ...extra,
  };
}

function withItems(items: ShameItem[]): GitHubStats {
  const g = clone(mock.github!);
  g.shame.items = items;
  return g;
}

test('full mock: the deck order of the spec', () => {
  const k = kinds(mock);
  const order = ['intro', 'episodes', 'announcement', 'byline', 'said-did', 'offense-theme', 'reveal', 'share'];
  const firsts = order.map((kind) => k.indexOf(kind as Slide['kind']));
  assert.ok(firsts.every((i) => i >= 0), `every kind present: ${k.join(',')}`);
  assert.deepEqual([...firsts].sort((a, b) => a - b), firsts);
  assert.equal(k.filter((x) => x === 'offense-theme').length, 5);
  assert.deepEqual(k.filter((x) => x === 'solo' || x === 'solo-beat'), ['solo', 'solo-beat']);
  assert.ok(k.length >= 13 && k.length <= 16, `13–16 slides, got ${k.length}`);
  for (const cut of ['opening', 'calendar', 'beat', 'claude-intro', 'offenses-intro', 'offense-rest', 'score', 'persona', 'day', 'artists']) {
    assert.ok(!(k as string[]).includes(cut), cut);
  }
});

test('keys unique; neighbouring slides differ in colour except within Claude', () => {
  const slides = deck(mock);
  assert.equal(new Set(slides.map((s) => s.key)).size, slides.length);
  const claude = new Set(['sighting', 'said-did', 'claude-hidden']);
  for (let i = 1; i < slides.length; i++) {
    const [a, b] = [slides[i - 1], slides[i]];
    if (claude.has(a.kind) && claude.has(b.kind)) assert.equal(a.theme, b.theme);
    else assert.notEqual(a.theme, b.theme, `${a.key} → ${b.key}`);
  }
});

test('headings are plain text', () => {
  for (const s of deck(mock)) {
    assert.ok(s.heading.length > 0, s.key);
    assert.ok(!s.heading.includes('**'), s.key);
  }
});

test('themes: grouped by the fixed map, hero is the best rank, beats fold in as also-lines', () => {
  const g = withItems([item('rubber-stamp', 4), item('terminal-approvals', 2), item('bot-babysitter', 9), item('merged-red', 1)]);
  const groups = themeGroups(g);
  assert.deepEqual(groups.map((x) => x.def.id), ['self-service', 'rules']);
  const self = groups[0];
  assert.equal(self.hero.id, 'terminal-approvals');
  assert.equal(self.also.length, 2);
  assert.deepEqual(self.also[0], { kind: 'offense', item: g.shame.items[0] });
  assert.equal(self.also[1].kind, 'beat');
  assert.equal(self.also[1].kind === 'beat' && self.also[1].beat.id, 'pr-jump');
  const slides = buildSlides({ github: g, hidden: none });
  const theme = slides.find((s) => s.kind === 'offense-theme');
  assert.ok(theme && theme.kind === 'offense-theme');
  assert.equal(theme.heading, 'Share terminal-approvals');
});

/** The offense section's slides as short tags: solo ids and theme ids. */
function section(slides: Slide[]): string[] {
  return slides.flatMap((s) =>
    s.kind === 'solo' ? [s.item.id] : s.kind === 'solo-beat' ? [s.beat.id] : s.kind === 'offense-theme' ? [s.def.id] : [],
  );
}

/** Keep only these full beats in the story. */
function withBeats(g: GitHubStats, ids: string[]): GitHubStats {
  const copy = clone(g);
  for (const act of copy.story.acts) act.beats = act.beats.filter((b) => b.kind === 'teaser' || ids.includes(b.id));
  return copy;
}

test('solos: cowboy-merge, blink-merge and lgtm-huge leave Self-Service and get a slide each', () => {
  for (const t of OFFENSE_THEMES) {
    for (const id of ['cowboy-merge', 'lgtm-huge']) assert.ok(!(t.offenses as string[]).includes(id), `${t.id} ${id}`);
    assert.ok(!t.beats.includes('blink-merge'), t.id);
  }
  const g = withItems([item('cowboy-merge', 1, { receipts: [{ source: 'github', label: 'me/a#1' }, { source: 'github', label: 'me/a#2' }] }), item('lgtm-huge', 2)]);
  const slides = buildSlides({ github: g, hidden: none });
  const cowboy = slides.find((s) => s.key === 'solo-cowboy-merge');
  assert.ok(cowboy && cowboy.kind === 'solo' && cowboy.heading === 'Share cowboy-merge');
  const blink = slides.find((s) => s.key === 'solo-blink-merge');
  assert.ok(blink && blink.kind === 'solo-beat');
  assert.equal(blink.heading, 'Merged 13 seconds after opening.');
  assert.equal(blink.beat.body, 'A thorough review, by hummingbird standards.');
  // pr-jump on its own does not make a Self-Service slide: it needs an offense
  assert.deepEqual(section(slides), ['cowboy-merge', 'blink-merge', 'lgtm-huge']);
});

test('the offense section: solos and themes interleave, absent ones skipped', () => {
  // the real-data shape: three solos, no Self-Service remainder, four themes
  const real = withItems([
    item('cowboy-merge', 3),
    item('lgtm-huge', 6),
    item('merged-red', 1),
    item('force-pushes', 4),
    item('commit-crimes', 2),
    item('stale-prs', 5),
    item('ignored-reviews', 7),
    item('ai-coauthor', 8),
  ]);
  assert.deepEqual(section(buildSlides({ github: real, hidden: none })), [
    'cowboy-merge',
    'rules',
    'blink-merge',
    'in-writing',
    'lgtm-huge',
    'graveyard',
    'left-on-read',
  ]);
  assert.deepEqual(
    offenseSection(real).map((e) => e.type),
    ['solo', 'theme', 'solo', 'theme', 'solo', 'theme', 'theme'],
  );

  // the mock: no lgtm-huge, a Self-Service remainder
  assert.deepEqual(section(deck(mock)), ['cowboy-merge', 'self-service', 'blink-merge', 'rules', 'in-writing', 'graveyard', 'left-on-read']);

  // a missing solo closes the gap; solos left over run on after the themes
  const noBlink = withBeats(real, []);
  assert.deepEqual(section(buildSlides({ github: noBlink, hidden: none })), ['cowboy-merge', 'rules', 'lgtm-huge', 'in-writing', 'graveyard', 'left-on-read']);
  const oneTheme = withItems([item('cowboy-merge', 1), item('lgtm-huge', 2), item('ghost-towns', 3)]);
  assert.deepEqual(section(buildSlides({ github: oneTheme, hidden: none })), ['cowboy-merge', 'graveyard', 'blink-merge', 'lgtm-huge']);
  assert.deepEqual(interleave(['a', 'b', 'c'], [1, 2, 3, 4]), ['a', 1, 'b', 2, 'c', 3, 4]);
  assert.deepEqual(interleave([], [1, 2]), [1, 2]);
  assert.deepEqual(interleave(['a', 'b'], []), ['a', 'b']);
});

test('the offense section: only solos means no Self-Service slide, and no clean slide', () => {
  const g = withItems([item('cowboy-merge', 1)]);
  const k = buildSlides({ github: g, hidden: none }).map((s) => s.kind);
  assert.ok(!k.includes('offense-theme') && !k.includes('clean'));
  assert.deepEqual(section(buildSlides({ github: g, hidden: none })), ['cowboy-merge', 'blink-merge']);
  // only the blink-merge beat still counts as something to report
  const beatOnly = withItems([]);
  assert.deepEqual(section(buildSlides({ github: beatOnly, hidden: none })), ['blink-merge']);
  assert.ok(!buildSlides({ github: beatOnly, hidden: none }).some((s) => s.kind === 'clean'));
});

test('themes: empty themes are skipped, ids appear in at most one theme', () => {
  const seen = new Set<string>();
  for (const t of OFFENSE_THEMES) for (const id of t.offenses) {
    assert.ok(!seen.has(id), id);
    seen.add(id);
  }
  const g = withItems([item('ghost-towns', 1), item('ignored-reviews', 2)]);
  assert.deepEqual(themeGroups(g).map((x) => x.def.id), ['graveyard', 'left-on-read']);
  const k = buildSlides({ github: g, hidden: none }).map((s) => s.kind);
  assert.equal(k.filter((x) => x === 'offense-theme').length, 2);
  assert.ok(!k.includes('clean') && !k.includes('byline'));
});

test('the byline: employee of the month is the name from the metric label, else "Your AI"', () => {
  assert.equal(aiName({ metric: { label: 'mention Claude', value: 71, unit: '%' } }), 'Claude');
  assert.equal(aiName({ metric: { label: 'mention Copilot', value: 12, unit: '%' } }), 'Copilot');
  assert.equal(aiName({ metric: { label: 'AI co-authored', value: 40, unit: '%' } }), 'Your AI');
  assert.equal(aiName({ metric: { label: 'mention ', value: 40, unit: '%' } }), 'Your AI');
  assert.equal(aiName({}), 'Your AI');
  const b = deck(mock).find((s) => s.kind === 'byline');
  assert.equal(b?.heading, 'Employee of the month: Claude');
  assert.equal(runnerUp('octo'), 'Runner-up: @octo');
  assert.equal(runnerUp(''), 'Runner-up: you');
  assert.equal(runnerUp(undefined), 'Runner-up: you');
});

test('the byline is ai-coauthor alone; it never joins a theme', () => {
  const g = withItems([item('ai-coauthor', 1)]);
  const slides = buildSlides({ github: g, hidden: none });
  const byline = slides.find((s) => s.kind === 'byline');
  assert.ok(byline && byline.kind === 'byline' && byline.item.id === 'ai-coauthor');
  assert.ok(!slides.some((s) => s.kind === 'offense-theme' || s.kind === 'clean'));
});

test('the clean case: one "Nothing to report" slide, then the reveal', () => {
  const k = kinds(applyDevOverrides(mock, '?charges=0'));
  assert.ok(k.includes('clean'));
  assert.ok(!k.includes('offense-theme') && !k.includes('byline') && !k.includes('said-did'));
  assert.equal(k[k.indexOf('clean') + 1], 'reveal');
});

test('no GitHub data: cold open, the gh auth slide, then Claude', () => {
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github')).slice(0, 3), ['intro', 'connect', 'sighting']);
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=github')).includes('said-did'), 'no offenses to contradict');
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github,claude')), ['intro', 'connect']);
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=claude')).some((k) => k === 'sighting' || k === 'said-did'));
});

function claudeSlides(slides: Slide[]) {
  return slides.filter((s): s is Extract<Slide, { kind: 'sighting' | 'said-did' }> => s.kind === 'sighting' || s.kind === 'said-did');
}

test('Claude: at most 3 slides; extras fold into the last; the first carries the hidden count', () => {
  const all = mock.testimony!.sightings;
  assert.equal(all.length, 5);
  const cs = claudeSlides(deck(mock));
  assert.equal(cs.length, 3);
  assert.deepEqual(cs.map((s) => s.first), [true, false, false]);
  assert.deepEqual(cs.map((s) => s.extras.length), [0, 0, 2]);
  const shown = new Set([...cs.map((s) => s.sighting.type), ...cs[2].extras.map((s) => s.type)]);
  assert.equal(shown.size, 5);

  const hidden = new Set<SightingType>([all[1].type]);
  const after = claudeSlides(deck(mock, hidden));
  assert.equal(after.length, 3);
  assert.equal(after[0].hiddenCount, 1);
  assert.equal(after[2].extras.length, 1);
  assert.ok(after.every((s) => s.sighting.type !== all[1].type));
});

test('Claude: every sighting hidden leaves one slide that offers them back', () => {
  const hidden = new Set(mock.testimony!.sightings.map((s) => s.type));
  const slides = deck(mock, hidden);
  const h = slides.filter((s) => s.kind === 'claude-hidden');
  assert.equal(h.length, 1);
  assert.ok(h[0].kind === 'claude-hidden' && h[0].hiddenCount === 5);
  assert.equal(h[0].heading, COPY.allHiddenTitle);
});

test('said vs did: one at most, needs a quote and the paired offense', () => {
  const s = mock.testimony!.sightings;
  const cs = claudeSlides(deck(mock));
  const sd = cs.filter((x) => x.kind === 'said-did');
  assert.equal(sd.length, 1);
  assert.ok(sd[0].kind === 'said-did' && sd[0].sighting.type === 'territorial-display' && sd[0].item.id === 'force-pushes');

  // no quotes → no said-vs-did
  assert.ok(!kinds(applyDevOverrides(mock, '?quotes=0')).includes('said-did'));

  // paired offense missing → plain bubbles
  const stats = clone(mock);
  stats.github!.shame.items = stats.github!.shame.items.filter((i) => i.id !== 'force-pushes' && i.id !== 'cowboy-merge');
  assert.ok(!kinds(stats).includes('said-did'));

  // a pairable sighting past the third takes the third slide
  const t = clone(mock);
  const plain: Sighting[] = [
    { ...s[4], type: 'first-contact' },
    { ...s[4], type: 'passive-aggression', title: 'P' },
    { ...s[4], type: 'separation-call', title: 'S' },
    { ...s[4], type: 'rare-admission', title: 'R' },
    { ...s[2] },
  ];
  t.testimony!.sightings = plain;
  const ts = claudeSlides(deck(t));
  assert.equal(ts.length, 3);
  assert.equal(ts[2].kind, 'said-did');
  assert.equal(ts[2].sighting.type, 'minimum-viable-management');
  assert.deepEqual(ts[2].extras.map((x) => x.type), ['separation-call', 'rare-admission']);
});

test('the announcement: on the mock it is the leadership post; heading is the intro; no merges, no slide', () => {
  const a = deck(mock).find((s) => s.kind === 'announcement');
  assert.ok(a && a.kind === 'announcement');
  assert.equal(a.heading, '912 merged pull requests taught me three things about leadership: 🧵');
  assert.equal(a.post.lessons.length, 3);
  assert.equal(a.post.reactions, 'Claude and 0 others');

  const g = withItems([]);
  const short = buildSlides({ github: g, hidden: none }).find((s) => s.kind === 'announcement');
  assert.equal(short?.heading, 'Humbled to share I merged 912 pull requests this year. 🚀');

  g.totals.prsMerged = 0;
  assert.ok(!buildSlides({ github: g, hidden: none }).some((s) => s.kind === 'announcement'));
});

const month = (label: string, from: string, topRepo?: string): StoryMonth => ({
  label,
  from,
  to: from,
  full: true,
  contributions: 1,
  prsOpened: null,
  prsMerged: null,
  ...(topRepo ? { topRepo } : {}),
});

test('top artists (See everything): ranked by months at No. 1, captions from count and run, needs 2 leaders', () => {
  const months = [
    month('Jan 2026', '2026-01-01', 'a/one'),
    month('Feb 2026', '2026-02-01', 'a/one'),
    month('Mar 2026', '2026-03-01', 'a/one'),
    month('Apr 2026', '2026-04-01', 'a/two'),
    month('May 2026', '2026-05-01', 'a/two'),
    month('Jun 2026', '2026-06-01', 'a/three'),
    month('Jul 2026', '2026-07-01', 'a/four'),
  ];
  const chart = topArtists(months)!;
  assert.equal(chart.distinct, 4);
  assert.deepEqual(
    chart.rows.map((r) => [r.repo, r.months, r.caption]),
    [
      ['a/one', 3, 'At this point you should be splitting rent.'],
      ['a/two', 2, 'Ghosted in June.'],
      ['a/four', 1, 'The rebound.'],
      ['a/three', 1, 'We all have that one.'],
    ],
  );
  assert.equal(topArtists([month('Jan 2026', '2026-01-01', 'a/one'), month('Feb 2026', '2026-02-01', 'a/one')]), null);
});

test('busiest days hold at least half of all contributions', () => {
  const days = [
    { date: '2026-01-01', count: 1 },
    { date: '2026-01-02', count: 10 },
    { date: '2026-01-03', count: 0 },
    { date: '2026-01-04', count: 4 },
    { date: '2026-01-05', count: 5 },
  ];
  assert.deepEqual([...busiestDays(days)], ['2026-01-02']);
  assert.deepEqual([...busiestDays([{ date: '2026-01-01', count: 0 }])], []);
  const lit = busiestDays(mock.github!.calendar);
  const sum = mock.github!.calendar.filter((d) => lit.has(d.date)).reduce((a, d) => a + d.count, 0);
  assert.ok(sum * 2 >= mock.github!.totals.contributions!);
  assert.equal(lit.size, 39);
});

test('the reveal: band kickers and safe callbacks', () => {
  assert.equal(scoreKicker(0), 'Either flawless or very careful.');
  assert.equal(scoreKicker(39), 'Chaos, but it puts things in the calendar.');
  assert.equal(scoreKicker(40), 'Impressive. In the bad way.');
  assert.equal(scoreKicker(90), 'Top marks. Wrong exam.');
  assert.deepEqual(revealCallbacks(['The other 326 days remain a mystery.', 'A', 'B', 'C']), ['A', 'B']);
  assert.deepEqual(revealCallbacks(mock.github!.shame.callbacks), ['The cowboy still rides alone.', 'Claude has declined to comment.']);
});

test('the deck never says roast', () => {
  for (const q of ['', '?charges=0', '?drop=github', '?viewer=0', '?quotes=0']) {
    for (const s of deck(applyDevOverrides(mock, q))) assert.ok(!/roast/i.test(s.heading), `${q} ${s.key}`);
  }
  assert.ok(!/roast/i.test(JSON.stringify(COPY)));
  const banned = /\b(roast\w*|prosecut\w*|witness\w*|testimony|verdict|sentenc\w*|felony|misdemeanor|mugshot|exhibit|evidence|guilty|court|trial|defendant|alibi|docket|confession)\b/i;
  const frame = [JSON.stringify(COPY), scoreKicker(0), scoreKicker(20), scoreKicker(50), scoreKicker(90)];
  for (const t of OFFENSE_THEMES) frame.push(t.name);
  for (const f of frame) assert.ok(!banned.test(f), f);
});

test('REST fallback: no calendar marks, episodes still opens', () => {
  const rest = applyDevOverrides(mock, '?gh=rest');
  const k = kinds(rest);
  assert.equal(k[1], 'episodes');
  assert.equal(storyMarks(rest.github!).marks.length, 0);
});

test('See everything marks skip the silence and quiet-month beats', () => {
  const { byBeat } = storyMarks(mock.github!);
  assert.ok(!byBeat.has('silence') && !byBeat.has('quiet-month'));
  assert.ok(byBeat.has('peak-vs-month'));
});

test('The Day and Top Artists are gone from every deck', () => {
  for (const q of ['', '?charges=0', '?drop=claude', '?viewer=0', '?quotes=0', '?gh=partial', '?gh=rest', '?quiet=1']) {
    const k = kinds(applyDevOverrides(mock, q)) as string[];
    assert.ok(!k.includes('day') && !k.includes('artists'), `${q}: ${k.join(',')}`);
  }
});

test('slideNumberOf', () => {
  const slides = deck(mock);
  assert.equal(slideNumberOf(slides, 'intro'), 1);
  assert.equal(slideNumberOf(slides, 'share'), slides.length);
  assert.equal(slideNumberOf(slides, 'connect'), null);
});

test('top artists (See everything): two rows in the same case get different captions', () => {
  const months = ['01', '02', '03', '04', '05', '06'].map((m, i) => month(`M${m}`, `2026-${m}-01`, i < 3 ? 'a/one' : 'a/two'));
  const captions = topArtists(months)!.rows.map((r) => r.caption);
  assert.equal(new Set(captions).size, captions.length, captions.join(' / '));
});

test('themes: a folded beat about the hero example repo is not repeated as an also-line', () => {
  const g = withItems([item('ghost-towns', 1, { receipts: [{ source: 'github', label: 'me/old-thing' }] })]);
  const graveyard = (beats: GitHubStats['story']['acts'][number]['beats']) => {
    const copy = clone(g);
    copy.story.acts = [{ ...copy.story.acts[0], beats }];
    return themeGroups(copy)[0].also.map((a) => (a.kind === 'beat' ? a.beat.id : a.item.id));
  };
  const beat = (id: string, body: string) => ({ id, kind: 'full' as const, headline: 'Last push: July 2011.', body, basis: 'exact' as const });
  assert.deepEqual(graveyard([beat('oldest-repo', '**me/old-thing** has 4 stars.')]), []);
  assert.deepEqual(graveyard([beat('oldest-repo', '**me/other** has 4 stars.')]), ['oldest-repo']);
});
