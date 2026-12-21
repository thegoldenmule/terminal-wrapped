# GitHub Wrapped: roast build contract

This file wins over every older document in `docs/plans/`. All names and examples here are invented.


> **Superseded: how numbers are counted.** These rules replace every mention of `commitWords`, commit search and the 60-call budget below.
>
> - Commits are read from git history over GraphQL: every non-merge commit you authored in the period, on the default branch of every repo you can open, each counted once. `ai-coauthor`, `fix-word`, `wip-word`, `totals.commits` and the commit-message offenses all use that list. Commit search is used in REST mode only, and is always a sample.
> - `ai-coauthor` counts `Co-Authored-By` credits, not mentions: `{p}% credit Claude`.
> - `cowboy-merge` ignores app reviews and asks each repo whether anyone else committed or opened a pull request in the period. Its count is every unreviewed self-merge: 3 in shared repos make it a Cowboy Merger (severity still follows the shared ones, 5/25), and the summary splits the total into repos where other people work and repos where nobody else does. The table row below that says "count = shared" is out of date.
> - `merged-red` uses the checks as they stood at the merge. Merge offenses cover pull requests merged in the period, whenever they were opened.
> - `lgtm-huge` and `rubber-stamp` skip pull requests where any of your reviews has inline comments. `ignored-reviews` skips closed pull requests you reviewed.
> - A list that was cut off is a `sample` with a footnote. A count GitHub did not answer is null, never zero, and has no stand-in from another source.
> - Default budget: 150 calls.

## 0. Product

**GitHub Wrapped** is a year-in-review told as a trial. You are the defendant, and a year of GitHub history is the evidence. Claude Code transcripts supply witness testimony (funny prompts). Shell history only feeds GitHub jokes.

- **Name:** "GitHub Wrapped", plus the period label where it fits ("GitHub Wrapped 2026"), in the page title, Booking, nav, footer, share cards, copied text, CLI output and `--help` description. The npm package, bin, temp dir and cache dir stay `terminal-wrapped`. The log prefix becomes `[github-wrapped]`.
- **Page order:** Booking → The Year → Witness Testimony → Hall of Shame → Verdict → Share.
- **Voice:** a bored, precise prosecutor. Number first, then one dry line. State facts, never motives.
- **Look:** existing dark slate theme, one red accent (`stamp`). No per-source colours, no purple/teal gradients.
- **Runtime:** local only. No network from the page, no external assets, no LLM, no new dependencies.

### Truth rules (apply to every string)
1. A `sample` claim says what was read. It never uses "never", "always", "this year's biggest" or similar.
2. "Half your year" and "your year" are allowed only when `period.kind !== 'custom'`. Otherwise use `periodPhrase(period)`: `in 2026` (kind `year`), `in the last 365 days` (`rolling`), `in this period` (`custom`).
3. A zero or missing value means unknown unless its basis is `exact`. Never joke about a shell zero.
4. Never guess why there is a gap. Gaps never reach a share card.
5. No other person's login or name in any copy, metric or share card. Bot names are fine.
6. Pluralize correctly: use `plural()`; "1 PRs" is a bug. Omit zero-valued metrics.
7. No user-written text (commit subjects, PR titles, quotes) in `summary`, `stat`, `headline` or `body`. It belongs in receipts only.

## 1. Types

`packages/cli/src/analytics/models.ts` becomes exactly this. `packages/web/src/api/types.ts` is a byte-identical copy.

```ts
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
  /** false under --no-quotes: no Receipt.quote and no Sighting.quote anywhere */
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
  basis: Basis;
  /** coverage or provenance note, required when basis is 'sample' */
  footnote?: string;
  /** severity * log2(1+count) * weight, 1 dp */
  contribution: number;
  /** 1-based, by contribution */
  rank: number;
  tier: ChargeTier;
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
  /** the witness's remark */
  caption: string;
  /** "61 tool calls" | "x6 in one session" */
  metric?: string;
  at: string;
}

export interface Testimony {
  /** the window transcripts actually cover; ISO */
  observed: { from: string; to: string };
  /** 3-5, best first */
  sightings: Sighting[];
}
```

**Removed:** every shell type (`TopCommand`, `TopFullCommand`, `Category`, `DayActivity`, `HourActivity`, `TopDirectory`, `ParameterStats`, `SecretMatch`, `SecretsStats`, `QuirkyStats`), `Highlight`, `SourceId`, `StatsSources`, `CombinedShame`, `WrongTally`, all `Claude*` types, `GhShellSignals` (moves to `github/types.ts`, never emitted), and from `Stats`: `topCommands`…`highlights`, `claude`, `shame`. From `GitHubStats`: `name`, `avatarUrl`, `accountCreatedAt`, `range`, `sampled`, `activity`, `topRepos`, `languages`, `prs`, `reviews`, `commits`, `shell`, `highlights`.

### Internal GitHub types (`github/types.ts`)

```ts
export interface GhMonth {
  from: string; to: string; full: boolean;             // local YYYY-MM-DD, calendar months
  commits: number; restricted: number;
  topRepos: { name: string; isPrivate: boolean; commits: number }[];   // <= 5
}
export type CommitWord = 'claude' | 'copilot' | 'fix' | 'revert' | 'wip';

// GitHubDataset: add
months: GhMonth[] | null;
monthlyPrs: { opened: number; merged: number }[] | null;   // same order as months
commitWords: Partial<Record<CommitWord, number>> | null;
coverage: GitHubStats['meta']['coverage'];
/** false when repository pages were left unread */
reposComplete: boolean;
// GitHubDataset: remove name, avatarUrl, accountCreatedAt. GhCounts: remove revertPrs.

// GhShellSignals: keep terminalApprovals, terminalLgtmApprovals, adminMerges, ciWatching, forcePushes,
// commitMessages (fallback text only). Remove the rest. Add:
launches: { claude: number; editor?: { name: string; count: number } };   // editor = most launched

export type ShameDraft = Omit<ShameItem, 'shareLine' | 'contribution' | 'rank' | 'tier'> & {
  facts?: Record<string, string | number>;   // internal; stripped before output
};
// DetectorContext: add `period: Period`.
```

