/**
 * Stats types for Terminal Wrapped web app
 * These must match the CLI output format.
 * MIRROR of packages/cli/src/analytics/models.ts — keep in sync.
 */
export interface StatsMeta {
  /** ISO timestamp when stats were generated */
  generatedAt: string;
  /** CLI version */
  version: string;
  /** Total number of commands processed */
  totalCommands: number;
  /** Number of distinct base commands */
  distinctCommands: number;
  /** Date range of the analyzed commands */
  dateRange: {
    start?: string;
    end?: string;
  };
  /** Filters that were applied */
  filters: {
    year?: number;
    since?: string;
    until?: string;
  };
  /** Which data sources produced data in this run */
  sources: StatsSources;
  /** false under --no-quotes (Receipt.quote omitted everywhere). Undefined = true. */
  quotesIncluded?: boolean;
}

export interface TopCommand {
  /** Base command name, e.g. "git" */
  name: string;
  /** Number of times this command was used */
  count: number;
  /** Sample full commands for display */
  fullExamples: string[];
  /** Percentile rank (0-1) relative to top command */
  percentile: number;
}

export interface TopFullCommand {
  /** Full command string, e.g. "git status" */
  command: string;
  /** Number of times this exact command was used */
  count: number;
}

export interface Category {
  /** Display name, e.g. "Version Control" */
  name: string;
  /** Slug for styling/icons, e.g. "git" */
  slug: string;
  /** Total commands in this category */
  count: number;
  /** Example commands from this category */
  exampleCommands: string[];
}

export interface DayActivity {
  /** Date in YYYY-MM-DD format */
  date: string;
  /** Number of commands on this day */
  count: number;
}

export interface HourActivity {
  /** Hour of day (0-23) */
  hour: number;
  /** Number of commands during this hour */
  count: number;
}

export interface TopDirectory {
  /** Directory path */
  path: string;
  /** Number of commands run in this directory */
  count: number;
}

export interface ParameterStats {
  /** Most used flags across all commands */
  topFlags: {
    flag: string;
    count: number;
    commands: string[];
  }[];
  /** Popular flag combinations per command */
  commandFlagCombos: {
    command: string;
    flags: string[];
    count: number;
  }[];
}

export interface SecretMatch {
  /** Type of secret detected */
  type: string;
  /** Redacted version of the command */
  redactedCommand: string;
  /** Original command (for reference, be careful with display) */
  originalCommand: string;
}

export interface SecretsStats {
  /** Individual secret matches found */
  potentialSecrets: SecretMatch[];
  /** Total secrets found */
  totalSecretsFound: number;
  /** Count by secret type */
  secretTypes: { type: string; count: number }[];
}

export interface QuirkyStats {
  /** Number of commands starting with sudo */
  sudoCount: number;
  /** Very short commands that might be aliases */
  aliasLikeCount: number;
  /** Dangerous commands (rm -rf, etc.) */
  destructiveCount: number;
}

export interface Highlight {
  /** Unique identifier for this highlight */
  id: string;
  /** Display title */
  title: string;
  /** Descriptive text */
  description: string;
  /** Optional icon key for the UI */
  iconKey?: string;
  /** Source that produced this highlight (set in mergeSourceStats) */
  source?: SourceId;
}

export interface Stats {
  meta: StatsMeta;
  topCommands: TopCommand[];
  topFullCommands: TopFullCommand[];
  categories: Category[];
  activityByDay: DayActivity[];
  activityByHour: HourActivity[];
  topDirectories: TopDirectory[];
  parameters: ParameterStats;
  secrets: SecretsStats;
  quirky: QuirkyStats;
  highlights: Highlight[];
  /** Claude Code transcript stats (absent when the source is disabled/unavailable) */
  claude?: ClaudeStats;
  /** GitHub stats via gh (absent when the source is disabled/unavailable) */
  github?: GitHubStats;
  /** Cross-source hall of shame (absent when no source produced shame items) */
  shame?: CombinedShame;
}

// ---------------------------------------------------------------------------
// Multi-source (shell / Claude Code / GitHub) shared types
// See docs/plans/shared-contract.md
// ---------------------------------------------------------------------------

export type SourceId = 'shell' | 'claude' | 'github';

export interface StatsSources {
  shell: boolean;
  claude: boolean;
  github: boolean;
}

/** A piece of evidence backing an embarrassing stat. Rendered as text only. */
export interface Receipt {
  source: SourceId;
  /** gh: "octo/api#412" | "octo/api@a1b2c3d"; claude: project basename; shell: "shell history" */
  label: string;
  /** PR/issue title or commit subject (sanitized) */
  title?: string;
  /** Sanitized quote, <=140 chars, profanity-masked. Absent when --no-quotes. */
  quote?: string;
  /** e.g. "1,240 lines in 47s", "x4 in 6 min", "2 words -> 48,210 tokens" */
  metric?: string;
  /** ISO timestamp */
  at?: string;
  /** gh only; dropped for private repos under --gh-redact-private */
  url?: string;
}

