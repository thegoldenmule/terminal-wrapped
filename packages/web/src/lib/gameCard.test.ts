import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARD_INK, CARD_MUTED, CARD_PANEL, CARD_TEXT, cardName, classColour, emblemFor, PANEL_FOIL, RARITY_PLATE, rarityFor, unbroken } from './gameCard.ts';
import { scoreLabel } from './devOverrides.ts';
import { contrast, over } from './palette.ts';

const NAMES = {
  outlaw: 'The Outlaw',
  undertaker: 'The Undertaker',
  'rubber-stamp': 'The Human Rubber Stamp',
  ghost: 'The Ghost',
  arsonist: 'The Arsonist Firefighter',
  retraction: 'The Walking Retraction',
  'robot-manager': 'The Middle Manager of Robots',
  'commit-poet': 'The Commit Poet',
  vampire: 'The Vampire',
  clean: 'Suspiciously Clean',
};

test('every persona has its own emblem; an unknown one gets the generic emblem and still a colour', () => {
  for (const id of Object.keys(NAMES)) assert.equal(emblemFor(id), id);
  for (const id of ['', 'necromancer', 'toString', 'constructor']) assert.equal(emblemFor(id), 'generic', id);
  assert.match(classColour('necromancer'), /^#[0-9a-f]{6}$/i);
  assert.equal(classColour('necromancer'), classColour('necromancer'));
});

test('the rarity changes exactly where the score label does', () => {
  assert.deepEqual([0, 14, 15, 39, 40, 69, 70, 100].map(rarityFor), [
    'common', 'common', 'uncommon', 'uncommon', 'rare', 'rare', 'legendary', 'legendary',
  ]);
  const labels = new Map<string, string>();
  for (let s = 0; s <= 100; s++) {
    const label = labels.get(rarityFor(s)) ?? scoreLabel(s);
    assert.equal(scoreLabel(s), label, `score ${s}`);
    labels.set(rarityFor(s), label);
  }
  assert.equal(labels.size, 4);
});

test('the name: "The" set apart, at most two lines, nothing lost, never wider than the card', () => {
  assert.deepEqual(cardName('The Outlaw').lines, ['Outlaw']);
  assert.deepEqual(cardName('The Commit Poet').lines, ['Commit', 'Poet']);
  assert.deepEqual(cardName('The Arsonist Firefighter').lines, ['Arsonist', 'Firefighter']);
  assert.deepEqual(cardName('The Middle Manager of Robots').lines, ['Middle Manager', 'of Robots']);
  assert.deepEqual(cardName('Suspiciously Clean'), { lines: ['Suspiciously', 'Clean'], size: cardName('Suspiciously Clean').size });
  assert.deepEqual(cardName('Theodore').lines, ['Theodore'], '"The" only as a word');
  for (const name of Object.values(NAMES)) {
    const { lead, lines, size } = cardName(name);
    assert.equal([lead, ...lines].filter(Boolean).join(' '), name);
    assert.ok(lines.length <= 2, name);
    assert.ok(size >= 7, `${name}: ${size}`);
    for (const l of lines) assert.ok(l.length * size * 0.74 <= 84.5, `${name}: ${l}`);
  }
});

test('--force never breaks after its hyphens, and reads the same', () => {
  assert.equal(unbroken('Go 90 days without --force.').replaceAll('\u2060', ''), 'Go 90 days without --force.');
  assert.ok(unbroken('--force').includes('-\u2060-\u2060f'));
});

test('all card text holds 4.5:1, over the foil too', () => {
  for (const ground of [CARD_PANEL, over(PANEL_FOIL, CARD_PANEL)]) {
    for (const c of [CARD_TEXT, CARD_MUTED, ...Object.values(RARITY_PLATE)]) assert.ok(contrast(c, ground) >= 4.5, `${c} on ${ground}`);
  }
  for (const plate of Object.values(RARITY_PLATE)) assert.ok(contrast(CARD_INK, plate) >= 4.5, plate);
});
