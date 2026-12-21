import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubShameId, GitHubStats, ShameItem, Stats, StoryMonth } from '../api/types.ts';
import { topArtists } from './artists.ts';
import { badgesFor } from './badges.ts';
import { busiestDays } from './calendar.ts';
import { COPY, safeCallbacks, scoreKicker } from './copy.ts';
import { applyDevOverrides } from './devOverrides.ts';
import { buildSlides, CLAUDE_SLIDES_MAX, frameOf, PARKED_SIGHTINGS, PARKED_SOLOS, slideNumberOf, storyMarks, type Slide } from './slides.ts';
import { MISSPELLINGS_MIN } from './wordCloud.ts';
import { interleave, OFFENSE_THEMES, offenseSection, themeGroups } from './themes.ts';

const mock = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as Stats;
const deck = (s: Stats) => buildSlides({ github: s.github, testimony: s.testimony });
const kinds = (s: Stats) => deck(s).map((x) => x.kind);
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
  const order = ['intro', 'episodes', 'announcement', 'sighting', 'offense-theme', 'reveal', 'badges', 'share'];
  const firsts = order.map((kind) => k.indexOf(kind as Slide['kind']));
  assert.ok(firsts.every((i) => i >= 0), `every kind present: ${k.join(',')}`);
  assert.deepEqual([...firsts].sort((a, b) => a - b), firsts);
  assert.equal(k.filter((x) => x === 'offense-theme').length, 3);
  assert.equal(k.filter((x) => x === 'graveyard').length, 1);
  assert.deepEqual(k.filter((x) => x === 'solo' || x === 'solo-beat'), ['solo-beat']);
  assert.ok(k.length >= 12 && k.length <= 17, `12–17 slides, got ${k.length}`);
  assert.equal(k[k.indexOf('announcement') + 1], 'sighting', 'Claude comes right after the announcement');
  for (const cut of ['opening', 'calendar', 'beat', 'claude-intro', 'offenses-intro', 'offense-rest', 'score', 'persona', 'day', 'artists', 'byline']) {
    assert.ok(!(k as string[]).includes(cut), cut);
  }
});

test('keys unique; neighbouring slides differ in colour except within Claude and on the card', () => {
  const slides = deck(mock);
  assert.equal(new Set(slides.map((s) => s.key)).size, slides.length);
  for (let i = 1; i < slides.length; i++) {
    const [a, b] = [slides[i - 1], slides[i]];
    if ((a.kind === 'sighting' && b.kind === 'sighting') || frameOf(a) === frameOf(b)) assert.equal(a.theme, b.theme);
    else assert.notEqual(a.theme, b.theme, `${a.key} → ${b.key}`);
  }
});

test('Vibe Coding Best Practices is always red, and then no other slide is', () => {
  const g = mock.github!;
  const rulesIds = new Set(OFFENSE_THEMES.find((t) => t.id === 'rules')!.offenses as string[]);
  // shift its position: drop items one at a time, keeping at least one rules offense
  const variants: Stats[] = [mock];
  for (const i of g.shame.items) {
    if (rulesIds.has(i.id)) continue;
    const s = clone(mock);
    s.github!.shame.items = s.github!.shame.items.filter((x) => x.id !== i.id);
    variants.push(s, { ...s, testimony: undefined });
  }
  for (const v of variants) {
    const slides = deck(v);
    const rules = slides.filter((s) => s.key === 'theme-rules');
    assert.equal(rules.length, 1);
    assert.equal(rules[0].theme, 'red');
    assert.equal(rules[0].heading, '2026 vibe coding best practices: fully compliant.');
    assert.deepEqual(slides.filter((s) => s.theme === 'red').map((s) => s.key), ['theme-rules']);
    for (let i = 1; i < slides.length; i++) {
      const [a, b] = [slides[i - 1], slides[i]];
      if (!(a.kind === 'sighting' && b.kind === 'sighting') && frameOf(a) !== frameOf(b)) assert.notEqual(a.theme, b.theme, `${a.key} → ${b.key}`);
    }
  }
  // the heading carries the wrapped year of the deck header
  const next = clone(mock);
  next.github!.meta.period.label = '2027';
  assert.equal(deck(next).find((s) => s.key === 'theme-rules')!.heading, '2027 vibe coding best practices: fully compliant.');
  assert.equal(COPY.practicesTitle('2026').toUpperCase(), '2026 VIBE CODING BEST PRACTICES');
  // without it, red is back in the cycle
  const none = clone(mock);
  none.github!.shame.items = none.github!.shame.items.filter((x) => !rulesIds.has(x.id));
  assert.ok(!deck(none).some((s) => s.key === 'theme-rules'));
  assert.ok(deck(none).every((s) => s.theme !== 'paper'));
});