/** One embarrassing finding, UI-ready. */
export interface ShameItem {
  /** GitHubShameId | ClaudeShameId */
  id: string;
  source: SourceId;
  /** "Rubber Stamp Award" */
  title: string;
  /** Headline, e.g. "37 meltdowns" */
  stat: string;
  /** Roast copy. Plain text; may contain **bold** markers only. */
  summary: string;
  count: number;
  severity: 1 | 2 | 3;
  metric?: { label: string; value: number; unit?: string };
  /** <= 5, worst first */
  receipts: Receipt[];
}

export interface WrongTally {
  total: number;
  github: number;
  claude: number;
  breakdown: { label: string; count: number }[];
}

export interface CombinedShame {
  /** 0..100 over all items from all sources */
  score: number;
  /** "Squeaky Clean" | "Mildly Chaotic" | "Menace" | "Legendary Disaster" */
  scoreLabel: string;
  /** All sources, sorted severity desc, then count desc */
  items: ShameItem[];
  wrongTally: WrongTally;
}

// ----------------------------- Claude Code ---------------------------------

export type ClaudeShameId =
  | 'temper' | 'selfCorrections' | 'groveling' | 'interruptions' | 'rejections'
  | 'typos' | 'abandonedProjects' | 'politeness' | 'rageRetries' | 'lateNight'
  | 'vague' | 'yesMan' | 'contextBankruptcy';

export interface ClaudeProject {
  name: string;
  sessions: number;
  prompts: number;
  tokens: number;
  /** YYYY-MM-DD */
  firstActive: string;
  /** YYYY-MM-DD */
  lastActive: string;
}

export interface ClaudeEmbarrassing {
  temper: {
    heatedPrompts: number;
    profanity: number;
    capsLockPrompts: number;
    /** censored, e.g. "f**k" */
    topSwears: { word: string; count: number }[];
    worstDay: { date: string; count: number } | null;
    angriest: Receipt | null;
    receipts: Receipt[];
  };
  selfCorrections: { count: number; youWereRight: number; receipts: Receipt[] };
  groveling: { absolutelyRight: number; apologies: number; goodCatch: number; receipts: Receipt[] };
  interruptions: {
    count: number;
    sessionsAffected: number;
    maxInSession: { count: number; where: string; at: string } | null;
    rageQuits: number;
    receipts: Receipt[];
  };
  rejections: {
    count: number;
    byTool: { name: string; count: number }[];
    topRejectedCommands: { name: string; count: number }[];
    receipts: Receipt[];
  };
  typos: {
    total: number;
    unique: number;
    per1kWords: number;
    top: { typo: string; correction: string; count: number }[];
    doubledWords: number;
    worstPrompt: Receipt | null;
  };
  abandonedProjects: {
    thresholdDays: number;
    referenceDate: string;
    projects: { name: string; lastActive: string; daysSince: number; sessions: number; prompts: number }[];
    oneNightStands: number;
  };
  politeness: {
    please: number;
    thanks: number;
    sorryToClaude: number;
    politePrompts: number;
    rate: number;
    verdict: string;
  };
  rageRetries: { count: number; longestStreak: number; stillBroken: number; receipts: Receipt[] };
  lateNight: { prompts: number; sessions: number; latest: Receipt | null };
  vague: { count: number; top: { text: string; count: number }[]; laziest: Receipt | null };
  yesMan: { count: number; top: { text: string; count: number }[] };
  contextBankruptcy: { compactions: number; clears: number };
}

export interface ClaudeStats {
  meta: {
    filesScanned: number;
    sessions: number;
    malformedLines: number;
    dateRange: { start?: string; end?: string };
    quotesIncluded: boolean;
    /** top 3 Claude Code versions seen */
    versions: string[];
  };
  totals: {
    sessions: number;
    prompts: number;
    words: number;
    projects: number;
    activeDays: number;
    /** sum of session activeMinutes / 60, 1 dp */
    activeHours: number;
    toolCalls: number;
    subagentRuns: number;
    assistantMessages: number;
  };
  tokens: {
    input: number;
    output: number;
    cacheCreation: number;
    cacheRead: number;
    total: number;
    /** total / 780_000, 1 dp */
    warAndPeace: number;
    reportedCostUsd?: number;
  };
  models: { id: string; name: string; messages: number; outputTokens: number; share: number }[];
  /** top 10; mcp__srv__tool -> "srv:tool" */
  topTools: { name: string; count: number }[];
  /** Bash tool base commands, top 10 */
  claudeTopShellCommands: { name: string; count: number }[];
  /** top 8 by prompts */
  topProjects: ClaudeProject[];
  /** prompts per local day */
  activityByDay: DayActivity[];
  /** 24 entries, local hour */
  activityByHour: HourActivity[];
  busiestDay: { date: string; prompts: number } | null;
  peakHour: number | null;
  longestSession: {
    project: string;
    start: string;
    activeMinutes: number;
    wallMinutes: number;
    prompts: number;
    toolCalls: number;
  } | null;
  /** sessions with a prompt 00:00-04:59 */
  lateNightSessions: number;
  prompts: {
    avgChars: number;
    medianChars: number;
    avgWords: number;
    longestChars: number;
    shortest: { text: string; count: number }[];
    mostRepeated: { text: string; count: number } | null;
    slashCommands: { name: string; count: number }[];
    imagesPasted: number;
    bashModeCommands: number;
    wallsOfText: number;
  };
  embarrassing: ClaudeEmbarrassing;
  shame: { items: ShameItem[]; score: number; scoreLabel: string };
  highlights: Highlight[];
}

