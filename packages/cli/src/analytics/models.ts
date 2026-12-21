/** GitHub Wrapped output model. packages/web/src/api/types.ts is a byte-identical copy. */

export interface Stats {
  meta: StatsMeta;
  /** absent when GitHub is disabled or unavailable */
  github?: GitHubStats;
  /** absent with fewer than 3 sightings, --no-claude, or --gh-user naming someone else */
  testimony?: Testimony;
}

export interface StatsMeta {
  generatedAt: string;
  version: string;
  /** which sources contributed to this run */
  sources: { shell: boolean; claude: boolean; github: boolean };
  /** false under --no-quotes: no Receipt.quote and no Sighting.quote or Sighting.quotes anywhere */
  quotesIncluded: boolean;
}

/** exact = covers the whole period; sample = derived from a subset that was read */
export type Basis = 'exact' | 'sample';

export interface Period {
  /** "2026" | "2025–26" | "Mar–May 2026" */
  label: string;
  kind: 'year' | 'rolling' | 'custom';
  /** local YYYY-MM-DD, inclusive */
  from: string;
  to: string;
  /** calendar days from..to, inclusive */
  days: number;
  /** the requested range was over a year and was cut to its last 365 days */
  clamped: boolean;
}

/** Evidence. Rendered as text only. */
export interface Receipt {
  source: 'github' | 'shell';
  /** "acme/api#412" | "acme/api@a1b2c3d" | "shell history" */
  label: string;
  title?: string;
  /** sanitized, <= 140 chars; absent under --no-quotes */
  quote?: string;
  metric?: string;
  at?: string;
  url?: string;
  /** set when the repo is private or its visibility is unknown */
  private?: true;
}

export interface DayCount { date: string; count: number }

export interface Coverage {
  read: number;
  /** null = GitHub did not report a reliable total */
  total: number | null;
  /** months with at least one page read / months in the period */
  monthsRead: number;
  monthsTotal: number;
  /** true only when read >= total and no window failed */
  complete: boolean;
}

// ---------------------------------------------------------------- charges

export type GitHubShameId =
  | 'rubber-stamp' | 'lgtm-huge' | 'approved-then-reverted' | 'bot-babysitter' | 'ignored-reviews'
  | 'cowboy-merge' | 'merged-red' | 'red-pr-rate' | 'changes-requested' | 'reverted' | 'self-revert'
  | 'stale-prs' | 'draft-forever' | 'left-to-die' | 'force-pushes' | 'friday-merges'
  | 'ghost-towns' | 'abandoned-new-repos'
  | 'commit-crimes' | 'fix-spiral' | 'typos' | 'temper' | 'concessions' | 'ai-coauthor' | 'late-night'
  | 'rejected-issues' | 'ghosted-issues'
  | 'admin-merges' | 'terminal-approvals' | 'ci-babysitter';

/** rank 1-3 = count, 4-9 = charge, 10+ = misdemeanor */
export type ChargeTier = 'count' | 'charge' | 'misdemeanor';

export interface ShameItem {
  id: GitHubShameId;
  /** static per id (cowboy-merge has two variants) */
  title: string;
  /** numbers and fixed words only; safe to share */
  stat: string;
  /** page copy; **bold** allowed; may name repos; NEVER used for sharing */
  summary: string;
  /** static share copy; no interpolation */
  shareLine: string;
  count: number;
  severity: 1 | 2 | 3;
  metric?: { label: string; value: number; unit?: string };
  /** <= 5, worst first */
  receipts: Receipt[];
  /**
   * fix-spiral only: the fixes in the loop, oldest first, at most 12 (the first and last six of a
   * longer one; `count` is the true length). Titles go through the same gate as receipts. Absent
   * under --no-quotes and when the repo is redacted. Never on share cards or in copied text.
   */
  loop?: LoopStep[];
  basis: Basis;
  /** coverage or provenance note, required when basis is 'sample' */
  footnote?: string;
  /** severity * log2(1+count) * weight, 1 dp */
  contribution: number;
  /** 1-based, by contribution */
  rank: number;
  tier: ChargeTier;
}

export interface LoopStep {
  /** the commit subject, sanitized, <= 120 chars */
  title: string;
  /** when it was written; ISO */
  at?: string;
}

export type PersonaId =
  | 'outlaw' | 'undertaker' | 'rubber-stamp' | 'ghost' | 'arsonist' | 'retraction'
  | 'robot-manager' | 'commit-poet' | 'vampire' | 'clean';

export interface Persona {
  id: PersonaId;
  name: string;
  line: string;
  sentence: string;
  /** name of the runner-up, for "with a side of ..." */
  sideOf?: string;
}

export interface ShameReport {
  score: number;
  scoreLabel: string;
  /** sorted by rank */
  items: ShameItem[];
  persona: Persona;
  /** 0-3 lines recalling jokes the page already made */
  callbacks: string[];
  wrongTally: {
    total: number; reverted: number; selfReverts: number; concessions: number;
    notPlanned: number; changesRequested: number;
  };
}