test('misspellings: after the first Claude slide, before The Trained Human, on ink, changing nothing else', () => {
  const slides = deck(mock);
  const at = slides.findIndex((s) => s.kind === 'misspellings');
  assert.equal(slides[at - 1].key, 'sighting-territorial-display');
  assert.equal(slides[at + 1].key, 'sighting-trained-human');
  assert.equal(slides[at].theme, 'ink');
  assert.equal(slides[at].heading, "Don't worry. Daddy Claude will handhold your slowly dulling mind.");
  assert.doesNotMatch(slides[at].heading, /\d/);

  const without = clone(mock);
  delete without.testimony!.misspellings;
  const rest = slides
    .filter((s) => s.kind !== 'misspellings')
    .map((s) => (s.kind === 'badges' ? { ...s, heading: `Your ${mock.github!.shame.items.length} badges` } : s));
  assert.deepEqual(deck(without), rest, 'same picks, layouts and colours, and one badge fewer');

  // one Claude slide: still after it. None: still there, after the announcement
  const one = clone(mock);
  one.testimony!.sightings = one.testimony!.sightings.slice(0, 1);
  assert.deepEqual(kinds(one).slice(2, 5), ['announcement', 'sighting', 'misspellings']);
  const none = clone(mock);
  none.testimony!.sightings = [];
  assert.deepEqual(kinds(none).slice(2, 4), ['announcement', 'misspellings']);
  assert.notEqual(deck(none)[4].theme, 'ink');
});

test("The Trained Human's own line, as asked", () => {
  assert.equal(COPY.trainedHumanLine, "You are Claude's favorite tool call.");
});

test('misspellings: the source line, and the achievement misspelled exactly as asked', () => {
  assert.equal(COPY.misspellingsSource, 'From your Claude transcripts');
  assert.equal(COPY.achievementUnlocked, 'Acheivement Unlokced');
  assert.equal(COPY.achievementName, '#1 spell-ist');
});

test('misspellings: no slide with fewer than 8, under --no-quotes or without Claude', () => {
  const few = clone(mock);
  few.testimony!.misspellings = few.testimony!.misspellings!.slice(0, MISSPELLINGS_MIN);
  assert.ok(kinds(few).includes('misspellings'));
  few.testimony!.misspellings!.pop();
  assert.ok(!kinds(few).includes('misspellings'));
  assert.ok(!kinds(applyDevOverrides(mock, '?quotes=0')).includes('misspellings'));
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=claude')).includes('misspellings'));
  assert.ok(kinds(applyDevOverrides(mock, '?drop=github')).includes('misspellings'));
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
  const slides = buildSlides({ github: g });
  const theme = slides.find((s) => s.kind === 'offense-theme');
  assert.ok(theme && theme.kind === 'offense-theme');
  assert.equal(theme.heading, 'Share terminal-approvals');
});

/** The offense section's slides as short tags: solo ids and theme ids. */
function section(slides: Slide[]): string[] {
  return slides.flatMap((s) =>
    s.kind === 'solo' ? [s.item.id] : s.kind === 'solo-beat' ? [s.beat.id] : s.kind === 'offense-theme' ? [s.def.id] : s.kind === 'graveyard' ? ['graveyard'] : [],
  );
}

/** Keep only these full beats in the story. */
function withBeats(g: GitHubStats, ids: string[]): GitHubStats {
  const copy = clone(g);
  for (const act of copy.story.acts) act.beats = act.beats.filter((b) => b.kind === 'teaser' || ids.includes(b.id));
  return copy;
}