### Period and range (`github/range.ts`)

- Rolling default: `from` = local midnight 364 days ago, `to` = now. That is exactly 365 calendar days.
- `--year` and `--since/--until` keep their meaning; `to` never passes now.
- Over 366 days: cut `from` so that the period is the last 365 days, set `clamped`. All fetches use the cut range, so every number covers the same days. `contribFrom` goes away.
- Label, first rule that matches:
  1. `--year Y` → `"Y"`, kind `year`.
  2. 330+ days and at least 90% of them in one calendar year → that year (`"2026"`).
  3. 330+ days otherwise → `"2025–26"`.
  4. Under 330 days → `"May 2026"`, `"Mar–May 2026"` or `"Nov 2025 – Feb 2026"`.
- Kind is `rolling` with no date flags, `custom` for `--since/--until`.
- Wherever the label appears on Booking or a share card, the exact dates appear near it ("Dec 21, 2025 – Dec 20, 2026"), so the label is never the only claim.

## 2. Fetch

### Operations (GraphQL mode)

| Pri | Fetcher | Min | Breadth | Max | Notes |
|---|---|---|---|---|---|
| 1 | `profile` | 1 | – | 1 | Runs first, alone. Drop name/avatar/createdAt, `languages`, per-repo contribution lists |
| 2 | `counts` | 1 | – | 1 | Without `revertPrs` |
| 2 | `months` | 1 | – | 1 | New op `MonthlyContributions` |
| 2 | `monthlyPrs` | 1 | – | 1 | New op `MonthlyPrCounts` |
| 3 | `openLists` | 1 | – | 1 | Unchanged |
| 3 | `repos` | 0 | rest | 2 | Extra pages hold the *oldest* repos, so they are breadth |
| 4 | `authoredPrs` | 4 | 1 per window | none | Windowed, 50/page |
| 5 | `commits` | 4 | 1 per window | 22 | Windowed, 100/page, at most 2 pages per window |
| 6 | `reviewedPrs` | 1 | – | 5 | 25/page |
| 7 | `commitWords` | 1 | rest | 5 | Order: claude, fix, copilot, revert, wip |
| 8 | `issues` | 1 | – | 2 | Unchanged |
| 9 | `comments` | 1 | – | 2 | 100/page |
| 10 | `threads` | 0 | – | 8 | `--gh-deep` only |

About 54 calls for an account with ~1,000 PRs and ~12,000 commits, including `gh api user`.

```graphql
query MonthlyContributions($login: String!, $f0: DateTime!, $t0: DateTime!, ...) {
  rateLimit { cost remaining resetAt }
  user(login: $login) {
    m0: contributionsCollection(from: $f0, to: $t0) {
      totalCommitContributions restrictedContributionsCount
      commitContributionsByRepository(maxRepositories: 5) {
        contributions { totalCount } repository { nameWithOwner isPrivate }
      }
    }
    # m1, m2, ...
  }
}
query MonthlyPrCounts($o0: String!, $g0: String!, ...) {
  rateLimit { cost remaining resetAt }
  o0: search(query: $o0, type: ISSUE, first: 1) { issueCount }   # is:pr author:L created:A..B
  g0: search(query: $g0, type: ISSUE, first: 1) { issueCount }   # is:pr author:L is:merged merged:A..B
}
```

Build both query strings from the month count, declaring only the variables used.

- **Force pushes:** `forcePushes: timelineItems(itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT], first: 1) { filteredCount }`. `totalCount` ignores `itemTypes` and counts every event. The normalizer reads only `filteredCount`; if it is missing, `forcePushes` is `undefined`.
- **Commit words:** REST `search/commits`, `per_page=1`, `q = <word> <commitQuery(login, period)>`, read `total_count`.
- **Unreliable totals:** if a REST search returns `incomplete_results: true`, its total is `null`.

### Windows
- **Story months** are calendar months cut to the period (up to 13). `full` is false for cut ones.
- **Sampling windows** (PRs, commits) are the same months, with any piece under 15 days merged into its neighbour. A period under 45 days is one window.
- Visit order is `spreadOrder(n)`: indices sorted by bit-reversed index, so any prefix is spread across the period.
- Read one page in every window before a second page in any window. Dedupe by URL or SHA.

### Scheduler (`fetch/index.ts`)
1. Profile, then pass 1: each fetcher's `minCalls`, greedy by priority (as now).
2. **Breadth:** optional `Fetcher.breadthRemaining()`; allocate leftover budget by priority.
3. **Depth:** `estimateRemaining()`, by priority, as pass 2 does now.

Rate-limit abort, quota shrink and the budget semantics stay.

### 502s
The runner already halves `first` and retries once. Windowed fetchers also:
- page by returned `pageInfo`, never by assumed size;
- switch to 25/page for all later calls once a page with `hasNextPage` returns half or fewer of the nodes asked for;
- on a final `GhCallError`, mark only that window failed, add one warning and go on. Rate-limit, budget and unavailable errors still propagate.

### Coverage
Computed in `finish()` for all four lists. `total` is the sum of window totals (null if any is unknown). `complete` requires every window read to its end. `partial` keeps its current meaning; incomplete coverage alone does not set it.

`coverageNote(cov, noun)` in `github/util.ts` is the only source of basis wording:
- total known: `From 800 of 12,471 commits, read in batches from 12 of 12 months.`
- total unknown: `From the 800 commits GitHub returned.`
- complete: `undefined`

### Cache
Key and TTL are unchanged. Make every variable day-granular so a same-day rerun is served from cache: contribution queries use local midnight for `from` and end of local day for `to`. Verify once with a live call that GitHub accepts an end-of-today `to`; if not, send now.

### REST fallback
- `months`, `monthlyPrs` and `commitWords` stay null; `calendar` is `[]`; contribution totals are null.
- PRs and commits use 4 windows at 100/page, one page each, to stay under 30 searches a minute.
- Counts that REST does not fetch must not be read as zero in `totals` (use null).

