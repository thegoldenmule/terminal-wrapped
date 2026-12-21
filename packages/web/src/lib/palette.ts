/**
 * The deck's vivid palette. Each theme is applied as CSS custom properties on a slide (or the
 * "See everything" page) and every component reads `var(--bg)`, `var(--fg)` … so one component
 * works on any colour. Pure; no imports (runs under node --test, which checks every contrast).
 *
 *   --bg      slide background
 *   --fg      main text, ≥ 4.5:1 on --bg and on --bg under the decorative shape
 *   --muted   secondary text, same rule
 *   --shape   decorative colour block (translucent), always pushes away from --fg
 *   --accent  large decorative marks only (progress fill, calendar heat), never body text
 *   --panel   inset surface for code and quotes, with --fg text still ≥ 4.5:1
 *   --line    hairlines and outlines: --fg at low alpha
 */

export type ThemeName = 'ink' | 'violet' | 'lime' | 'orange' | 'cyan' | 'pink' | 'red' | 'cobalt' | 'night' | 'arena' | 'paper';

export interface Theme {
  bg: string;
  fg: string;
  muted: string;
  /** rgba() */
  shape: string;
  accent: string;
  /** rgba() */
  panel: string;
  /** calendar: empty-day cell and the colour busy days mix towards */
  cell: string;
  heat: string;
}

const INK = '#0c0c10';
const WHITE = '#ffffff';

export const THEMES: Record<ThemeName, Theme> = {
  ink: {
    bg: INK,
    fg: '#f6f6f1',
    muted: '#b4b4bf',
    shape: 'rgba(198, 244, 50, 0.13)',
    accent: '#c6f432',
    panel: 'rgba(255, 255, 255, 0.07)',
    cell: '#25252e',
    heat: '#c6f432',
  },
  violet: {
    bg: '#5420d4',
    fg: WHITE,
    muted: '#e4dbff',
    shape: 'rgba(12, 12, 16, 0.22)',
    accent: '#c6f432',
    panel: 'rgba(12, 12, 16, 0.28)',
    cell: '#3f17a3',
    heat: '#c6f432',
  },
  lime: {
    bg: '#c6f432',
    fg: INK,
    muted: '#2f3d0b',
    shape: 'rgba(255, 255, 255, 0.4)',
    accent: '#5420d4',
    panel: 'rgba(255, 255, 255, 0.45)',
    cell: '#a9d322',
    heat: '#5420d4',
  },
  orange: {
    bg: '#ff6a1f',
    fg: INK,
    muted: '#3a1300',
    shape: 'rgba(255, 255, 255, 0.28)',
    accent: INK,
    panel: 'rgba(255, 255, 255, 0.3)',
    cell: '#e65a12',
    heat: INK,
  },
  cyan: {
    bg: '#2ee0ef',
    fg: INK,
    muted: '#073a3f',
    shape: 'rgba(255, 255, 255, 0.4)',
    accent: '#ff4fa3',
    panel: 'rgba(255, 255, 255, 0.42)',
    cell: '#1fc3d1',
    heat: INK,
  },
  pink: {
    bg: '#ff4fa3',
    fg: INK,
    muted: '#43061f',
    shape: 'rgba(255, 255, 255, 0.3)',
    accent: INK,
    panel: 'rgba(255, 255, 255, 0.32)',
    cell: '#e83a8c',
    heat: INK,
  },
  red: {
    bg: '#c8102f',
    fg: WHITE,
    muted: '#ffeef1',
    shape: 'rgba(12, 12, 16, 0.24)',
    accent: '#ffd23f',
    panel: 'rgba(12, 12, 16, 0.3)',
    cell: '#9c0c25',
    heat: '#ffd23f',
  },
  cobalt: {
    bg: '#1f3bff',
    fg: WHITE,
    muted: '#e0e5ff',
    shape: 'rgba(12, 12, 16, 0.24)',
    accent: '#2ee0ef',
    panel: 'rgba(12, 12, 16, 0.3)',
    cell: '#172cc4',
    heat: '#2ee0ef',
  },
  /** The Graveyard's sky, never in the cycle; its accent is the moon */
  night: {
    bg: '#33178a',
    fg: WHITE,
    muted: '#d9cffa',
    shape: 'rgba(12, 12, 16, 0.24)',
    accent: '#ffd23f',
    panel: 'rgba(12, 12, 16, 0.3)',
    cell: '#1b0b4a',
    heat: '#ffd23f',
  },
  /** never a slide: the Vibe Coding Best Practices sheet; its accent is the stamp red, ≥ 4.5:1 */
  paper: {
    bg: '#fbf6ea',
    fg: INK,
    muted: '#4a4550',
    shape: 'rgba(12, 12, 16, 0.06)',
    accent: '#c8102f',
    panel: 'rgba(12, 12, 16, 0.06)',
    cell: '#ebe3d0',
    heat: '#c8102f',
  },
  /** never in the cycle: The Reveal's dark stage. No colour block; the slide brings its own rays */
  arena: {
    bg: '#0b0616',
    fg: '#f8f4ff',
    muted: '#c0b4d8',
    shape: 'rgba(11, 6, 22, 0)',
    accent: '#ffd23f',
    panel: 'rgba(255, 255, 255, 0.08)',
    cell: '#241838',
    heat: '#ffd23f',
  },
};