test('solos: blink-merge gets a slide; cowboy-merge (parked) and lgtm-huge have none, in Self-Service or anywhere', () => {
  for (const t of OFFENSE_THEMES) {
    for (const id of ['cowboy-merge', 'lgtm-huge']) assert.ok(!(t.offenses as string[]).includes(id), `${t.id} ${id}`);
    assert.ok(!t.beats.includes('blink-merge'), t.id);
  }
  const g = withItems([item('cowboy-merge', 1, { receipts: [{ source: 'github', label: 'me/a#1' }, { source: 'github', label: 'me/a#2' }] }), item('lgtm-huge', 2)]);
  const slides = buildSlides({ github: g });
  const blink = slides.find((s) => s.key === 'solo-blink-merge');
  assert.ok(blink && blink.kind === 'solo-beat');
  assert.equal(blink.heading, COPY.blinkTitle);
  assert.equal(blink.beat.headline, 'Merged 13 seconds after opening.');
  assert.equal(blink.beat.body, 'A thorough review, by hummingbird standards.');
  // pr-jump on its own does not make a Self-Service slide: it needs an offense
  assert.deepEqual(section(slides), ['blink-merge']);
});

test('the offense section: solos and themes interleave, absent ones skipped', () => {
  // the real-data shape: two solos, no Self-Service remainder, three themes, an lgtm-huge without a slide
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
  assert.deepEqual(section(buildSlides({ github: real })), [
    'rules',
    'blink-merge',
    'in-writing',
    'graveyard',
  ]);
  assert.deepEqual(
    offenseSection(real).map((e) => e.type),
    ['solo', 'theme', 'solo', 'theme', 'theme'],
  );

  // the mock: a Self-Service remainder
  assert.deepEqual(section(deck(mock)), ['self-service', 'blink-merge', 'rules', 'in-writing', 'graveyard']);

  // a missing solo closes the gap; solos left over run on after the themes
  const noBlink = withBeats(real, []);
  assert.deepEqual(section(buildSlides({ github: noBlink })), ['rules', 'in-writing', 'graveyard']);
  const oneTheme = withItems([item('cowboy-merge', 1), item('ghost-towns', 2)]);
  assert.deepEqual(section(buildSlides({ github: oneTheme })), ['graveyard', 'blink-merge']);
  assert.deepEqual(interleave(['a', 'b', 'c'], [1, 2, 3, 4]), ['a', 1, 'b', 2, 'c', 3, 4]);
  assert.deepEqual(interleave([], [1, 2]), [1, 2]);
  assert.deepEqual(interleave(['a', 'b'], []), ['a', 'b']);
});

test('the offense section: only solos means no Self-Service slide, and no clean slide', () => {
  const g = withItems([item('cowboy-merge', 1)]);
  const k = buildSlides({ github: g }).map((s) => s.kind);
  assert.ok(!k.includes('offense-theme') && !k.includes('clean'));
  assert.deepEqual(section(buildSlides({ github: g })), ['blink-merge']);
  // only the blink-merge beat still counts as something to report
  const beatOnly = withItems([]);
  assert.deepEqual(section(buildSlides({ github: beatOnly })), ['blink-merge']);
  assert.ok(!buildSlides({ github: beatOnly }).some((s) => s.kind === 'clean'));
});

test('cowboy-merge is parked: no slide, nothing in its place, the others keep their order and colours, and it still counts', () => {
  assert.deepEqual(PARKED_SOLOS, ['cowboy-merge']);
  // still a solo as far as the section goes: emptying the list brings the slide back
  const [first] = offenseSection(mock.github!);
  assert.ok(first.type === 'solo' && first.kind === 'offense' && first.item.id === 'cowboy-merge');
  assert.ok(!deck(mock).some((s) => s.kind === 'solo'));
  // blink-merge is as it was: after the first theme, in the same colour
  const slides = deck(mock);
  const blink = slides.findIndex((s) => s.key === 'solo-blink-merge');
  assert.equal(slides[blink - 1].key, 'theme-self-service');
  assert.equal(slides[blink].theme, 'cobalt');
  // the post still has its number, and it is a badge
  const exact = clone(mock);
  exact.github!.shame.items.find((i) => i.id === 'cowboy-merge')!.basis = 'exact';
  assert.match(deck(exact).find((s) => s.kind === 'announcement')!.heading, /^37 blindly merged/);
  assert.ok(badgesFor(mock.github!, mock.testimony).some((b) => b.key === 'cowboy-merge'));
  // the only offense: no slide of its own, but not "Nothing to report."
  const only = withBeats(withItems([item('cowboy-merge', 1)]), []);
  assert.deepEqual(buildSlides({ github: only }).map((s) => s.kind), ['intro', 'episodes', 'announcement', 'reveal', 'badges', 'share']);
});