### Fixtures
- `fixtureRunner.ts` gains searchable fixtures. If `<Op>.nodes.json` (an array) exists, filter by the `created:A..B` in `$q`, sort newest first, and page by `first` with cursor `cursor:<offset>`. If `rest/searchCommits.nodes.json` exists, filter by `author-date:A..B`, then by any leading word in `q`, and page by `per_page`/`page`.
- Replace `AuthoredPrs.page*.json` and `rest/searchCommits.*.json` with those files. Add `MonthlyContributions.page1.json` and `MonthlyPrCounts.page1.json`. Regenerate through `generate.ts`.
- `<dir>/now.json` (`{"now": "2026-12-20T12:00:00Z"}`) sets the clock in fixtures mode, so the offline run never rots.

## 3. Story (`github/story/`)

`buildStory(ds, ctx, drafts: ShameDraft[], report: ShameReport): GitHubStory`. Pure and deterministic.

Derived values: `N` contributions; `D` = `period.days`; `A` = active days; `H` = fewest days holding at least half of `N`; `full` = full months only.

**Shape**, first match: `unknown` (no calendar) → `quiet` (`N < 100` or `A < min(30, D/4)`) → `late-surge` (last third of days holds ≥55% of `N`) → `early-burnout` (first third ≥55%) → `spiky` (`H/D ≤ 0.12`) → `steady`.

**Opening**, first match:

| When | Headline | Body |
|---|---|---|
| `N ≥ 100`, `H/D ≤ 0.25` | `{N} contributions. Half of them in {H} days.` | `We'd like to ask about the other {D-H}.` |
| calendar present, `N > 0` | `{N} contributions across {A} days.` | `The prosecution has questions about most of them.` |
| calendar present, `N = 0` | `No contributions on record.` | `Either innocent or very careful.` |
| no calendar | `{prs} pull requests and {commits} commits entered into evidence.` (counts read, basis `sample`) | `GitHub withheld the calendar. We proceed without it.` |

**Acts.** At most 2 full beats and 1 teaser per act, taken in table order. An act with no beats is dropped.

| Act (title) | Intro |
|---|---|
| `alibi` (The Alibi) | by shape. late-surge: `The year opened quietly.` early-burnout: `It ended quietly.` otherwise: `First, the days nobody is asking about.` |
| `flings` (The Flings) | `Every month had a favourite.` |
| `bender` (The Bender) | late-surge: `Then something happened.` early-burnout: `It started strong.` otherwise: `And then there were days like these.` |
| `paper-trail` (The Paper Trail) | `The defendant put it in writing.` |
| `bodies` (The Bodies) | `Some of this predates the period. The statute of limitations does not apply.` |

For `custom` periods replace "The year" with "The period".

| Act | Beat id | Show when | Headline / body | Basis, extras |
|---|---|---|---|---|
| alibi | `silence` | longest run of zero days strictly between two active days ≥ 10 | `{g} days of silence.` / `{from} to {to}. Then {m} contributions on the first day back. No notes.` | exact; mark the gap |
| alibi | `quiet-month` | ≥3 full months; lowest is ≤25% of the median full month | `{Month}: {n} contributions.` (0: `{Month}: nothing.`) / `On the record, that is an alibi.` | exact; mark |
| alibi | `weekend` | `N ≥ 100` and weekend share ≤5% or ≥35% | low: `{p}% on weekends.` / `Whatever this was, it happened on a weekday.` high: `{p}% on weekends.` / `Saturday has asked for its own lawyer.` | exact |
| alibi | `streak` | none of the above; streak ≥ 7 | `{d} days in a row.` / `{from} to {to}. Nobody asked for that.` | exact; mark |
| flings | `favourites` | ≥3 different monthly leaders | `{k} favourite repos in {n} months.` / if one repo led in 2+ separate runs: `You left **{repo}** and came back {once\|twice\|r times}.` else `None of them were told about the others.` | exact |
| flings | `long-fling` | one repo leads ≥3 months in a row | `{k} months with one repo.` / `**{repo}**. At that point it is a relationship.` | exact |
| flings | `monogamy` | `favourites` did not show; one repo leads every named month, ≥3 months | `One repo, every month.` / `**{repo}**. Loyal, or trapped.` | exact |
| bender | `peak-vs-month` | best day beats ≥1 full month; pick the largest month it beats | `{Nov 3}: {n} contributions.` / `All of {July}: {m}.` | exact; mark the day |
| bender | `peak-day` | `peak-vs-month` did not show; best day ≥ 3× median active day | `{Nov 3}: {n} contributions.` / `A normal active day is {median}.` | exact; mark |
| bender | `pr-jump` | consecutive full months, later ≥20 and ≥5× max(1, earlier); pick the largest later | `{April}: {a} PRs. {May}: {b}.` / `Somebody found the button.` | exact |
| bender | `merge-rate` | `pr-jump` did not show; `prsMerged ≥ 50` | `{m} pull requests merged.` / `One every {D/m, as days or hours}. The assembly line sends its regards.` | exact |
| bender | teaser | charge `friday-merges` or `force-pushes` exists | `The Friday matter will be addressed separately.` / force: `History was altered. We will get to that.` | – |
| paper-trail | `fix-word` | `commitWords.fix ≥ 20` and ≥5% of commit total | `{n} commits say "fix".` / `That is {p}% of them, admitted in writing.` | exact |
| paper-trail | `blink-merge` | own non-bot PR merged <60s after opening | `Merged {s} seconds after opening.` / `The review was a blink.` | PR coverage; 1 receipt |
| paper-trail | `wip-word` | `fix-word` did not show; `commitWords.wip ≥ 10` | `{n} commits say "wip".` / `Work, allegedly, in progress.` | exact |
| paper-trail | teaser | charge `ai-coauthor` exists, else `commit-crimes`, else `fix-spiral` | ai: `The defendant had an accomplice.` crimes: `The messages speak for themselves. They will be read aloud.` spiral: `One fix led to another.` | – |
| bodies | `oldest-repo` | oldest owned, unarchived, non-fork repo untouched ≥ 2 years | `Last push: {Month YYYY}.` / with stars: `**{repo}** has {s} stars. They are still waiting.` without: `**{repo}**. Nobody has told it.` | exact; 1 receipt |
| bodies | `closed-unmerged` | `prsClosedUnmerged ≥ 10` | `{n} pull requests closed without merging.` / `We never found the bodies.` | exact |
| bodies | teaser | charge `ignored-reviews`, else `stale-prs`, else `ghost-towns` | `Some people are still waiting for a review.` / `Some pull requests are still open. Technically.` / `There are more where that came from.` | – |

