> Superseded by roast-contract.md.

# Shared contract: reconciling the Claude and gh specs

The detailed specs are `claude-spec.md` and `gh-spec.md`. **Where they conflict with this file, this file wins.**

## 1. Receipt (one shape for every source)

```ts
export type SourceId = 'shell' | 'claude' | 'github';
export interface Receipt {
  source: SourceId;
  label: string;     // gh: "octo/api#412" | "octo/api@a1b2c3d"; claude: project basename; shell: "shell history"
  title?: string;    // PR/issue title or commit subject (sanitized)
  quote?: string;    // sanitizeQuote()'d, <=140 chars, profanity-masked; ABSENT when --no-quotes
  metric?: string;   // "1,240 lines in 47s", "x4 in 6 min", "2 words -> 48,210 tokens"
  at?: string;       // ISO timestamp
  url?: string;      // gh only; dropped for private repos under --gh-redact-private
}
```

Mapping from the Claude spec: `where` becomes `label`, and `detail` becomes `metric`.

## 2. ShameItem (one card shape for every source)

```ts
export interface ShameItem {
  id: string;                 // GitHubShameId | ClaudeShameId (string unions exported separately)
  source: SourceId;
  title: string;              // "Rubber Stamp Award"
  stat: string;               // headline, e.g. "37 meltdowns", "1,240 lines in 47s"
  summary: string;            // roast copy; plain text, may contain **bold** markers only
  count: number;
  severity: 1 | 2 | 3;
  metric?: { label: string; value: number; unit?: string };
  receipts: Receipt[];        // <= 5, worst first
}
```

- gh: `GitHubStats.shame = { items: ShameItem[]; score; scoreLabel; wrongTally }`, as in the gh spec, plus `stat`/`source`.
- Claude: replace `shameCards` with `ClaudeStats.shame = { items: ShameItem[]; score: number; scoreLabel: string }`. Use the same score formula and labels as gh's `score.ts`, kept in a shared `analytics/shameScore.ts`.
- **Cross-source:** `Stats.shame?: CombinedShame` is computed in `analytics/merge.ts`:
  ```ts
  export interface CombinedShame {
    score: number; scoreLabel: string;              // over all items from all sources
    items: ShameItem[];                             // all sources, sorted severity desc, then count desc
    wrongTally: { total: number; github: number; claude: number;
                  breakdown: { label: string; count: number }[] }; // "PRs reverted", "admitted to Claude", ...
  }
  ```
  The Claude contribution to `wrongTally` is `selfCorrections.count + selfCorrections.youWereRight`.

## 3. Stats changes

```ts
StatsMeta.sources: { shell: boolean; claude: boolean; github: boolean }   // required
Stats.claude?: ClaudeStats
Stats.github?: GitHubStats
Stats.shame?: CombinedShame
```

`packages/web/src/api/types.ts` mirrors `packages/cli/src/analytics/models.ts` exactly.

## 4. Shared modules

- `packages/cli/src/util/dateRange.ts`: `resolveDateRange`, `isInRange` (from the Claude spec). `github/range.ts` builds gh's rolling-365-day default on top of it.
- `packages/cli/src/analytics/text/`, built by ONE agent:
  - `typos.ts`: curated `TYPOS` map (~200 entries, the union of both specs' lists), `findTypos(text)`, plus `findNearMissTypos(tokens, vocab)` for the Claude own-vocabulary approach.
  - `data/commonWords.ts`, `data/devWords.ts`.
  - `profanity.ts`: `PROFANITY`, `hasProfanity`, `maskProfanity`, `findSwears`.
  - `tone.ts`: `temperScore(text) -> {score, reasons, profanity, caps}` (Claude spec weights), `isConcession`, `isSelfCorrection`, `LGTM_RE`, `ACRONYMS`.
  - `commitMsg.ts`: from the gh spec.
  - `prose.ts`: `cleanProse` (from the Claude spec).
  - `sanitize.ts`: `sanitizeQuote(text, {max=140})`, a superset of the Claude `makeReceipt` steps and the gh steps.
- `aggregates/secrets.ts`: export `redactSecrets(text)`. `aggregateSecrets` behaviour stays the same.
- `util/html.ts` is NOT needed. The web app stops using `dangerouslySetInnerHTML`: highlights and summaries render `**bold**` through a tiny safe parser into React nodes.
- `analytics/merge.ts`: `mergeSourceStats(stats, { claude?, github? })` sets `stats.claude`, `stats.github`, `meta.sources` and `stats.shame`, and appends source highlights.

## 5. CLI flags (final)

```
[historyPath]               optional now
--no-shell                  skip shell history
--no-claude                 skip Claude Code transcripts
--claude-dir <path>         Claude config dir or projects dir
--no-gh                     skip GitHub
--gh-user <login>
--gh-max-calls <n>          default 60
--gh-deep
--gh-refresh
--no-gh-cache
--gh-redact-private
--gh-fixtures <dir>         hidden/dev
--no-quotes                 omit every Receipt.quote, all sources
```

- The `--anonymize-projects` flag is dropped.
- Date filters: shell and Claude default to all data. gh defaults to the rolling last 365 days. With `--year`/`--since`/`--until`, all three use the same range.
- Fatal only if every enabled source yields nothing. Run gh in parallel with the other sources.
- The server binds to `127.0.0.1`.
- The root `pnpm build` runs web then cli, sequentially.

## 6. Tests

- Use `tsx` as a devDependency of `packages/cli`, with `"test": "node --import tsx --test \"src/**/*.test.ts\""`. Tests sit next to the code they test, and the tsconfig excludes `src/**/*.test.ts` and `src/**/__fixtures__/**`.
- Fixtures live in `packages/cli/src/claude/__fixtures__/` and `packages/cli/src/github/__fixtures__/`.
- The root has `"test": "pnpm -r --if-present test"`.