test('the offense section: neighbours differ in colour whichever solos and themes exist', () => {
  const ids: GitHubShameId[] = ['cowboy-merge', 'rubber-stamp', 'merged-red', 'commit-crimes', 'stale-prs', 'lgtm-huge'];
  for (let mask = 0; mask < 2 ** ids.length; mask++) {
    const g = withItems(ids.filter((_, i) => mask & (1 << i)).map((id, i) => item(id, i + 1)));
    for (const github of [g, withBeats(g, [])]) {
      const slides = buildSlides({ github, testimony: mock.testimony });
      slides.slice(1).forEach((s, i) => {
        const prev = slides[i];
        if (frameOf(s) !== frameOf(prev) && (s.kind !== 'sighting' || prev.kind !== 'sighting')) assert.notEqual(s.theme, prev.theme, `${prev.key} / ${s.key}`);
      });
    }
  }
});

test('themes: empty themes are skipped, ids appear in at most one theme', () => {
  const seen = new Set<string>();
  for (const t of OFFENSE_THEMES) for (const id of t.offenses) {
    assert.ok(!seen.has(id), id);
    seen.add(id);
  }
  const g = withItems([item('typos', 1), item('ignored-reviews', 2)]);
  assert.deepEqual(themeGroups(g).map((x) => x.def.id), ['in-writing', 'graveyard']);
  const k = buildSlides({ github: g }).map((s) => s.kind);
  assert.equal(k.filter((x) => x === 'offense-theme').length, 1);
  assert.equal(k.filter((x) => x === 'graveyard').length, 1);
  assert.ok(!k.includes('clean'));
});

test('The Graveyard: its stones, a heading of their stats, always night, no other slide is', () => {
  const graveyard = (items: ShameItem[]) => {
    const slides = buildSlides({ github: withItems(items) });
    assert.ok(slides.every((s) => (s.kind === 'graveyard') === (s.theme === 'night')));
    const s = slides.find((x) => x.kind === 'graveyard');
    return s?.kind === 'graveyard' ? { heading: s.heading, stones: s.stones.map((i) => i.id) } : null;
  };
  const all = [item('ignored-reviews', 1, { stat: '5 reviews ignored' }), item('stale-prs', 2, { stat: '4 PRs rotting' }), item('ghost-towns', 3, { stat: '12 ghost repos' })];
  assert.deepEqual(graveyard(all), { heading: '12 ghost repos, 4 PRs rotting, 5 reviews ignored', stones: ['ghost-towns', 'stale-prs', 'ignored-reviews'] });
  assert.deepEqual(graveyard(all.slice(0, 1)), { heading: '5 reviews ignored', stones: ['ignored-reviews'] });
  assert.deepEqual(graveyard([item('draft-forever', 1)])?.stones, ['draft-forever']);
  assert.equal(graveyard([item('typos', 1), item('ghosted-issues', 2)]), null);
});

test('an offense without a slide is still something to report: any offense at all means no clean slide', () => {
  const every = mock.github!.shame.items.map((i) => i.id);
  for (const id of new Set<GitHubShameId>([...every, 'lgtm-huge', 'ghosted-issues', 'rejected-issues', 'changes-requested', 'ai-coauthor'])) {
    const slides = buildSlides({ github: withBeats(withItems([item(id, 1)]), []) });
    assert.ok(!slides.some((s) => s.kind === 'clean'), id);
  }
  for (const id of ['lgtm-huge', 'ghosted-issues', 'rejected-issues', 'changes-requested'] as const) {
    assert.deepEqual(section(buildSlides({ github: withBeats(withItems([item(id, 1)]), []) })), [], id);
  }
});