- **Privacy footnote** on `flings` beats when restricted > 0: `{n} contributions went to repos GitHub won't name to us.`
- **Leaders** use `topRepos` commits from visible repos; say "repo", never "project". Use `ctx.repoName`.
- **No double jokes:** a full beat never states a number that is also the `stat` of a charge. Teasers carry no number and no receipts.
- **Closing:** `The prosecution rests. {n} charges follow.` With none: `The prosecution has nothing further.`
- **Quiet path** (`quiet`): one act `quiet-year` (The Quiet Year; custom periods: The Quiet Period), intro `The defendant kept a low profile.`, beat `quiet-day` (`{date}: {n} contributions.` / `The wild night.`) when the best day ≥ 5, beat `quiet-count` (`{A} active days out of {D}.` / `The prosecution respects it.`); then `bodies` if it has beats. Never mock low volume.
- **Unknown path:** only beats whose inputs exist (normally `blink-merge`, `oldest-repo`, `closed-unmerged` and teasers).

## 4. Charges, persona, share copy

### Ranking (`analytics/shameScore.ts`)
- `contribution = severity × log2(1 + count) × weight`. Sort by contribution, then severity, then id. `sortShame` is replaced by `rankShame(drafts): ShameItem[]`, which sets `contribution`, `rank`, `tier`, `shareLine`.
- Weights: 1.5 for `rubber-stamp`, `merged-red`, `reverted`, `ghost-towns`, `temper`; 1 otherwise. Drop the Claude keys and `sourceCount`.
- Score curve and labels are unchanged.
- Severity is never shown. The single mark on a card is its tier: "Felony" (count), "Charge", "Misdemeanor".

### Detector changes
PR detectors now see the whole period, so thresholds move. Basis is `exact` when the list it reads is complete, otherwise `sample` with `coverageNote`. Detectors over open PRs, repos and shell are `exact`. Detectors over several lists are `sample` if any of them is incomplete.

| Id | Change |
|---|---|
| `cowboy-merge` | A repo is **shared** only if this dataset shows another human in it (a non-self, non-bot reviewer, PR author or commenter). ≥3 shared: count = shared, severity tiers 5/25. Otherwise, ≥10 unreviewed self-merges in total: title "No Witnesses", count = total, severity 1, summary `**{n}** pull requests merged by their own author, with no review. No witnesses.` |
| `force-pushes` | PR data only, tiers 50/150, minimum 10. Shell adds a receipt (`git push --force ×{n}, dates unknown`), never to the count |
| `friday-merges` | Severity by share of own merges: ≥10% → 2, ≥25% → 3. Copy says "by your clock" |
| `merged-red` | Tiers 3/10 |
| `ignored-reviews` | `**{n}** PRs were closed without the review they asked you for.` |
| `self-revert` | Title "Undo, Undo, Undo". Count = own commits matching the revert pattern plus own PRs titled `Revert "…`, deduped by title. Stat `{n} reverts`. Summary never says they were your own work. `wrongTally.selfReverts` counts only reverts whose quoted title or SHA matches your own PR or commit |
| `ghost-towns` | Summary gives counts only and does not name the oldest repo (the story does). If `!reposComplete`: "at least" |
| `abandoned-new-repos` | "this year" → period phrase |
| `commit-crimes` | Drop the repeated message from `summary`; drop `metric` when 0% |
| `fix-spiral` | Drop the repo name from `summary`. Only a loop its diffs confirm: `github/fixLoop.ts` |
| `ai-coauthor` | Prefer exact: the larger of `commitWords.claude` and `.copilot` over the commit total. Stat `{p}% mention Claude`, summary `**{n}** of your **{t}** commits mention **Claude**. You're listed as author out of politeness.` Fallback: co-author trailers in the commits read, stat `{p}% AI co-authored`. **count = p** (a percentage), so volume cannot swamp the ranking. If shell `launches.claude ≥ 20` and an editor was launched: `Your shell history has **claude** {a} times and **{editor}** {b}.` |
| `admin-merges`, `terminal-approvals`, `ci-babysitter` | Say "in your shell history". No dates |
| `bot-babysitter` | Unchanged; naming bots is fine |
| all others | Logic unchanged; apply the truth rules |

Under `--gh-user` naming someone else, `ds.shell` is null: shell history belongs to the person at the keyboard.

### Axes, titles and share lines
`shareLine` lives in `github/detectors/shareCopy.ts` as `Record<GitHubShameId, string>`.

