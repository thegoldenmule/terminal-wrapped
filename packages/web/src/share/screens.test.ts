import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { GitHubStats, Receipt, Testimony } from '../api/types';
import { publicOnly } from '../lib/imageStats.ts';
import { pullRequestCard } from '../lib/pullRequestCard.ts';
import { buildSlides, type Slide } from '../lib/slides.ts';
import { slideshowFilename, slideshowText, toShareData } from './data.ts';
import { choiceFilename, choiceForOffense, choiceId, choiceName, choiceText, FIRST_CHOICE, sharedSlides, slideshowSlides } from './screens.ts';
import { writePdf } from './pdf.ts';
import { viewportToPx } from './snapshot.ts';
import type { ShareChoice } from './types';

const sample = JSON.parse(readFileSync(new URL('../../public/stats.json', import.meta.url), 'utf8')) as { github: GitHubStats; testimony: Testimony };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const slides = buildSlides(sample);
const data = toShareData(sample.github);
const choices: ShareChoice[] = [...sharedSlides(slides).map((s): ShareChoice => ({ card: 'slide', key: s.key })), { card: 'summary' }];

test('every slide can be shared but the cold open and Share itself, in deck order', () => {
  assert.deepEqual(sharedSlides(slides).map((s) => s.key), slides.slice(1, -1).map((s) => s.key));
  assert.ok(choices.some((c) => choiceId(c) === choiceId(FIRST_CHOICE)), 'The Reveal is one of them');
  const names = choices.map((c) => choiceName(c, slides, data));
  assert.equal(new Set(names).size, names.length, 'every thumbnail has its own name');
  assert.ok(names.every((n) => n.length > 2 && n.length <= 40), names.join(' | '));
  const files = choices.map((c) => choiceFilename(c, slides, data));
  assert.equal(new Set(files).size, files.length);
  for (const f of files) assert.match(f, /^github-wrapped-2026-[a-z0-9-]+\.png$/);
});

test('"Brag about this" on See everything: the slide that leads with the offense, else its card', () => {
  assert.deepEqual(choiceForOffense(slides, 'rubber-stamp'), { card: 'slide', key: 'theme-self-service' });
  // its slide is parked
  assert.deepEqual(choiceForOffense(slides, 'cowboy-merge'), { card: 'offense', chargeId: 'cowboy-merge' });
  assert.deepEqual(choiceForOffense(slides, 'stale-prs'), { card: 'slide', key: 'theme-graveyard' });
  assert.deepEqual(choiceForOffense(slides, 'ai-coauthor'), { card: 'offense', chargeId: 'ai-coauthor' });
});

test('the copied text: the slide\'s heading and share line, signed, and no repo name or quote', () => {
  const text = (key: string) => choiceText({ card: 'slide', key }, slides, data);
  const opening = 'Thrilled to share my GitHub Wrapped 2026 (@octocat) 🚀 ';
  assert.equal(text('announcement'), `${opening}Humbled to announce: 912 merged pull requests taught me 3 things about B2B sales. Agree? #grateful #shipping`);
  assert.equal(text('reveal'), choiceText({ card: 'summary' }, slides, data));
  assert.equal(text('badges'), `${opening}Humbled to announce: my ${sample.github.shame.items.length + 1} badges. Agree? #grateful #shipping`);
  assert.ok(text('solo-blink-merge').startsWith(`${opening}Humbled to announce: my most thorough review. Merged `));
  assert.match(text('solo-blink-merge'), /Merged 13 seconds after opening\*\. Agree\?/);
  // a solo offense: parked for now, so made here
  const item = sample.github.shame.items.find((i) => i.id === 'cowboy-merge')!;
  const cowboy: Slide = { key: 'solo-cowboy-merge', kind: 'solo', theme: 'pink', heading: item.stat, item };
  const copied = choiceText({ card: 'slide', key: cowboy.key }, [...slides, cowboy], data);
  assert.ok(copied.includes(`${item.stat}*. ${item.shareLine}`));
  assert.match(copied, /\* from a sample/);

  const forbidden = [
    ...sample.testimony.sightings.flatMap((s) => [s.quote, ...(s.quotes ?? [])]),
    ...(sample.testimony.misspellings ?? []).map((m) => m.word),
    ...sample.github.shame.items.flatMap((i) => [...i.receipts.flatMap((r) => [r.label, r.title, r.quote]), ...(i.loop ?? []).map((l) => l.title)]),
    ...sample.github.story.acts.flatMap((a) => a.beats.flatMap((b) => b.receipts.flatMap((r) => [r.label, r.title]))),
  ].filter((t): t is string => !!t && t.length >= 5);
  for (const c of choices) {
    const copied = choiceText(c, slides, data);
    for (const f of forbidden) assert.ok(!copied.includes(f), `${choiceId(c)}: ${f}`);
    assert.ok(!/\broast/i.test(copied));
  }
});

test('the slideshow: every slide in deck order, from the cold open to the badges', () => {
  const pages = slideshowSlides(slides);
  assert.deepEqual(pages.map((s) => s.key), slides.slice(0, -1).map((s) => s.key));
  assert.equal(pages[0].kind, 'intro');
  assert.equal(pages.at(-1)!.kind, 'badges');
  assert.equal(slideshowFilename(data), 'github-wrapped-2026.pdf');
  assert.equal(slideshowFilename({ ...data, label: '2025–26' }), 'github-wrapped-2025-26.pdf');
});

