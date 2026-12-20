/**
 * Single merge point for all data sources (shared-contract §2, §4).
 */
import type {
  Stats, ClaudeStats, GitHubStats, ShameItem, WrongTally, CombinedShame, Highlight, SourceId,
} from './models';
import { computeShameScore, shameLabel, sortShame } from './shameScore';

export interface SourceStats {
  claude?: ClaudeStats;
  github?: GitHubStats;
}

/** Readable labels for GitHub wrongTally fields. */
const GITHUB_WRONG_LABELS: [keyof Omit<GitHubStats['shame']['wrongTally'], 'total'>, string][] = [
  ['reverted', 'PRs reverted'],
  ['selfReverts', 'Commits you reverted yourself'],
  ['concessions', 'Admitted you were wrong on GitHub'],
  ['notPlanned', 'Issues closed as not planned'],
  ['changesRequested', 'Rounds of changes requested'],
];

function num(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

export function buildWrongTally(src: SourceStats): WrongTally {
  const breakdown: { label: string; count: number }[] = [];
  let github = 0;
  let claude = 0;

  const gt = src.github?.shame?.wrongTally;
  if (gt) {
    let sum = 0;
    for (const [key, label] of GITHUB_WRONG_LABELS) {
      const count = num(gt[key]);
      sum += count;
      if (count > 0) breakdown.push({ label, count });
    }
    github = num(gt.total) || sum;
  }

  const sc = src.claude?.embarrassing?.selfCorrections;
  if (sc) {
    const admitted = num(sc.count);
    const right = num(sc.youWereRight);
    if (admitted > 0) breakdown.push({ label: 'Admitted to Claude you were wrong', count: admitted });
    if (right > 0) breakdown.push({ label: 'Told Claude it was right', count: right });
    claude = admitted + right;
  }

  breakdown.sort((a, b) => b.count - a.count);
  return { total: github + claude, github, claude, breakdown };
}

/**
 * Attach source stats to the shell stats: sets stats.claude/github, meta.sources,
 * the combined hall of shame (omitted when empty), and appends source highlights
 * (each highlight gets `source` if it doesn't have one). Shame items are the same
 * objects as in the per-source `shame.items` (not copied).
 * Mutates and returns `stats`.
 */
export function mergeSourceStats(stats: Stats, src: SourceStats): Stats {
  const { claude, github } = src;

  if (claude) stats.claude = claude;
  else delete stats.claude;
  if (github) stats.github = github;
  else delete stats.github;

  stats.meta.sources = {
    shell: stats.meta.totalCommands > 0,
    claude: !!claude,
    github: !!github,
  };

  const allItems: ShameItem[] = [
    ...(claude?.shame?.items ?? []),
    ...(github?.shame?.items ?? []),
  ];
  const wrongTally = buildWrongTally(src);

  if (allItems.length > 0 || wrongTally.total > 0) {
    // dampen the combined score by sqrt(#sources with >= 1 item) so more sources != more shame
    const sourceCount = [claude, github].filter((x) => (x?.shame?.items?.length ?? 0) > 0).length;
    const score = computeShameScore(allItems, {}, { sourceCount });
    const shame: CombinedShame = {
      score,
      scoreLabel: shameLabel(score),
      items: sortShame(allItems),
      wrongTally,
    };
    stats.shame = shame;
  } else {
    delete stats.shame;
  }

  const tag = (hs: Highlight[] | undefined, source: SourceId): Highlight[] =>
    (hs ?? []).map((h) => (h.source ? h : { ...h, source }));
  stats.highlights = [
    ...tag(stats.highlights, 'shell'),
    ...tag(claude?.highlights, 'claude'),
    ...tag(github?.highlights, 'github'),
  ];

  return stats;
}
