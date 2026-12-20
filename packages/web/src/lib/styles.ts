/**
 * Every per-source / per-severity Tailwind class lives here as a complete literal string
 * (Tailwind JIT only sees literals). Never build class names with template strings.
 */

import type { SourceId } from '../api/types';

export interface SourceStyle {
  /** 'Shell' | 'Claude Code' | 'GitHub' */
  label: string;
  /** 'Shell' | 'Claude' | 'GitHub' */
  navLabel: string;
  text: string;
  /** big numbers */
  accentText: string;
  badge: string;
  border: string;
  ring: string;
  glow: string;
  gradientText: string;
  barGradient: string;
  heat: [string, string, string, string, string, string];
  navActive: string;
  rail: string;
}

export const SOURCE_STYLES: Record<SourceId, SourceStyle> = {
  shell: {
    label: 'Shell',
    navLabel: 'Shell',
    text: 'text-shell-300',
    accentText: 'text-primary drop-shadow-[0_0_10px_rgba(168,85,247,0.5)]',
    badge: 'bg-shell/15 text-shell-300 border border-shell/40',
    border: 'border-shell/40',
    ring: 'focus-visible:ring-shell',
    glow: 'shadow-glow-shell',
    gradientText: 'bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent',
    barGradient: 'from-primary/80 to-secondary/60',
    heat: ['bg-slate-800/30', 'bg-primary/20', 'bg-primary/40', 'bg-primary/60', 'bg-primary/80', 'bg-primary'],
    navActive: 'text-primary bg-primary/10',
    rail: 'from-shell/60',
  },
  claude: {
    label: 'Claude Code',
    navLabel: 'Claude',
    text: 'text-claude-300',
    accentText: 'text-claude drop-shadow-[0_0_10px_rgba(223,122,82,0.5)]',
    badge: 'bg-claude/15 text-claude-300 border border-claude/40',
    border: 'border-claude/40',
    ring: 'focus-visible:ring-claude',
    glow: 'shadow-glow-claude',
    gradientText: 'bg-gradient-to-r from-claude-300 via-claude to-claude-600 bg-clip-text text-transparent',
    barGradient: 'from-claude/80 to-claude-300/50',
    heat: ['bg-slate-800/30', 'bg-claude/20', 'bg-claude/40', 'bg-claude/60', 'bg-claude/80', 'bg-claude'],
    navActive: 'text-claude-300 bg-claude/10',
    rail: 'from-claude/60',
  },
  github: {
    label: 'GitHub',
    navLabel: 'GitHub',
    text: 'text-github-300',
    accentText: 'text-github drop-shadow-[0_0_10px_rgba(56,163,245,0.5)]',
    badge: 'bg-github/15 text-github-300 border border-github/40',
    border: 'border-github/40',
    ring: 'focus-visible:ring-github',
    glow: 'shadow-glow-github',
    gradientText: 'bg-gradient-to-r from-github-300 via-github to-github-600 bg-clip-text text-transparent',
    barGradient: 'from-github/80 to-github-300/50',
    heat: ['bg-slate-800/30', 'bg-github/20', 'bg-github/40', 'bg-github/60', 'bg-github/80', 'bg-github'],
    navActive: 'text-github-300 bg-github/10',
    rail: 'from-github/60',
  },
};

export interface SeverityStyle {
  label: 'Mild' | 'Spicy' | 'Nuclear';
  chilis: 1 | 2 | 3;
  text: string;
  border: string;
  pill: string;
  extra: string;
}

export const SEVERITY_STYLES: Record<1 | 2 | 3, SeverityStyle> = {
  1: {
    label: 'Mild',
    chilis: 1,
    text: 'text-shame-1',
    border: 'border-l-shame-1',
    pill: 'bg-shame-1/15 text-shame-1 border border-shame-1/40',
    extra: '',
  },
  2: {
    label: 'Spicy',
    chilis: 2,
    text: 'text-shame-2',
    border: 'border-l-shame-2',
    pill: 'bg-shame-2/15 text-shame-2 border border-shame-2/40',
    extra: '',
  },
  3: {
    label: 'Nuclear',
    chilis: 3,
    text: 'text-shame-3',
    border: 'border-l-shame-3',
    pill: 'bg-shame-3/15 text-shame-3 border border-shame-3/40',
    extra: 'shadow-glow-shame',
  },
};

export type MeterZoneKey = 'clean' | 'chaotic' | 'menace' | 'disaster';

const METER_ZONES: Record<MeterZoneKey, { key: MeterZoneKey; text: string; stroke: string }> = {
  clean: { key: 'clean', text: 'text-meter-clean', stroke: 'stroke-meter-clean' },
  chaotic: { key: 'chaotic', text: 'text-meter-chaotic', stroke: 'stroke-meter-chaotic' },
  menace: { key: 'menace', text: 'text-meter-menace', stroke: 'stroke-meter-menace' },
  disaster: { key: 'disaster', text: 'text-meter-disaster', stroke: 'stroke-meter-disaster' },
};

/** Zones keyed by score thresholds: <15 clean, <40 chaotic, <70 menace, ≥70 disaster. */
export function meterZone(score: number): { key: MeterZoneKey; text: string; stroke: string } {
  if (score < 15) return METER_ZONES.clean;
  if (score < 40) return METER_ZONES.chaotic;
  if (score < 70) return METER_ZONES.menace;
  return METER_ZONES.disaster;
}

/** Label for a score using the same thresholds as the CLI. */
export function scoreLabelFor(score: number): string {
  if (score < 15) return 'Squeaky Clean';
  if (score < 40) return 'Mildly Chaotic';
  if (score < 70) return 'Menace';
  return 'Legendary Disaster';
}

export const CHART_SLOTS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4'] as const;
export const CHART_OTHER = 'bg-chart-other';