| Id | Axis | Title | Share line |
|---|---|---|---|
| cowboy-merge | outlaw | Cowboy Merger / No Witnesses | Approved by the author. Merged by the author. |
| force-pushes | outlaw | Force Push Enthusiast | History is whatever I say it is. |
| admin-merges | outlaw | Admin Override | Branch protection is for other people. |
| friday-merges | outlaw | Friday Deployer | Merged, then closed the laptop. |
| ghost-towns | undertaker | Mayor of Ghost Town | Population: zero. Last push: don't ask. |
| stale-prs | undertaker | PR Graveyard | Still open. Technically. |
| draft-forever | undertaker | Eternal Drafts | Almost ready since forever. |
| left-to-die | undertaker | Left to Die | Opened with hope. Closed without comment. |
| abandoned-new-repos | undertaker | Weekend Projects | Big plans. Short attention span. |
| rubber-stamp | rubber-stamp | Rubber Stamp Award | Approved faster than humanly readable. |
| lgtm-huge | rubber-stamp | LGTM, Allegedly | A thousand lines. Zero questions. |
| approved-then-reverted | rubber-stamp | Approved, Then Reverted | I signed off on it. Then it was undone. |
| bot-babysitter | rubber-stamp | Dependabot's Best Friend | The robots thank me for my service. |
| terminal-approvals | rubber-stamp | Approved Without Looking | Never opened the diff in a browser. |
| ignored-reviews | ghost | Left on Read | They asked for a review. They are still asking. |
| ghosted-issues | ghost | Ghosted | They replied. I didn't. |
| merged-red | arsonist | Merged on Red | The checks failed. I did not. |
| reverted | arsonist | Ctrl+Z Energy | Shipped it. Unshipped it. |
| red-pr-rate | arsonist | CI Is a Suggestion | The pipeline has concerns. |
| fix-spiral | arsonist | The Fix Spiral | Fix. Fix the fix. Repeat. |
| ci-babysitter | arsonist | CI Babysitter | A watched pipeline never passes. |
| self-revert | retraction | Undo, Undo, Undo | Measure never. Push twice. |
| concessions | retraction | Humble Pie | "Good catch," I said. Repeatedly. |
| changes-requested | retraction | Back to the Drawing Board | Changes were requested. Then requested again. |
| rejected-issues | retraction | Not Planned | Thank you for your feedback. |
| ai-coauthor | robot-manager | Co-Authored-By: Robots | Listed as author out of politeness. |
| commit-crimes | commit-poet | Commit Message Crimes | Future me has filed a complaint. |
| typos | commit-poet | Speling Bee | Spelled wrong. Shipped anyway. |
| temper | commit-poet | Keyboard Warrior | The caps lock was not an accident. |
| late-night | vampire | Commit After Midnight | Nothing good is committed after 2 AM. |

### Persona (`analytics/persona.ts`)
Axis score = best contribution + half the second best. Highest wins; ties follow the table order. If the second axis scores at least 30% of the first, it becomes `sideOf`. `score < 15` or no items → `clean`, no side.

| Id | Name | Line | Sentence |
|---|---|---|---|
| outlaw | The Outlaw | Follows the best practices {wrapped year} has to offer. | 90 days without `--force`. |
| undertaker | The Undertaker | Starts things. Buries them. Starts more things. | Archive one repo a day until the grief passes. |
| rubber-stamp | The Human Rubber Stamp | Trusts everyone. Reads nothing. | Must leave one real comment per review. |
| ghost | The Ghost | Was requested. Did not appear. | Reply to everyone. Start with "sorry for the delay". |
| arsonist | The Arsonist Firefighter | First on the scene. Every time. | One green build before each opinion. |
| retraction | The Walking Retraction | Confident, then corrected. | Twenty hours of measuring before cutting. |
| robot-manager | The Middle Manager of Robots | Delegates upward, downward and to a language model. | Write one function by hand. Unassisted. |
| commit-poet | The Commit Poet | Says very little. Says it badly. | A body paragraph on every commit. |
| vampire | The Vampire | Ships in the dark. | Daylight. Supervised. |
| clean | Suspiciously Clean | Nobody is this innocent. | Released, pending further investigation. |

**Callbacks** (up to 3, in order, each only if its source was shown): opening with `H`: `The other {D-H} days remain unexplained.` · `cowboy-merge`: `There were no witnesses.` · `ai-coauthor`: `The accomplice has declined to comment.` · `oldest-repo` with stars: `The stargazers are still waiting.`

**Wrong tally:** GitHub only. The page shows one line when the total is ≥10.

## 5. Testimony (`claude/`)

`loadTestimony({ claudeDir, range, quotes, logger }): Promise<Testimony | undefined>` keeps discovery, reader, normalize and sessions. Everything else about Claude is deleted. `range` is unbounded unless the user passed date flags; `observed` always states the real window.

### What counts as a typed prompt (`normalize.ts`)
- If `promptSource` is present, accept only `typed` and `queued` (drops `suggestion_accepted`, `sdk`, `system`).
- Treat as `meta`: text starting `Here is a note offered by a side agent`, `Another Claude session sent a message`, `[SYSTEM NOTIFICATION`, `<agent-message`, `<artifact-content-authored-by-others`.
- Strip `<pasted_content …>…</pasted_content>` and set `hasPaste`. If nothing is left, it is `meta`.

### Safety gate (reject, never redact). A prompt is eligible only if all hold:
1. Kind `typed`, no image, no paste, single line, 1–22 words, ≤120 characters.
2. No URL, `/` or `\`, `@`, `#`, backtick, double quote, `<`, `>`, or number of 3+ digits.
3. `redactSecrets(text) === text`.
4. Every word of 3+ letters (lowercased, `'s` stripped) is in `COMMON_WORDS`, `DEV_WORDS`, `EXTRA_KNOWN_WORDS`, `PROFANITY`, the keys of `TYPOS`, or a short `ALLOW` list (greetings, interjections, contractions).
5. No word outside `COMMON_WORDS` that appears capitalized mid-sentence in any prompt, or in any project directory name (split on `-`, `_`, `.`, case).
6. No `he`, `she`, `him`, `his`, `her`, `hers`.
7. No sensitive word: money, salary, invoice, bank, health, doctor, sick, therapy, legal, lawyer, lawsuit, fired, hire, hiring, divorce, password, account, login, token, secret, credential, client, customer, and plurals.

Output masks profanity with `maskProfanity`. Project names, session ids, uuids and file paths are never emitted.

### Types. `trained-human` is computed first and its prompts removed; then the first matching row wins.