// ------------------------------------------------------------------ story

export type ActId = 'alibi' | 'flings' | 'bender' | 'paper-trail' | 'bodies' | 'quiet-year';
export type StoryShape = 'late-surge' | 'early-burnout' | 'spiky' | 'steady' | 'quiet' | 'unknown';

export interface StoryBeat {
  /** see section 3 */
  id: string;
  kind: 'full' | 'teaser';
  basis: Basis;
  headline: string;
  /** **bold** allowed */
  body?: string;
  footnote?: string;
  /** <= 3; never on teasers */
  receipts: Receipt[];
  /** calendar days to highlight */
  mark?: { from: string; to: string };
  /** teasers link to this charge */
  chargeId?: GitHubShameId;
}

export interface StoryAct { id: ActId; title: string; intro: string; beats: StoryBeat[] }

export interface StoryMonth {
  /** "Mar 2026" */
  label: string;
  from: string;
  to: string;
  /** false when the period covers only part of this calendar month */
  full: boolean;
  contributions: number;
  prsOpened: number | null;
  prsMerged: number | null;
  /** most-committed visible repo; aliased under --gh-redact-private */
  topRepo?: string;
}

export interface GitHubStory {
  shape: StoryShape;
  opening: { headline: string; body: string; basis: Basis };
  months: StoryMonth[];
  /** only acts with at least one beat */
  acts: StoryAct[];
  closing: string;
}

// ----------------------------------------------------------------- github

export interface GitHubStats {
  meta: {
    login: string;
    /** false under --gh-user naming someone else */
    isViewer: boolean;
    period: Period;
    timezone: string;
    source: 'graphql' | 'rest' | 'fixtures';
    apiCalls: number;
    maxCalls: number;
    cached: boolean;
    partial: boolean;
    skipped: string[];
    warnings: string[];
    redactedPrivate: boolean;
    coverage: { prs: Coverage; commits: Coverage; reviews: Coverage; comments: Coverage };
  };
  /** exact for the period, or null when unknown */
  totals: {
    contributions: number | null;
    commits: number | null;
    prsOpened: number | null;
    prsMerged: number | null;
    prsClosedUnmerged: number | null;
    reviewsGiven: number | null;
    issuesOpened: number | null;
    restrictedContributions: number | null;
  };
  /** every day of the period, or [] when GitHub gave no calendar (REST mode) */
  calendar: DayCount[];
  story: GitHubStory;
  shame: ShameReport;
}

// -------------------------------------------------------------- testimony

export type SightingType =
  | 'territorial-display' | 'trained-human' | 'minimum-viable-management' | 'restraining-order'
  | 'passive-aggression' | 'separation-call' | 'full-surrender' | 'first-contact' | 'grunt'
  | 'rare-admission';

export interface Sighting {
  /** unique within a run, so also the React key */
  type: SightingType;
  title: string;
  /** the whole prompt, profanity masked; absent under --no-quotes */
  quote?: string;
  /**
   * Every quotable prompt of this type, best first, de-duplicated, at most 8, starting with `quote`.
   * Same gate and masking as `quote`; absent under --no-quotes. Never on share cards.
   */
  quotes?: string[];
  /**
   * minimum-viable-management only: the tool calls Claude made in reply to each of `quotes`,
   * index for index. Present exactly when `quotes` is. Never on share cards.
   */
  quoteToolCalls?: number[];
  /**
   * minimum-viable-management only: totals over every prompt of that type in the transcripts,
   * including prompts the quote gate rejected. Counts only, so present under --no-quotes too.
   * Never on share cards.
   */
  tally?: SightingTally;
  /** the witness's remark */
  caption: string;
  /** "61 tool calls" | "x6 in one session" */
  metric?: string;
  at: string;
}

export interface SightingTally {
  /** how many prompts of the type */
  count: number;
  /** their words, summed (whitespace-separated, as the rule counts them) */
  words: number;
  /** the tool calls Claude made in reply to them, summed */
  toolCalls: number;
}

export interface Misspelling {
  /** as typed, lowercase */
  word: string;
  /** the everyday dictionary word it was meant to be */
  fix: string;
  /** how many times the user typed it */
  count: number;
}

export interface Testimony {
  /** the window transcripts actually cover; ISO */
  observed: { from: string; to: string };
  /** 3-5, best first; empty when there are too few and only `misspellings` had enough to show */
  sightings: Sighting[];
  /**
   * Words the user misspelled in prompts they typed: most frequent first, then alphabetically, at most 60.
   * Only the words, never their context, and only when `fix` is an everyday English word, so no name,
   * secret or client term gets through. Absent when there are none and under --no-quotes.
   * Never on share cards or in copied text.
   */
  misspellings?: Misspelling[];
}
