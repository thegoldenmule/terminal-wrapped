/**
 * Dev-only query overrides for exercising degraded states (§7.2). Only called when import.meta.env.DEV.
 *   ?drop=shell,claude,github,shame  ?quotes=0  ?gh=partial  ?score=N  ?claude=empty
 */

import type { ShameItem, SourceId, Stats } from '../api/types';
import { scoreLabelFor } from './styles';

function deleteQuotes(value: unknown): void {
  if (Array.isArray(value)) {
    for (const v of value) deleteQuotes(v);
  } else if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('quote' in obj) delete obj.quote;
    for (const v of Object.values(obj)) deleteQuotes(v);
  }
}

function dropSourceItems(stats: Stats, source: SourceId): void {
  if (stats.shame) {
    stats.shame.items = stats.shame.items.filter((i) => i.source !== source);
  }
}

export function applyDevOverrides(input: Stats, search: string): Stats {
  const params = new URLSearchParams(search);
  if ([...params.keys()].length === 0) return input;
  const stats: Stats = structuredClone(input);
  const sources = (stats.meta.sources ??= { shell: true, claude: stats.claude != null, github: stats.github != null });

  const drops = new Set(
    (params.get('drop') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  if (drops.has('shell')) {
    stats.meta.totalCommands = 0;
    stats.meta.distinctCommands = 0;
    stats.topCommands = [];
    stats.activityByDay = [];
    sources.shell = false;
    dropSourceItems(stats, 'shell');
  }
  if (drops.has('claude')) {
    delete stats.claude;
    sources.claude = false;
    dropSourceItems(stats, 'claude');
  }
  if (drops.has('github')) {
    delete stats.github;
    sources.github = false;
    dropSourceItems(stats, 'github');
  }
  if ((drops.has('claude') || drops.has('github')) && stats.shame) {
    // Like the CLI's merge with a single source: let getCombinedShame wrap the remaining block.
    delete stats.shame;
  }
  if (drops.has('shame')) {
    delete stats.shame;
    if (stats.claude) delete (stats.claude as Partial<typeof stats.claude>).shame;
    if (stats.github) delete (stats.github as Partial<typeof stats.github>).shame;
  }

  if (params.get('quotes') === '0') {
    deleteQuotes(stats);
    stats.meta.quotesIncluded = false;
    if (stats.claude) stats.claude.meta.quotesIncluded = false;
  }

  if (params.get('gh') === 'partial' && stats.github) {
    const gh = stats.github;
    const skipped = ['commit-crimes', 'fix-spiral'];
    gh.meta.partial = true;
    gh.meta.skipped = skipped;
    gh.meta.warnings = ['Search API rate limit hit; commits were sampled.'];
    gh.prs.fastestMerge = null;
    gh.prs.medianHoursToMerge = null;
    const keep = (i: ShameItem) => !(i.source === 'github' && skipped.includes(i.id));
    if (gh.shame) gh.shame.items = gh.shame.items.filter(keep);
    if (stats.shame) stats.shame.items = stats.shame.items.filter(keep);
  }

  if (params.get('claude') === 'empty' && stats.claude) {
    const c = stats.claude;
    c.totals.prompts = 0;
    c.totals.words = 0;
    // Keep the token block self-consistent (warAndPeace = total / 780k).
    c.tokens.warAndPeace = Math.round((c.tokens.total / 780_000) * 10) / 10;
    c.activityByDay = [];
    c.activityByHour = c.activityByHour.map((h) => ({ ...h, count: 0 }));
    c.busiestDay = null;
    c.peakHour = null;
    c.prompts = {
      ...c.prompts,
      avgChars: 0,
      medianChars: 0,
      avgWords: 0,
      longestChars: 0,
      shortest: [],
      mostRepeated: null,
      slashCommands: [],
      imagesPasted: 0,
      bashModeCommands: 0,
      wallsOfText: 0,
    };
    const e = c.embarrassing;
    e.temper = { heatedPrompts: 0, profanity: 0, capsLockPrompts: 0, topSwears: [], worstDay: null, angriest: null, receipts: [] };
    e.selfCorrections = { count: 0, youWereRight: 0, receipts: [] };
    e.groveling = { absolutelyRight: 0, apologies: 0, goodCatch: 0, receipts: [] };
    e.interruptions = { count: 0, sessionsAffected: 0, maxInSession: null, rageQuits: 0, receipts: [] };
    e.rejections = { count: 0, byTool: [], topRejectedCommands: [], receipts: [] };
    e.typos = { total: 0, unique: 0, per1kWords: 0, top: [], doubledWords: 0, worstPrompt: null };
    e.abandonedProjects = { ...e.abandonedProjects, projects: [], oneNightStands: 0 };
    e.politeness = { please: 0, thanks: 0, sorryToClaude: 0, politePrompts: 0, rate: 0, verdict: e.politeness.verdict };
    e.rageRetries = { count: 0, longestStreak: 0, stillBroken: 0, receipts: [] };
    e.lateNight = { prompts: 0, sessions: 0, latest: null };
    e.vague = { count: 0, top: [], laziest: null };
    e.yesMan = { count: 0, top: [] };
    e.contextBankruptcy = { compactions: 0, clears: 0 };
    if (c.shame) c.shame.items = [];
    dropSourceItems(stats, 'claude');
    if (stats.shame) {
      const t = stats.shame.wrongTally;
      const claudeLabels = ['Admitted to Claude', 'Told Claude "you\'re right"'];
      stats.shame.wrongTally = {
        total: t.total - t.claude,
        github: t.github,
        claude: 0,
        breakdown: t.breakdown.filter((b) => !claudeLabels.includes(b.label)),
      };
    }
  }

  const score = params.get('score');
  if (score !== null && score !== '') {
    const value = Math.max(0, Math.min(100, Number(score)));
    if (Number.isFinite(value)) {
      const label = scoreLabelFor(value);
      if (stats.shame) {
        stats.shame.score = value;
        stats.shame.scoreLabel = label;
      } else {
        // single-source runs: the combined view wraps the per-source block
        for (const block of [stats.claude?.shame, stats.github?.shame]) {
          if (block) {
            block.score = value;
            block.scoreLabel = label;
          }
        }
      }
    }
  }

  return stats;
}