| Type (title) | Base | Rule (on normalized text unless stated) | Captions (witness speaking) |
|---|---|---|---|
| `trained-human` (The Trained Human) | 9 | ≥4 prompts in one session fully matching `done\|all done\|signed in\|entered it\|updated\|i did( that)?\|finished`. Quote = the commonest; metric `×{n} in one session` | Good boy. |
| `territorial-display` (Asked and Answered) | 10 | `/\bnot what i (asked\|said\|wanted)\b\|\bdo what i said\b\|\blike i said\b/` | The defendant repeated the request, slower. / I had, in fact, done something else. / Noted. Again. |
| `restraining-order` (Restraining Order) | 8 | `/^(please )?stop \w+ing\b\|^never\b\|\bdon'?t ever\b/` | Filed against a language model. / I have complied with the order. Mostly. / There was a first time, or there would be no rule. |
| `passive-aggression` (Hostile Witness) | 7 | `/^(thanks for (not\|nothing)\|good lord\|bro\|oh great\|wow ok)\b/` | I detected sarcasm. I continued. / I thanked them for the feedback. / The tone was entered into evidence. |
| `full-surrender` (Full Surrender) | 6 | `/\bgo with your recommendations?\b\|\byes to (all\|everything)\b\|\byou (decide\|pick\|choose)\b\|\bwhatever you think\b/` | Items read before approval: unknown. / Counsel was not consulted. / I decided. They agreed retroactively. |
| `separation-call` (Is It Pushed) | 6 | ≤9 words, raw text ends `?`, `/\b(is\|are\|did\|was)\b.*\b(pushed\|merged\|deployed\|done\|committed)\b/` | Git has a command for this. / I checked. So could they. |
| `rare-admission` (A Confession) | 5 | `isSelfCorrection(text)` or `/\bi missed\b/` | Let the record show who said it. / Seldom heard. Transcribed in full. / I did not object. |
| `first-contact` (First Contact) | 5 | ≤2 words; `hello\|hi\|hey\|thanks\|thank you\|you there\|still there` | I had been there the whole time. / Pleasantries were exchanged. No code was. / The shortest statement on file. |
| `minimum-viable-management` (Minimum Viable Management) | 8 | ≤4 words and `turn.toolCalls ≥ 20` (40 until 2026-12-21); metric `{n} tool calls` | That was the whole brief. / Leadership, in full. / I took it from there. |
| `grunt` (One Word) | 4 | exactly 1 word, not in `ACK` or `VAGUE` | The full design brief. / I asked for detail. This was the detail. / Scope was inferred. |

No caption may claim something the transcript does not show.

### Picking
1. Score = base + 2 if ≤12 words + 1 if ≤5 words + `min(temperScore(text).score, 3)` + 2 if tool calls ≥20 + 1 if sent 12–5 AM local.
2. Sort by score desc, fewer words, earlier time, uuid.
3. Take greedily: at most one per type, one per session, and reject `similarity ≥ 0.8` to an earlier pick. Stop at 5.
4. Under 3 picks → `undefined`.
5. Caption = `captions[fnv1a(uuid) % captions.length]`.
6. `quotes === false`: omit `quote`, keep the rest, and add metric `{n} words, withheld` when there is no metric.

## 6. CLI (`cli.ts`, `index.ts`)

- Same flags. Description: `GitHub Wrapped: your year on GitHub, put on trial`. `[historyPath]`, `--no-shell`, `--no-claude` help text says what they feed.
- Order: parse shell events (a failure is verbose-only unless the path was explicit) → GitHub and testimony in parallel → assemble `Stats`.
- Drop testimony when `github && !github.meta.isViewer`, with one log line.
- **Exit 1** only when there is no GitHub data and no testimony: `GitHub Wrapped needs GitHub. Install gh and run 'gh auth login'.` Shell history alone is not enough to render anything.
- `--json` keeps its private-names note. Ready line: `✨ GitHub Wrapped {label} is ready!`

## 7. Web

### Tree
```
App                      loads stats, owns hiddenSightings:Set<SightingType> and share:ShareSelection
├─ layout/LayoutShell    nav + footer "GitHub Wrapped · made on this machine, stays on this machine"
├─ booking/Booking       #booking
├─ story/Story           #year → CalendarSpine, ActBlock → BeatCard | BeatTeaser, FlingStrip, DataNotice
├─ testimony/Testimony   #testimony → SightingCard
├─ hall/HallOfShame      #hall → CountCard ×3, ChargeCard grid, MisdemeanorRow list (shared ChargeBody)
├─ verdict/Verdict       #verdict → ShameMeter, persona, sentence, callbacks
└─ share/ShareSection    #share (workstream C)
```

```ts
// share/types.ts, written by the foundation
export type ShareSelection = { card: 'mugshot' | 'rap-sheet' } | { card: 'charge'; chargeId: GitHubShameId };
export interface ShareSectionProps {
  github: GitHubStats;
  testimony?: Testimony;
  hiddenSightings: ReadonlySet<SightingType>;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
}
```

### Sections
- **Booking:** "GitHub Wrapped" as the headline with a huge period label, exact dates, then `The People v. @login`. Year-in-review row: contributions, commits, PRs merged (omit nulls). `{n} charges`. Verdict stamp reads `SEALED`. Buttons: "Hear the evidence", "Skip to sentencing" (→ `#verdict`). Neither score nor persona appears before the Verdict.
- **Story:** opening in large type, then `CalendarSpine` (adapted `ActivityHeatmap`, slate-to-stamp scale) with the marked days of all beats outlined and labelled. Acts follow, numbered I to V by position. `FlingStrip` in The Flings shows month and top repo. Teasers are one line linking to `#charge-{id}`, labelled with its tier and numeral ("See Count II"). `footnote` is always visible, never only in a tooltip. `DataNotice` is a collapsed line: coverage, partial, clamped, cached, redacted.
- **Testimony:** "Witness Testimony", `The witness, Claude, was present {from} to {to}. Earlier transcripts were not preserved.` Cards show title, quote, caption, metric, time and a "Strike from the record" button (`aria-label` names the sighting). Striking removes the card and its quote from the share picker, with one "Restore" link. Without quotes: `[withheld]`.
- **Hall of Shame:** ranks 1–3 full width as `Count I–III` with giant stat, summary, best receipt and expandable receipts. Ranks 4–9 in a two-column grid. Rank 10+ as one-line expandable rows. Every item has a "Share this charge" button (sets selection, scrolls to `#share`), its footnote, and anchor `charge-{id}` with the existing hash, focus and flash behaviour.
- **Verdict:** one meter (stamp must not overlap the arc; label printed once), persona name and line, `with a side of {sideOf}`, `Sentence: …`, callbacks, wrong-tally line if ≥10. No confetti.