// ------------------------------- GitHub ------------------------------------

export type GitHubShameId =
  | 'rubber-stamp' | 'lgtm-huge' | 'approved-then-reverted' | 'bot-babysitter' | 'ignored-reviews'
  | 'cowboy-merge' | 'merged-red' | 'red-pr-rate' | 'changes-requested' | 'reverted' | 'self-revert'
  | 'stale-prs' | 'draft-forever' | 'left-to-die' | 'force-pushes' | 'friday-merges'
  | 'ghost-towns' | 'abandoned-new-repos'
  | 'commit-crimes' | 'fix-spiral' | 'typos' | 'temper' | 'concessions' | 'ai-coauthor' | 'late-night'
  | 'rejected-issues' | 'ghosted-issues'
  | 'admin-merges' | 'terminal-approvals' | 'ci-babysitter';

export interface GhShellSignals {
  ghCommands: number;
  /** "gh pr create", "gh pr checkout" ... top 8 */
  topSubcommands: { cmd: string; count: number }[];
  terminalApprovals: number;
  terminalLgtmApprovals: number;
  adminMerges: number;
  ciWatching: number;
  authLogins: number;
  reposCreated: number;
  forcePushes: number;
  amends: number;
  /** from git commit -m "..." (max 500), redacted */
  commitMessages: { message: string; at?: string }[];
}

export interface GitHubStats {
  meta: {
    login: string;
    name?: string;
    avatarUrl?: string;
    accountCreatedAt?: string;
    range: { from: string; to: string };
    rangeClamped: boolean;
    timezone: string;
    source: 'graphql' | 'rest' | 'fixtures';
    apiCalls: number;
    maxCalls: number;
    cached: boolean;
    partial: boolean;
    skipped: string[];
    warnings: string[];
    redactedPrivate: boolean;
    sampled: { authoredPrs: number; reviewedPrs: number; commits: number; comments: number };
  };
  totals: {
    contributions: number;
    commits: number;
    prsOpened: number;
    prsMerged: number;
    prsClosedUnmerged: number;
    prsOpenNow: number;
    reviewsGiven: number;
    approvals: number;
    changesRequestedGiven: number;
    issuesOpened: number;
    comments: number;
    reposContributedTo: number;
    reposOwned: number;
    reposCreated: number;
    restrictedContributions: number;
    linesAdded: number;
    linesDeleted: number;
  };
  activity: {
    byDay: DayActivity[];
    byHour: HourActivity[];
    /** 0=Sun */
    byWeekday: { weekday: number; count: number }[];
    longestStreak: { days: number; start?: string; end?: string };
    currentStreak: number;
    busiestDay: { date: string; count: number } | null;
    /** 0..1 */
    weekendShare: number;
  };
  /** <= 10 */
  topRepos: { name: string; url?: string; isPrivate: boolean; language?: string; commits: number; prs: number; reviews: number }[];
  /** <= 8, share sums to 1 */
  languages: { name: string; color?: string; share: number }[];
  prs: {
    medianHoursToMerge: number | null;
    avgHoursToMerge: number | null;
    fastestMerge: Receipt | null;
    slowestMerge: Receipt | null;
    biggest: Receipt | null;
    avgLinesChanged: number | null;
    mergeRate: number | null;
  };
  reviews: {
    medianResponseHours: number | null;
    topAuthorsYouReviewed: { login: string; count: number }[];
    topReviewersOfYou: { login: string; count: number }[];
  };
  commits: {
    analyzed: number;
    total: number;
    aiCoauthored: number;
    aiCoauthors: { name: string; count: number }[];
    avgSubjectLength: number;
    shortest: Receipt | null;
    longest: Receipt | null;
    topWords: { word: string; count: number }[];
  };
  shame: {
    /** sorted by severity desc, then count desc */
    items: ShameItem[];
    score: number;
    scoreLabel: string;
    wrongTally: {
      total: number;
      reverted: number;
      selfReverts: number;
      concessions: number;
      notPlanned: number;
      changesRequested: number;
    };
  };
  shell: GhShellSignals | null;
  highlights: Highlight[];
}
