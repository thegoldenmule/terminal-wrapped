/**
 * Map embarrassing blocks to ranked ShameItems + score.
 */
import type { ClaudeEmbarrassing, ClaudeShameId, ClaudeStats, Receipt, ShameItem } from '../analytics/models';
import { computeShameScore, shameLabel, sortShame } from '../analytics/shameScore';
import { MAX_RECEIPTS } from './context';
import { pickRoast } from './roasts';

interface Spec {
  id: ClaudeShameId;
  count: (e: ClaudeEmbarrassing, prompts: number) => number;
  /** [severity-2 threshold, severity-3 threshold] */
  tiers: [number, number];
  receipts: (e: ClaudeEmbarrassing) => Receipt[];
  metric?: (e: ClaudeEmbarrassing, prompts: number) => ShameItem['metric'];
  /** optional override of "count > 0" */
  include?: (e: ClaudeEmbarrassing, prompts: number) => boolean;
  severity?: (e: ClaudeEmbarrassing, prompts: number) => 1 | 2 | 3;
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

const SPECS: Spec[] = [
  {
    id: 'temper',
    count: (e) => e.temper.heatedPrompts,
    tiers: [10, 30],
    receipts: (e) => e.temper.receipts,
    metric: (e, n) => ({ label: 'of prompts were heated', value: pct(e.temper.heatedPrompts, n), unit: '%' }),
  },
  {
    id: 'selfCorrections',
    count: (e) => e.selfCorrections.count + e.selfCorrections.youWereRight,
    tiers: [5, 20],
    receipts: (e) => e.selfCorrections.receipts,
  },
  {
    id: 'groveling',
    count: (e) => e.groveling.absolutelyRight,
    tiers: [10, 50],
    receipts: (e) => e.groveling.receipts,
    metric: (e) => ({ label: 'apologies from Claude', value: e.groveling.apologies }),
  },
  {
    id: 'interruptions',
    count: (e) => e.interruptions.count,
    tiers: [10, 50],
    receipts: (e) => e.interruptions.receipts,
    metric: (e) => ({ label: 'sessions ended on an interrupt', value: e.interruptions.rageQuits }),
  },
  {
    id: 'rejections',
    count: (e) => e.rejections.count,
    tiers: [10, 40],
    receipts: (e) => e.rejections.receipts,
  },
  {
    id: 'typos',
    count: (e) => e.typos.total,
    tiers: [10, 40],
    receipts: (e) => (e.typos.worstPrompt ? [e.typos.worstPrompt] : []),
    metric: (e) => ({ label: 'typos per 1k words', value: e.typos.per1kWords }),
  },
  {
    id: 'abandonedProjects',
    count: (e) => e.abandonedProjects.projects.length,
    tiers: [2, 4],
    receipts: (e) =>
      e.abandonedProjects.projects.map((p) => ({
        source: 'claude' as const,
        label: p.name,
        metric: `last touched ${p.daysSince} days ago · ${p.sessions} sessions`,
        at: new Date(`${p.lastActive}T12:00:00`).toISOString(),
      })),
  },
  {
    id: 'politeness',
    // the shame is the absence of courtesy
    count: (e, n) => n - e.politeness.politePrompts,
    tiers: [50, 200],
    include: (e, n) => e.politeness.rate < 0.02 && n >= 10,
    receipts: () => [],
    metric: (e) => ({ label: 'politeness rate', value: Math.round(e.politeness.rate * 1000) / 10, unit: '%' }),
  },
  {
    id: 'rageRetries',
    count: (e) => e.rageRetries.count,
    tiers: [3, 10],
    receipts: (e) => e.rageRetries.receipts,
    metric: (e) => ({ label: 'longest streak', value: e.rageRetries.longestStreak }),
  },
  {
    id: 'lateNight',
    count: (e) => e.lateNight.prompts,
    tiers: [5, 25],
    receipts: (e) => (e.lateNight.latest ? [e.lateNight.latest] : []),
    metric: (e) => ({ label: 'sessions after 2 AM', value: e.lateNight.sessions }),
  },
  {
    id: 'vague',
    count: (e) => e.vague.count,
    tiers: [10, 40],
    receipts: (e) => (e.vague.laziest ? [e.vague.laziest] : []),
  },
  {
    id: 'yesMan',
    count: (e) => e.yesMan.count,
    tiers: [20, 100],
    receipts: () => [],
  },
  {
    id: 'contextBankruptcy',
    count: (e) => e.contextBankruptcy.compactions + e.contextBankruptcy.clears,
    tiers: [5, 20],
    receipts: () => [],
  },
];

export function buildShame(e: ClaudeEmbarrassing, prompts: number): ClaudeStats['shame'] {
  const items: ShameItem[] = [];
  for (const s of SPECS) {
    const count = s.count(e, prompts);
    const include = s.include ? s.include(e, prompts) : count > 0;
    if (!include || count <= 0) continue;
    const severity: 1 | 2 | 3 = s.severity
      ? s.severity(e, prompts)
      : count >= s.tiers[1] ? 3 : count >= s.tiers[0] ? 2 : 1;
    const { title, stat, summary } = pickRoast(s.id, e, count);
    const item: ShameItem = {
      id: s.id,
      source: 'claude',
      title,
      stat,
      summary,
      count,
      severity,
      receipts: s.receipts(e).slice(0, MAX_RECEIPTS),
    };
    const metric = s.metric?.(e, prompts);
    if (metric) item.metric = metric;
    items.push(item);
  }
  const sorted = sortShame(items);
  const score = computeShameScore(sorted);
  return { items: sorted, score, scoreLabel: shameLabel(score) };
}