### States
| State | Behaviour |
|---|---|
| No `github` | Booking shows "GitHub Wrapped", `The prosecution's star witness failed to appear.` and the `gh auth login` command. Testimony if present. No year, hall, verdict or share, and none in the nav |
| `calendar: []` | No spine or fling strip; the story still renders |
| No acts | Opening and closing only |
| No items | Hall: `No charges. Case dismissed.` Verdict: Suspiciously Clean. Share: Mugshot only |
| Partial | `DataNotice` open by default |
| Not viewer | Second person stays; footer notes the login is another account |
| No quotes | No quote UI; the share quote opt-in is hidden |

### Behaviour
- **390px:** no horizontal page scroll. The calendar scrolls inside its own container, starting at the newest week. Grids collapse to one column. Nav labels: Year, Witness, Hall, Verdict, Share; the active one scrolls into view. The active section is the last one whose top is above 35% of the viewport.
- **Height target:** under 10,000px at 1280 wide and 16,000px at 390, real-sized data, nothing expanded.
- **Reduced motion:** `MotionConfig reducedMotion="user"`, no smooth scroll, stamps appear without animation, count-ups show the final value.
- **Text:** `RichText` for `**bold**`; never `dangerouslySetInnerHTML`. Links only from `Receipt.url` with `rel="noreferrer"`.
- `document.title` = `GitHub Wrapped {label}`.
- **Tailwind:** add `stamp: { DEFAULT: '#f43f5e', 300: '#fda4af', 900: '#4c0519' }`. Remove `primary`, `secondary`, `accent`, `shell`, `claude`, `github`, `chart`, `meter`, `shame`, the glows, `alarm` and `police-tape`.
- **Dev overrides:** `?drop=github|claude`, `?quotes=0`, `?gh=partial|rest`, `?quiet=1`, `?charges=0`, `?score=N`.

### Share (`packages/web/src/share/`)
- `data.ts`: `toShareData(github, opts): ShareData`. The **only** place stats become share content. It reads `period`, `totals.contributions`, `totals.prsMerged`, sorted day counts, `shame.score`, `scoreLabel`, `persona`, and per item `title`, `stat`, `shareLine`, `basis`. Never `summary`, `receipts`, `story`, `callbacks` or `footnote`. `handle` and `quote` come only from `opts`.
- `layout.ts`: pure `layoutCard(card, data, measure): DrawOp[]` with wrap and shrink-to-fit helpers. Testable in Node with a fake `measure`.
- `render.ts`: draws the ops. `ShareSection` uses one canvas for preview and export at 2× scale, so they cannot drift.
- **Style:** background `#0b0f19`, text `#f8fafc`, muted `#94a3b8`, stamp `#f43f5e`; system sans stack; 60px margins.
- **Every card:** `GITHUB WRAPPED {label}` top left, exact dates top right, and `* from a sample` at the foot if any shown stat has basis `sample` (that stat carries `*`).

| Card | Size | Layout (top to bottom) |
|---|---|---|
| Mugshot (default) | 1200×630 | Header. `THE PEOPLE v. {@handle or THIS DEVELOPER}` (22px). Persona name, 96→56px, ≤2 lines, max width 760. `with a side of …` (28px). Right: score stamp, centre (980, 250), 260×180, rotated −8°, score 110px with label under it. Three charges from y=400, 44px apart: numeral, bold stat, muted title. Foot: sentence left; `{N} contributions · {m} PRs merged` right. Backdrop: 60 bars of daily counts **sorted tallest to shortest**, so no gap or date is visible |
| Rap Sheet | 1080×1350 | Header. `RAP SHEET` 72px. Persona and score line. Up to 8 charges, 110px rows: numeral, stat 40px, title 24px. Sentence. Year-in-review line |
| Single Charge | 1080×1080 | Header. Tier and numeral. Title 44px. Stat, 160→72px, ≤2 lines. Share line 36px, ≤3 lines. Persona at the foot |

- **Controls:** card picker; charge `<select>` for Single Charge; checkbox "Add my @handle"; checkbox "Add one quote", which lists the exact quotes to choose from (`Receipt.quote` values and visible sightings, ≤120 chars; private-repo ones labelled "from a private repo"). Both are off on every load and not stored. The quote draws above the foot, ≤2 lines.
- **Buttons:** Download PNG (`toBlob`, `github-wrapped-{label-slug}-{card}.png`), Copy image (`ClipboardItem` given a promise; hidden if unsupported; on failure say so and point to Download), Copy text (existing textarea fallback). Status goes to an `aria-live` region. The canvas has `role="img"` and `aria-label` = the copied text.
- **Copied text:**
```
GitHub Wrapped 2026: the verdict is in. I'm The Outlaw, with a side of The Undertaker.
Shame score 81/100 (Legendary Disaster)
I. 104 force pushes
II. 83 ghost repos
III. 71% mention Claude
Sentence: 90 days without --force.
```

## 8. Deletions (foundation does all of these)

- **CLI analytics:** `aggregates/{categories,commands,directories,parameters,quirky,timeseries}.ts`, `highlights.ts`, `index.ts`, `merge.ts`, `merge.test.ts`. `aggregates/secrets.ts` keeps `redactSecrets` and its patterns only; `aggregateSecrets` and `originalCommand` go, with their tests. `VERSION` moves to `src/version.ts`.
- **CLI Claude:** `aggregates/`, `context.ts`, `highlights.ts`, `roasts.ts`, `shame.ts`, `detectors.test.ts`. `EXTRA_KNOWN_WORDS` moves to `claude/vocabulary.ts`. In `analytics/text/typos.ts` drop `findNearMissTypos` and the helpers only it uses, and their tests.
- **CLI GitHub:** `highlights.ts`, `__fixtures__/github-stats.sample.json`.
- **Web components:** `charts/` (all), `claude/`, `finale/`, `github/`, `summary/`, `sources/`, `shame/`, `cards/`, `layout/{Chapter,ChapterHeader}.tsx`, `motion/ConfettiBurst.tsx`. Take what `hall/`, `verdict/` and `CalendarSpine` reuse from git history (`git show main:<path>`).
- **Web lib:** `availability.ts`, `crossSource.ts`, `highlights.ts`, `icons.ts`, `nav.ts`, `shame.ts`, `styles.ts`.
- **Docs:** `docs/plans/mock-stats.sample.json`. Add a first line to the four older plan files: `> Superseded by roast-contract.md.`