test('ai-coauthor has no deck slide and joins no theme, but alone it is still something to report', () => {
  for (const t of OFFENSE_THEMES) assert.ok(!t.offenses.includes('ai-coauthor'), t.id);
  assert.ok(mock.github!.shame.items.some((i) => i.id === 'ai-coauthor'));
  const only = withBeats(withItems([item('ai-coauthor', 1)]), []);
  assert.deepEqual(buildSlides({ github: only }).map((s) => s.kind), ['intro', 'episodes', 'announcement', 'reveal', 'badges', 'share']);
  const nothing = withBeats(withItems([]), []);
  assert.ok(buildSlides({ github: nothing }).some((s) => s.kind === 'clean'));
});

test('the clean case: one "Nothing to report" slide, then the reveal', () => {
  const k = kinds(applyDevOverrides(mock, '?charges=0'));
  assert.ok(k.includes('clean'));
  assert.ok(!k.includes('offense-theme'));
  assert.equal(k[k.indexOf('clean') + 1], 'reveal');
});

test('no GitHub data: cold open, the gh auth slide, then Claude', () => {
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github')).slice(0, 3), ['intro', 'connect', 'sighting']);
  assert.deepEqual(kinds(applyDevOverrides(mock, '?drop=github,claude')), ['intro', 'connect']);
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=claude')).includes('sighting'));
});

function claudeSlides(slides: Slide[]) {
  return slides.filter((s): s is Extract<Slide, { kind: 'sighting' }> => s.kind === 'sighting');
}

test('Claude: at most 3 slides, the first three sightings in order, laid out poster, chat, terminal', () => {
  const all = mock.testimony!.sightings.filter((s) => !PARKED_SIGHTINGS.includes(s.type));
  assert.equal(all.length, 4);
  assert.equal(CLAUDE_SLIDES_MAX, 3);
  const m = clone(mock);
  m.testimony!.sightings = all;
  const cs = claudeSlides(deck(m));
  assert.deepEqual(cs.map((s) => s.sighting.type), all.slice(0, 3).map((s) => s.type));
  assert.deepEqual(cs.map((s) => s.layout), ['poster', 'chat', 'terminal']);
  assert.deepEqual(cs.map((s) => s.heading), all.slice(0, 3).map((s) => s.title));
  assert.deepEqual(cs.map((s) => s.key), all.slice(0, 3).map((s) => `sighting-${s.type}`));

  // fewer sightings: the layouts still go by position
  for (const n of [1, 2]) {
    const t = clone(mock);
    t.testimony!.sightings = all.slice(0, n);
    assert.deepEqual(claudeSlides(deck(t)).map((s) => s.layout), ['poster', 'chat', 'terminal'].slice(0, n));
  }
  const t = clone(mock);
  t.testimony!.sightings = [];
  assert.equal(claudeSlides(deck(t)).length, 0);
});

test('Claude: Minimum Viable Management is parked: no slide, nothing moves up, the others keep their layouts', () => {
  assert.deepEqual(PARKED_SIGHTINGS, ['minimum-viable-management']);
  const all = mock.testimony!.sightings;
  assert.equal(all[1].type, 'minimum-viable-management');
  assert.equal(all.length, 5, 'there are later sightings that could have moved up');
  const withSightings = (sightings: typeof all) => {
    const t = clone(mock);
    t.testimony!.sightings = sightings;
    return deck(t);
  };
  const layouts = (sightings: typeof all) => claudeSlides(withSightings(sightings)).map((s) => [s.sighting.type, s.layout]);
  assert.deepEqual(layouts(all), [
    ['territorial-display', 'poster'],
    ['trained-human', 'terminal'],
  ]);
  // wherever it ranks, it only leaves its own place empty
  const [a, mvm, c, ...rest] = all;
  assert.deepEqual(layouts([mvm, a, c, ...rest]), [[a.type, 'chat'], [c.type, 'terminal']]);
  assert.deepEqual(layouts([a, c, mvm, ...rest]), [[a.type, 'poster'], [c.type, 'chat']]);
  // on its own: no Claude slide, and no colour used up
  assert.deepEqual(withSightings([mvm]), withSightings([]));
});

test('Claude: neighbouring Claude slides never share a layout, with or without GitHub or quotes', () => {
  for (const q of ['', '?drop=github', '?quotes=0']) {
    const cs = claudeSlides(deck(applyDevOverrides(mock, q)));
    assert.equal(cs.length, 2, q);
    for (let i = 1; i < cs.length; i++) assert.notEqual(cs[i - 1].layout, cs[i].layout, q);
  }
});