/** The ticks on the paper sheet: compliance is green. ≥ 4.5:1 on paper. */
export const TICK_GREEN = '#0b7a3b';

/** The word cloud's colours, for the ink slide it is always on. Each ≥ 4.5:1 there. */
export const CLOUD_COLOURS: readonly string[] = [
  THEMES.ink.fg, THEMES.lime.bg, THEMES.cyan.bg, THEMES.pink.bg, THEMES.orange.bg, THEMES.red.accent,
];

/** The achievement on the misspellings slide: solid gold, its text and trophy disc in ink (≥ 4.5:1). */
export const REWARD_GOLD = THEMES.red.accent;

/** The order chapters take colours in. ink is reserved for the intro, misspellings and share, night for The Graveyard, arena for The Reveal; paper is never a slide. */
export const CYCLE: ThemeName[] = ['violet', 'orange', 'cyan', 'pink', 'lime', 'red', 'cobalt'];

/** The n-th chapter's colour (0-based), cycling. */
export function cycleTheme(n: number): ThemeName {
  return CYCLE[((n % CYCLE.length) + CYCLE.length) % CYCLE.length];
}

/** CSS custom properties for a theme, for a `style` prop. */
export function themeVars(name: ThemeName): Record<string, string> {
  const t = THEMES[name];
  return {
    '--bg': t.bg,
    '--fg': t.fg,
    '--muted': t.muted,
    '--shape': t.shape,
    '--accent': t.accent,
    '--panel': t.panel,
    '--cell': t.cell,
    '--heat': t.heat,
    '--line': lineColor(t.fg),
  };
}

/** --fg at 25% alpha. */
export function lineColor(fg: string): string {
  const [r, g, b] = parseColor(fg);
  return `rgba(${r}, ${g}, ${b}, 0.25)`;
}

// ------------------------------------------------------------ contrast

type RGBA = [number, number, number, number];

export function parseColor(c: string): RGBA {
  const hex = /^#([0-9a-f]{6})$/i.exec(c);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] === undefined ? 1 : Number(rgba[4])];
  throw new Error(`unparsed colour ${c}`);
}

/** `top` (possibly translucent) composited over opaque `under`. */
export function over(top: string, under: string): string {
  const [r, g, b, a] = parseColor(top);
  const [R, G, B] = parseColor(under);
  const mix = (x: number, y: number) => Math.round(x * a + y * (1 - a));
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(mix(r, R))}${h(mix(g, G))}${h(mix(b, B))}`;
}

function luminance(c: string): number {
  const [r, g, b] = parseColor(c).map((v, i) => (i < 3 ? v / 255 : v));
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio of two opaque colours. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