## 9. Work split

### Step 1: Foundation (one agent, then commit)
1. Section 1 types in both packages, and `github/types.ts`.
2. `github/range.ts` with the period rules, and tests for every label rule, clamping, `--year`, a leap year and a one-day range.
3. Section 8 deletions. `aggregate.ts` shrinks to `totals` and `calendar`; `isAiCommit` moves to `detectors/ai.ts`.
4. `github/index.ts` `buildGitHubStats` in final form, calling stubs; `isViewer`; the `--gh-user` shell rule; `now.json`; `Receipt.private` in `privacy.ts`. `stripQuotes` and `deepScrub` still run last.
5. `cli.ts`, `index.ts`, `util/logger.ts` in final form (section 6).
6. Typed stubs, each in its final file: `buildStory`, `rankShame`, `buildPersona`, `shareCopy`, `coverageNote`, `loadTestimony`, `ShareSection`. Stubs return valid empty values.
7. `__fixtures__/{factories,sampleDataset}.ts` and `dataset.sample.json` with the new dataset fields.
8. Hand-written `packages/web/public/stats.json`: invented data, all five acts, 14+ charges, 5 sightings, both bases, a private receipt, a full calendar.
9. `App.tsx` rendering section placeholders; `devOverrides.ts`; Tailwind config; `index.html` title.

**Done when** `pnpm build` and `pnpm test` pass (tests for unbuilt parts removed, not skipped), and `diff packages/cli/src/analytics/models.ts packages/web/src/api/types.ts` is empty.

### Step 2: four parallel workstreams
Nobody edits a file outside their list. Nobody edits `models.ts`, `types.ts` (either), `cli.ts`, `github/index.ts`, `factories.ts` or `sampleDataset.ts`; report a needed change instead. While others are working, check with `tsc --noEmit` and your own tests, not `pnpm build`.

**A. GitHub data** — `github/{queries,normalize,range,aggregate,privacy}.ts`, `github/fetch/**`, `github/runner/**`, `github/normalize.test.ts`, `github/__fixtures__/{generate.ts,graphql/**,rest/**}`, `coverageNote` in `github/util.ts`.
- Tests: force pushes read `filteredCount` and ignore `totalCount`; spread order; first pages before second pages; budgets 12, 20, 35 and 60 each spread across the period; window failure isolated; 502 halving; coverage complete, partial and unknown; `incomplete_results`; REST mode nulls; a second fixture run makes the same calls.
- Live check (one run, the user's own `gh`): ≤60 calls, monthly windows all read.

**B. Prosecution** — `github/story/**`, `github/detectors/**`, `github/score.ts`, `github/shellSignals.ts`, `analytics/{shameScore,persona}.ts` and tests, `github/github.test.ts`.
- Tests: every beat at, just under and just over its threshold; each shape; quiet, unknown and custom periods; no full beat repeats a charge's `stat` number; every id has an axis, title and share line; shared-repo evidence; self-revert matching; ranking and tiers; persona ties, side rule and clean override; no login other than a bot's in any copy.

**C. Testimony and share** — `packages/cli/src/claude/**`, `analytics/text/**`, `packages/web/src/share/**`.
- Add a fixture transcript with at least 7 eligible sightings plus planted traps: a client-like name, a secret, a paste, a side-agent note, an accepted suggestion, a name in lowercase.
- Tests: one per gate rule and per type; picking order, caps and determinism; `--no-quotes`; under-3 returns undefined. `layoutCard` ops stay inside the card for the longest persona, `999,999` stats, 8 charges and a 120-char quote; `toShareData` output contains no repo name, summary, login or quote unless opted in.

**D. Page and docs** — `packages/web/src/{App.tsx,components/**,lib/**,styles/**}`, `packages/web/{index.html,tailwind.config.cjs,README.md}`, root `README.md`, `CLAUDE.md`.
- Docs: new name, story, sources and flags; correct the command form to `pnpm cli [options]` (pnpm passes a literal `--` through, which makes the CLI treat the first option as the history path); note that `screenshot.png` needs retaking.
- Checks in a browser at 1280 and 390: every state in section 7, keyboard path, reduced motion, no console errors.

### Step 3: Integration (one agent)
Build, run section 10, fix what falls between streams.

## 10. Acceptance

1. `pnpm build && pnpm test` pass. Types diff is empty.
2. Offline: `pnpm cli --claude-dir packages/cli/src/claude/__fixtures__ --gh-fixtures packages/cli/src/github/__fixtures__/graphql --json <tmp>/out.json` gives a story with ≥4 acts, ranked charges, a persona and 3–5 sightings. Running it twice gives identical output apart from `generatedAt`.
3. The same with each of `--no-claude`, `--no-shell`, `--no-gh`, `--no-quotes`, `--gh-redact-private`, `--year 2026`, `--since 2026-03-01 --until 2026-05-31`, `--gh-user someone-else`, `--gh-max-calls 12`. Each exits as section 6 says and the labels match section 1.
4. One live run: ≤60 calls, `coverage.prs.monthsRead === monthsTotal`, force pushes no longer exceed PR count by an order of magnitude.
5. **Privacy, as an automated test over the generated JSON:**
   - The keys `originalCommand`, `commitMessages`, `project`, `sessionId`, `uuid`, `cwd`, `avatarUrl` appear nowhere.
   - The planted fixture secrets, home paths and email addresses appear nowhere.
   - No `sightings` string contains a fixture project name or the planted client-like names.
   - `--no-quotes`: no `quote` key anywhere.
   - `--gh-redact-private`: no private fixture repo name, title or URL anywhere, including `story`.
   - For every item: `title`, `stat` and `shareLine` contain no repo name, login, receipt title or quote.
   - Default `toShareData` for all three cards: the same check, plus no date outside the period line.
6. `grep -ri "terminal wrapped" packages/*/src packages/web/index.html README.md` finds nothing.
7. Browser, real-size data: section 7 height targets, no overflow at 390, PNG download matches the preview, share opt-ins start off.