test('Claude: no hiding, no said-vs-did, no extras in the deck', () => {
  const k = kinds(mock) as string[];
  for (const gone of ['said-did', 'claude-hidden']) assert.ok(!k.includes(gone), gone);
  for (const s of claudeSlides(deck(mock))) {
    assert.deepEqual(Object.keys(s).sort(), ['heading', 'key', 'kind', 'layout', 'sighting', 'theme']);
  }
  assert.ok(!/hide|hidden/i.test(JSON.stringify(COPY)), 'no hide strings');
});

test('the announcement: heading is the intro; no merges, no slide', () => {
  const a = deck(mock).find((s) => s.kind === 'announcement');
  assert.ok(a && a.kind === 'announcement');
  assert.equal(a.heading, '912 merged pull requests taught me 3 things about B2B sales:');
  assert.deepEqual(Object.keys(a.post), ['intro']);

  const g = withItems([]);
  assert.ok(buildSlides({ github: g }).some((s) => s.kind === 'announcement'), 'no offenses still posts');
  g.totals.prsMerged = 0;
  assert.ok(!buildSlides({ github: g }).some((s) => s.kind === 'announcement'));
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

test('the reveal: a plain heading, and a stage no other slide has', () => {
  for (const q of ['', '?charges=0', '?drop=claude', '?score=20']) {
    const slides = deck(applyDevOverrides(mock, q));
    assert.deepEqual(slides.filter((s) => s.theme === 'arena').map(frameOf).filter((f) => f !== 'reveal'), [], q);
  }
  assert.equal(deck(mock).find((s) => s.kind === 'reveal')!.heading, 'Your class: The Undertaker');
  assert.equal(deck(applyDevOverrides(mock, '?charges=0')).find((s) => s.kind === 'reveal')!.heading, 'Your class: Suspiciously Clean');
});

test('See everything: band kickers and safe callbacks', () => {
  assert.equal(scoreKicker(0), 'Either flawless or very careful.');
  assert.equal(scoreKicker(39), 'Chaos, but it puts things in the calendar.');
  assert.equal(scoreKicker(40), 'Impressive. In the bad way.');
  assert.equal(scoreKicker(90), 'Top marks. Wrong exam.');
  assert.deepEqual(safeCallbacks(['The other 326 days remain a mystery.', 'A', 'B', 'C']), ['A', 'B', 'C']);
  assert.deepEqual(safeCallbacks(mock.github!.shame.callbacks), ['The cowboy still rides alone.']);
  // the co-author callback has nothing to call back to
  const coauthor = ['A', 'Your co-author has declined to comment.', 'B'];
  assert.deepEqual(safeCallbacks(coauthor), ['A', 'B']);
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

test('the badges: the slide after The Reveal and before Share, on the same card', () => {
  const slides = deck(mock);
  const at = slides.findIndex((s) => s.kind === 'reveal');
  assert.deepEqual(slides.slice(at).map((s) => s.kind), ['reveal', 'badges', 'share']);
  const [reveal, badges, share] = slides.slice(at);
  // one mounted frame and one look, but two slides
  assert.equal(frameOf(reveal), frameOf(badges));
  assert.equal(reveal.theme, badges.theme);
  assert.notEqual(reveal.key, badges.key);
  assert.equal(new Set(slides.map(frameOf)).size, slides.length - 1, 'nothing else shares a frame');
  assert.notEqual(frameOf(share), frameOf(badges));
  // the misspellings count
  assert.equal(badges.heading, `Your ${mock.github!.shame.items.length + 1} badges`);
  assert.equal(deck({ ...mock, testimony: undefined }).find((s) => s.kind === 'badges')!.heading, `Your ${mock.github!.shame.items.length} badges`);
  const one = clone(mock);
  one.github!.shame.items = one.github!.shame.items.slice(0, 1);
  delete one.testimony;
  assert.equal(deck(one).find((s) => s.kind === 'badges')!.heading, 'Your 1 badge');
  // none, no slide
  assert.ok(!kinds(applyDevOverrides(mock, '?charges=0')).includes('badges'));
  assert.ok(!kinds(applyDevOverrides(mock, '?drop=github')).includes('badges'));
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
