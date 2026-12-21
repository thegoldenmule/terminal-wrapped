import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOUD_COLOURS, contrast, cycleTheme, CYCLE, over, REWARD_GOLD, THEMES, TICK_GREEN, type ThemeName } from './palette.ts';

const names = Object.keys(THEMES) as ThemeName[];

test('text is at least 4.5:1 on every background, with and without the shape and the panel', () => {
  for (const name of names) {
    const t = THEMES[name];
    const grounds = { bg: t.bg, shape: over(t.shape, t.bg), panel: over(t.panel, t.bg), cell: t.cell };
    for (const [ground, colour] of Object.entries(grounds)) {
      const fg = contrast(t.fg, colour);
      assert.ok(fg >= 4.5, `${name} fg on ${ground}: ${fg.toFixed(2)}`);
      if (ground === 'cell') continue;
      const muted = contrast(t.muted, colour);
      assert.ok(muted >= 4.5, `${name} muted on ${ground}: ${muted.toFixed(2)}`);
    }
  }
});

test('calendar heat is visible against empty days', () => {
  for (const name of names) {
    const t = THEMES[name];
    assert.ok(contrast(t.heat, t.cell) >= 3, `${name} heat on cell: ${contrast(t.heat, t.cell).toFixed(2)}`);
  }
});

test('the cycle is deterministic and never repeats a neighbour', () => {
  assert.equal(cycleTheme(0), CYCLE[0]);
  assert.equal(cycleTheme(CYCLE.length), CYCLE[0]);
  assert.equal(cycleTheme(-1), CYCLE[CYCLE.length - 1]);
  for (let i = 0; i < 20; i++) assert.notEqual(cycleTheme(i), cycleTheme(i + 1));
  assert.ok(!CYCLE.includes('ink'));
  assert.ok(!CYCLE.includes('paper'));
  assert.ok(!CYCLE.includes('arena'));
});

test('the best practices sheet: its stamp red and tick green hold 4.5:1 on the paper', () => {
  const t = THEMES.paper;
  assert.ok(contrast(t.accent, t.bg) >= 4.5, contrast(t.accent, t.bg).toFixed(2));
  assert.ok(contrast(t.accent, over(t.panel, t.bg)) >= 4.5);
  assert.ok(contrast(TICK_GREEN, t.bg) >= 4.5, contrast(TICK_GREEN, t.bg).toFixed(2));
});

test('the word cloud: every colour holds 4.5:1 on ink, with and without the shape', () => {
  const { bg, shape } = THEMES.ink;
  assert.ok(new Set(CLOUD_COLOURS).size >= 5);
  for (const c of CLOUD_COLOURS) for (const ground of [bg, over(shape, bg)]) assert.ok(contrast(c, ground) >= 4.5, `${c} on ${ground}`);
});

test('the achievement: ink text on its gold holds 4.5:1', () => {
  assert.ok(contrast(THEMES.ink.bg, REWARD_GOLD) >= 4.5);
});

test('contrast sanity', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  assert.equal(over('rgba(0, 0, 0, 0.5)', '#ffffff'), '#808080');
});