test('the post for the slideshow: a humblebrag like the copied ones, without a repo name or a quote', () => {
  const { shame } = sample.github;
  const text = slideshowText(data, 13);
  assert.ok(text.startsWith("Thrilled to share my GitHub Wrapped 2026 (@octocat) 🚀 I put it on 13 slides, because one humblebrag wasn't enough. I'm "), text);
  assert.ok(text.includes(`Shame score: ${shame.score} (${shame.scoreLabel}). Swipe for the lowlights. Agree? #grateful`));
  assert.match(slideshowText(data, 1), /on 1 slide,/);
  assert.ok(!slideshowText(toShareData({ ...sample.github, meta: { ...sample.github.meta, isViewer: false } }), 13).includes('@'), "nobody else's handle");
  for (const r of shame.items.flatMap((i) => i.receipts)) assert.ok(!text.includes(r.label));
  for (const s of sample.testimony.sightings) assert.ok(!text.includes(s.quote));
});

// ------------------------------------------------------------ what an image may be drawn from

const SECRET = 'zzprivatezz';
const secretReceipt: Receipt = { source: 'github', label: `${SECRET}/${SECRET}#7`, title: `${SECRET} launch`, quote: SECRET, url: `https://github.com/${SECRET}`, private: true };

test('nothing from a private repo reaches the stage, and the slides keep their places', () => {
  const g = clone(sample.github);
  for (const item of g.shame.items) {
    item.receipts = [secretReceipt, ...item.receipts];
    item.summary = `**${SECRET}** did this.`;
    if (item.loop) item.loop = item.loop.map((s) => ({ ...s, title: SECRET }));
  }
  for (const act of g.story.acts) for (const beat of act.beats) beat.receipts = [secretReceipt, ...beat.receipts];
  for (const m of g.story.months) m.topRepo = SECRET;
  g.shame.callbacks = [SECRET];

  const shown = publicOnly(g);
  assert.ok(JSON.stringify(g).includes(SECRET), 'the check means something');
  assert.ok(!JSON.stringify(shown).includes(SECRET));
  const staged = buildSlides({ github: shown, testimony: sample.testimony });
  assert.deepEqual(staged.map((s) => [s.key, s.theme]), slides.map((s) => [s.key, s.theme]));

  // the slideshow's pages are these slides, its only words this post, and its title and author these
  assert.ok(!JSON.stringify(slideshowSlides(staged)).includes(SECRET));
  assert.ok(!slideshowText(toShareData(g), 13).includes(SECRET));
  const pdf = writePdf([], { title: `GitHub Wrapped ${toShareData(g).label}`, author: toShareData(g).handle });
  assert.ok(!Buffer.from(pdf).includes(SECRET));

  // the pull request leaves with its card rather than another one taking its place
  const blink = staged.find((s) => s.kind === 'solo-beat') as Extract<Slide, { kind: 'solo-beat' }>;
  assert.equal(pullRequestCard(blink.beat), null);
  const loop = staged.find((s) => s.key === 'theme-in-writing') as Extract<Slide, { kind: 'offense-theme' }>;
  assert.equal(loop.hero.id, 'fix-spiral');
  assert.equal(loop.hero.loop, undefined);
});

test('what is public stays in the image', () => {
  const staged = buildSlides({ github: publicOnly(sample.github), testimony: sample.testimony });
  const pr = (list: Slide[]) => pullRequestCard((list.find((s) => s.kind === 'solo-beat') as Extract<Slide, { kind: 'solo-beat' }>).beat);
  assert.ok(pr(slides));
  assert.deepEqual(pr(staged), pr(slides));
  const loop = (list: Slide[]) => (list.find((s) => s.key === 'theme-in-writing') as Extract<Slide, { kind: 'offense-theme' }>).hero.loop;
  assert.ok(loop(slides)!.length > 1);
  assert.deepEqual(loop(staged), loop(slides));
});

test('a fix loop with any private commit, or with none to tell by, is left out', () => {
  const fix = (receipts: Receipt[]) => {
    const g = clone(sample.github);
    const item = g.shame.items.find((i) => i.id === 'fix-spiral')!;
    item.receipts = receipts;
    return publicOnly(g).shame.items.find((i) => i.id === 'fix-spiral')!;
  };
  const open: Receipt = { source: 'github', label: 'octocat/tool@a1b2c3d' };
  assert.ok(fix([open, open]).loop);
  assert.ok(!('loop' in fix([open, secretReceipt])));
  assert.ok(!('loop' in fix([])));
});

test('viewport lengths become px, in every spelling, and nothing else changes', () => {
  assert.equal(viewportToPx('min(5.5vw, 5.5vh)', 1280, 800), 'min(70.4px, 44px)');
  assert.equal(viewportToPx('calc(100dvh - 12rem)', 1280, 800), 'calc(800px - 12rem)');
  assert.equal(viewportToPx('-22vmin .5vmax 240vmax', 1280, 800), '-176px 6.4px 3072px');
  assert.equal(viewportToPx('100cqw var(--x100vw) 100% 3px', 1280, 800), '100cqw var(--x100vw) 100% 3px');
});
