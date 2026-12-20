> Superseded by roast-contract.md.

# Spec: Claude Code transcript analysis for Terminal Wrapped

Repo facts this spec relies on:
- CLI is CommonJS TS (`tsconfig.base.json`: ES2020/CommonJS). There are no tests and no tsx. Node is v22.
- `calculateStats` (`packages/cli/src/analytics/index.ts`) only takes `CommandEvent[]`.
- In `packages/cli/src/cli.ts`, shell history is mandatory: a missing file throws, and 0 events returns early.
- `secrets.ts` keeps `SECRET_PATTERNS` and `redactCommand` private (not exported).

Two existing issues matter once prompts go into stats.json:
- **XSS risk:** `HighlightsSection.tsx` renders `highlight.description` with `dangerouslySetInnerHTML`. Highlights must never carry quotes, and any interpolated project names must be HTML-escaped.
- **LAN exposure:** `server.ts` calls `app.listen(port)`, which binds to all network interfaces, so stats.json (now holding prompts) would be readable from the local network. Change it to `app.listen(port, '127.0.0.1')`.

## 0. Schema as seen in the live sample (Claude Code 2.1.x), plus older formats to tolerate

Files:
- Main session: `<root>/projects/<encoded-cwd>/<sessionId>.jsonl`
- Subagent runs (newer layout): `<root>/projects/<encoded-cwd>/<sessionId>/subagents/agent-<id>.jsonl`, each with a matching `.meta.json` (`agentType`, `model`, …).
- The same session folder can hold other non-jsonl files (e.g. `ccr-tip.json`); ignore them.
- The encoded directory name is lossy (`/` and `.` both become `-`). Take the project path from the `cwd` field on entries; fall back to the directory name only if no entry has one.

Entry `type` values seen in the sample: `user`, `assistant`, `attachment`, `last-prompt`, `ai-title`, `queue-operation`, `tools-used`, `call-started`, `data-flow-records`, `api-request-route`, `atis-latch`. Older formats add `summary`, `system` (with `subtype`, e.g. `compact_boundary`) and `file-history-snapshot`. **Ignore every type except `user`, `assistant` and `system`.** Use `ai-title` only if you want session titles; that is not recommended for privacy.

Common fields: `uuid`, `parentUuid`, `sessionId`, `timestamp` (ISO UTC), `cwd`, `gitBranch`, `version`, `isSidechain`, `userType`, `entrypoint`. Newer `user` entries also have `origin: {kind: "human"}`, `promptSource`, `turnOrigin` and `permissionMode`. `isMeta: true` marks harness-injected user rows; in the sample these also carry `rowSource: "harness"`.

`message.content` is either a **string** or an **array** of blocks: `text`, `image`, `tool_use` (`id`, `name`, `input`), `tool_result` (`tool_use_id`, `content` as a string or a block array, `is_error`), or `thinking`. Tool-result rows also carry a top-level `toolUseResult`, which is either an object (e.g. Bash `{stdout, stderr, interrupted}`) or a string such as `"Error: ..."`.

**Assistant rows are split one content block per row.** The rows share `message.id`/`requestId` and repeat the same `message.usage`. Token totals must therefore be deduped by `message.id`, falling back to `requestId`, then `uuid`. For each key take the max of each usage field.

Usage fields: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`. The optional `output_tokens_details.thinking_tokens` can be ignored.

Model comes from `message.model`. Exclude `"<synthetic>"`, which marks rows with `isApiErrorMessage`. Some old versions have a `costUSD` on assistant rows; optionally sum it.

Older formats to tolerate:
- Resumed sessions copied earlier history into a new file, so the same `uuid` appears in several files. Dedupe globally by `uuid`.
- Old versions put sidechain rows inside the main file with `isSidechain: true`.
- Compact summaries appear as `isCompactSummary: true` rows or as text starting "This session is being continued from a previous conversation".

## 1. Discovery and parsing

### Module layout: `packages/cli/src/claude/`
```
claude/
  index.ts        loadClaudeStats(opts) -> Promise<ClaudeLoadResult>; re-exports types
  models.ts       internal normalized types (below)
  discovery.ts    resolveClaudeRoots(), listTranscriptFiles()
  reader.ts       readJsonlLines(path): AsyncGenerator<{lineNo, value}> + malformed counter
  normalize.ts    normalizeEntry(raw, fileCtx) -> ClaudeMessage | null (classification rules)
  sessions.ts     buildSessions(messages, range) -> ClaudeSession[], HumanPrompt[]
  text.ts         stripWrappers, cleanProse, normalizePrompt, wordTokens, isCodeish, truncate
  privacy.ts      makeReceipt(), redactText(), censorWord(), shortenPath()
  context.ts      ClaudeAnalysisContext type + builder
  aggregates/
    baseline.ts   totals, tokens, models, tools, projects, activity, prompt stats, longest session
    temper.ts
    corrections.ts  self-corrections + Claude groveling
    interrupts.ts   interruptions, rejections, rage-quits
    typos.ts        + data/typoMap.ts, data/commonWords.ts, data/devWords.ts
    projects.ts     abandoned / one-night stands
    politeness.ts
    retries.ts      rage-retries, "still broken"
    vague.ts        vague prompts, laziest prompt, yes-man
    lateNight.ts
    bankruptcy.ts   /compact, /clear, auto-compactions
  shameCards.ts   typed embarrassing blocks -> ranked ClaudeShameCard[]
  highlights.ts   generateClaudeHighlights(claude): Highlight[]
  roasts.ts       tiered copy tables, deterministic pick
```
Shared helpers outside `claude/`:
- `src/util/dateRange.ts`: `resolveDateRange({year,since,until}) -> {since?: Date; until?: Date}` and `isInRange(d, range)`. Move the logic out of `history/parser.ts#filterEventsByDate` and `analytics/index.ts#filterByDate`, keeping local-time year bounds, and make both call it.
- `src/analytics/aggregates/secrets.ts`: export `SECRET_PATTERNS` and add `export function redactSecrets(text: string): string`. It applies every redaction regex (the existing per-type map) globally, plus a generic `(\b[A-Z0-9_]*(KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD)[A-Z0-9_]*\s*[=:]\s*)\S+` → `$1[REDACTED]`, plus the existing long-string fallback.
- `src/util/html.ts`: `escapeHtml()`, used by every highlight generator.

### Discovery (`discovery.ts`)
```ts
export interface ClaudeRoot { dir: string; source: 'flag' | 'env' | 'default' }
export function resolveClaudeRoots(opts: { claudeDir?: string }): ClaudeRoot[]
export interface TranscriptFile { path: string; projectDir: string; isSubagent: boolean;
  parentSessionId?: string; mtimeMs: number; size: number }
export async function listTranscriptFiles(roots: ClaudeRoot[], range: DateRange): Promise<{files: TranscriptFile[]; skippedByMtime: number}>
```
Root resolution:
- Use `--claude-dir` if given. Otherwise use every comma-separated entry of `$CLAUDE_CONFIG_DIR`, plus `~/.claude` and `~/.config/claude` (only the ones that exist), deduped by realpath.
- A root may be the config dir (it contains `projects/`) or the `projects` dir itself. Detect which.

File listing:
- Glob `projects/*/*.jsonl`, plus `projects/*/*/subagents/*.jsonl` marked `isSubagent`, with `parentSessionId` taken from the folder name.
- Use `fs.promises.readdir` with `withFileTypes`; don't add a glob dependency.
- Skip files whose `mtimeMs < range.since`: they cannot contain in-range rows.
- Catch EACCES/ENOENT per file and count them, without throwing.

### Reader (`reader.ts`)
- Read lines with `readline.createInterface({ input: createReadStream(p, {encoding:'utf8'}), crlfDelay: Infinity })`.
- Skip blank lines. Lines over 8 MB count as malformed without being parsed (some lines hold huge tool output).
- Wrap `JSON.parse` in try/catch and count malformed lines. Skip values that are not objects.
- Process files through a small promise pool (concurrency 6).
- Normalize as you stream and drop raw objects immediately. Never keep tool-result content.

### Normalized model (`models.ts`)
```ts
export type ClaudeMessageKind = 'human_prompt' | 'slash_command' | 'bash_input' | 'interrupt'
  | 'tool_result' | 'meta' | 'assistant' | 'compaction';
export interface ClaudeUsage { input: number; output: number; cacheCreation: number; cacheRead: number }
export interface ClaudeMessage {
  uuid: string;                 // or `${path}:${lineNo}` if missing
  sessionId: string;            // entry.sessionId ?? parentSessionId ?? file basename
  kind: ClaudeMessageKind;
  timestamp: Date;              // rows without a valid timestamp are dropped
  cwd?: string;
  project: string;              // basename(cwd) || decoded projectDir tail
  isSidechain: boolean;         // entry.isSidechain || file.isSubagent
  version?: string;
  text?: string;                // human_prompt only: wrapper-stripped, <= 4000 chars
  source?: 'typed' | 'rejection_feedback';
  hasImage?: boolean;
  slashCommand?: string;        // e.g. "/clear"
  messageKey?: string;          // assistant dedupe key
  model?: string;
  usage?: ClaudeUsage;
  toolUses?: { id: string; name: string; bashBase?: string }[];
  grovel?: { absolutelyRight: boolean; apology: boolean; goodCatch: boolean }; // from assistant text blocks only; text is NOT retained
  toolResults?: { toolUseId: string; isError: boolean; rejected: boolean; interrupted: boolean }[];
}
export interface HumanPrompt {
  uuid: string; sessionId: string; project: string; timestamp: Date;
  text: string; normalized: string; words: number; chars: number; hasImage: boolean;
  source: 'typed' | 'rejection_feedback';
  turn: { outputTokens: number; toolCalls: number }; // main-chain effort until next human prompt
}
export interface ClaudeSession {
  sessionId: string; project: string; cwd?: string;
  start: Date; end: Date; activeMinutes: number; // sum of gaps < 30 min
  messages: ClaudeMessage[]; // in-range, deduped, sorted
  prompts: HumanPrompt[];
  interrupts: number; endedOnInterrupt: boolean;
}
```

### Classifying `type:"user"` rows (`normalize.ts`), first match wins
1. Any `tool_result` block → `tool_result`. Keep only `{toolUseId, isError, rejected, interrupted}`.
   - `rejected` is true when `is_error` and the text content (string or joined text blocks) matches `/^The user doesn't want to (proceed with this tool use|take this action)|tool use was rejected/i`, or `toolUseResult` is a string matching `/User rejected tool use|doesn't want to proceed/i`.
   - If the rejection text contains `the user said:\n`, emit an extra `human_prompt` with `source:'rejection_feedback'` and text equal to what follows. This is human-typed and is often angry.
   - `interrupted = toolUseResult?.interrupted === true`.
2. `isSidechain` or `file.isSubagent` → `meta`. Prompts there are written by the parent agent, not the human. Still record tool results.
3. `isMeta === true`, `isCompactSummary === true` or `isVisibleInTranscriptOnly === true` → `meta`.
4. `origin` present and `origin.kind !== 'human'` → `meta`.
5. Extract the text: a string, or text blocks joined with `\n`. Set `hasImage` if there is any `image` block. Remove every `<system-reminder>…</system-reminder>` span.
6. Trimmed text starts with `[Request interrupted by user` (covers both the plain and "for tool use" variants) → `interrupt`.
7. Contains `<command-name>` → `slash_command`, name from `<command-name>(.*?)</command-name>`. Ignore `<command-args>`.
8. Starts with `<bash-input>` → `bash_input`.
9. Contains `<local-command-stdout|<local-command-stderr|<local-command-caveat|<bash-stdout|<bash-stderr|<user-memory-input|<task-notification|<command-message`, or starts with `Caveat: The messages below were generated` or `This session is being continued from a previous conversation` → `meta`. Also treat as `meta` any text that is just one leading `<tag …>` wrapper spanning the whole message: regex `^<([a-z][\w-]*)[^>]*>[\s\S]*</\1>$`.
10. Empty after stripping → `meta`. Otherwise → `human_prompt`.

`type:"assistant"` rows:
- `messageKey`, `model` (unless `<synthetic>`) and `usage`.
- `toolUses` come from `tool_use` blocks. `bashBase` is the first token of `input.command` after skipping leading `VAR=val` and `sudo`. Never store the full input.
- `grovel` flags are tested on `text` blocks only, never on `thinking`:
  - `absolutelyRight`: `/you('|’)?re absolutely right/i`
  - `apology`: `/\b(I apologi[sz]e|my apologies|sorry (about|for) (that|the confusion))\b/i`
  - `goodCatch`: `/\b(good|great|nice) catch\b/i`

`type:"system"` rows with `subtype === 'compact_boundary'` → `compaction`. All other row types return `null`.

### Sessions (`sessions.ts`)
- Dedupe globally by `uuid` (first wins), drop out-of-range rows with `isInRange(timestamp)`, group by `sessionId` and sort by time.
- Subagent rows join their parent session; they count toward tokens and tools but never toward prompts.
- Drop sessions with no in-range rows.
- Compute `HumanPrompt.turn` by walking main-chain messages after each prompt until the next prompt. Sum `output` over unique `messageKey`s and count `toolUses`.
- `endedOnInterrupt` is true when the last `interrupt`, `rejected` result or `human_prompt` in the session is an interrupt or rejection.

## 2. Stats interfaces

Add to `packages/cli/src/analytics/models.ts`, and mirror field-for-field in `packages/web/src/api/types.ts`.

```ts
/** Shared with the gh source; coordinate naming with the gh planner. */
export interface Receipt {
  quote?: string;      // redacted, <=140 chars; absent when --no-quotes
  at: string;          // ISO timestamp
  where: string;       // project basename (or repo for gh)
  detail?: string;     // "x4 in 3 min", "Bash: rm", "-> 48,210 tokens"
}

export interface StatsSources { shell: boolean; claude: boolean; github?: boolean }
// StatsMeta gains: sources?: StatsSources
// Stats gains:     claude?: ClaudeStats

export interface ClaudeProject {
  name: string; sessions: number; prompts: number; tokens: number;
  firstActive: string; lastActive: string; // YYYY-MM-DD
}

export interface ClaudeStats {
  meta: {
    filesScanned: number; sessions: number; malformedLines: number;
    dateRange: { start?: string; end?: string };
    quotesIncluded: boolean;
    versions: string[];               // top 3 Claude Code versions seen
  };
  totals: {
    sessions: number; prompts: number; words: number; projects: number;
    activeDays: number; activeHours: number;  // sum of session activeMinutes / 60, 1 dp
    toolCalls: number; subagentRuns: number; assistantMessages: number;
  };
  tokens: {
    input: number; output: number; cacheCreation: number; cacheRead: number; total: number;
    warAndPeace: number;  // total / 780_000, 1 dp
    reportedCostUsd?: number; // only if costUSD present in data
  };
  models: { id: string; name: string; messages: number; outputTokens: number; share: number }[];
  topTools: { name: string; count: number }[];            // top 10; mcp__srv__tool -> "srv:tool"
  claudeTopShellCommands: { name: string; count: number }[]; // Bash tool base cmds, top 10
  topProjects: ClaudeProject[];                           // top 8 by prompts
  activityByDay: DayActivity[];                           // prompts per local day
  activityByHour: HourActivity[];                         // 24 entries, local hour
  busiestDay: { date: string; prompts: number } | null;
  peakHour: number | null;
  longestSession: { project: string; start: string; activeMinutes: number;
                    wallMinutes: number; prompts: number; toolCalls: number } | null;
  lateNightSessions: number;                              // sessions with a prompt 00:00-04:59
  prompts: {
    avgChars: number; medianChars: number; avgWords: number; longestChars: number;
    shortest: { text: string; count: number }[];          // <=3 words, top 5 by count
    mostRepeated: { text: string; count: number } | null; // count>=3, >=2 words, excluding vague/ack set
    slashCommands: { name: string; count: number }[];     // top 8
    imagesPasted: number; bashModeCommands: number; wallsOfText: number; // >1500 chars
  };
  embarrassing: ClaudeEmbarrassing;
  shameCards: ClaudeShameCard[];                          // ranked, UI-ready
}

export interface ClaudeEmbarrassing {
  temper: { heatedPrompts: number; profanity: number; capsLockPrompts: number;
            topSwears: { word: string; count: number }[];  // censored "f**k"
            worstDay: { date: string; count: number } | null;
            angriest: Receipt | null; receipts: Receipt[] };
  selfCorrections: { count: number; youWereRight: number; receipts: Receipt[] };
  groveling: { absolutelyRight: number; apologies: number; goodCatch: number;
               receipts: Receipt[] };  // the human prompt that preceded "absolutely right"
  interruptions: { count: number; sessionsAffected: number;
                   maxInSession: { count: number; where: string; at: string } | null;
                   rageQuits: number; receipts: Receipt[] }; // next prompt within 5 min of an interrupt
  rejections: { count: number; byTool: { name: string; count: number }[];
                topRejectedCommands: { name: string; count: number }[]; receipts: Receipt[] };
  typos: { total: number; unique: number; per1kWords: number;
           top: { typo: string; correction: string; count: number }[];
           doubledWords: number; worstPrompt: Receipt | null };
  abandonedProjects: { thresholdDays: number; referenceDate: string;
           projects: { name: string; lastActive: string; daysSince: number; sessions: number; prompts: number }[];
           oneNightStands: number };
  politeness: { please: number; thanks: number; sorryToClaude: number;
                politePrompts: number; rate: number; verdict: string };
  rageRetries: { count: number; longestStreak: number; stillBroken: number; receipts: Receipt[] };
  lateNight: { prompts: number; sessions: number; latest: Receipt | null }; // 02:00-04:59
  vague: { count: number; top: { text: string; count: number }[];
           laziest: Receipt | null };  // detail "2 words -> 48,210 tokens, 37 tool calls"
  yesMan: { count: number; top: { text: string; count: number }[] };
  contextBankruptcy: { compactions: number; clears: number };
}

export type ClaudeShameId = 'temper'|'selfCorrections'|'groveling'|'interruptions'|'rejections'
  |'typos'|'abandonedProjects'|'politeness'|'rageRetries'|'lateNight'|'vague'|'yesMan'|'contextBankruptcy';
export interface ClaudeShameCard {
  id: ClaudeShameId; title: string; stat: string;  // "37 meltdowns"
  roast: string;            // plain text, no markdown/HTML
  severity: 1 | 2 | 3;      // used for ordering/styling
  receipts: Receipt[];      // <=3
}
```

### Detector contract (one file each, independently buildable)
```ts
export interface ClaudeAnalysisContext {
  sessions: ClaudeSession[]; prompts: HumanPrompt[];  // prompts sorted by time
  referenceDate: Date;       // newest in-range timestamp (deterministic, never Date.now())
  quotes: boolean;
  receipt(p: { text?: string; at: Date; where: string; detail?: string }): Receipt;
}
// each aggregates/*.ts: export function detectX(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['x']
```

### Shared text helpers (`text.ts`)
- `cleanProse(text)` removes: fenced code blocks; inline backticks; URLs; emails; path-like tokens (containing `/` or `\`, or starting with `~` or `./`); `file.ext` tokens; `@mentions`; `#123`; lines that look like logs (leading 4+ spaces or a tab; starting with `at `, `>`, `$ `, `Error`, `Traceback`, `File "`; or matching a timestamp regex); and anything past 1500 chars.
- `normalizePrompt` lowercases, collapses whitespace, strips trailing `.!?` and quotes.
- `VAGUE` and `ACK` sets are exported here.

### Baseline stats
Straightforward aggregation over the context. Rules:
- Models: display name = strip `claude-` and the trailing `-YYYYMMDD`, title-case the family, join version digits with `.` (handles both `claude-3-5-sonnet-…` and `claude-sonnet-4-5-…`).
- `share` = messages / total.
- Hours and days use local time, matching `timeseries.ts`.

### Detectors: heuristics, thresholds, example output
All detectors run on `cleanProse(prompt.text)` unless stated otherwise. Receipts are capped at 3, picking the most extreme first.

1. **temper** (score per prompt; "heated" when score >= 2)
   - Profanity: word-boundary list with +2 per hit, max +4. List: `fuck\w*, shit\w*, bullshit, damn\w*, dammit, goddamn\w*, crap, wtf, wth, ffs, omfg, jfc, stfu, piss\w*, bastard, asshole`.
   - Insults: `stupid, idiot\w*, dumb, useless, garbage, trash, moron` at +1 each.
   - Caps: at least 12 letters, at least 70% uppercase, and at least 2 all-caps words of 3+ letters that are not in the acronym allowlist (`API JSON URL CSS HTML PR CI CD SQL AWS GCP README TODO ENV HTTP HTTPS CLI UI UX ID NPM TS JS YAML XML SSH DNS JWT OK`) → +2, and count it in `capsLockPrompts`.
   - Punctuation: `/!{2,}|\?{3,}|[?!]{3,}/` → +1.
   - Phrases (+1 each, max +2):
     - `no,? no`, `why would you`, `why did you`, `what are you doing`, `i (already )?told you`, `i said`, `for the (last|second|third|\w+th) time`, `how many times`, `are you (kidding|serious)`, `seriously\?`, `come on`, `you (broke|deleted|ruined|ignored|forgot)`, `(that'?s )?not what i (asked|said|wanted)`, `did you even`, `read the (error|code|file|docs)`
     - plus `^stop\b`, or `STOP` in caps.
   - Output example: `{heatedPrompts: 37, profanity: 52, topSwears:[{word:"f**k",count:31}], angriest:{quote:"WHY WOULD YOU DELETE THE MIGRATIONS?!", at, where:"api-server"}}`.
   - Censor swears in quotes too, using `censorWord`.
2. **selfCorrections**
   - Start-of-prompt regex: `/^(sorry|oops|whoops|my bad|my mistake|nvm|never ?mind|scratch that|disregard|ignore (that|my last|what i said)|wait,? (no|actually)|actually,? (i meant|no|ignore|scratch|wait)|i meant\b|correction:|typo\b)/i`.
   - Anywhere: `/\b(my bad|my fault|i was wrong|turns out i|i forgot to|that was me)\b/i`.
   - `youWereRight` counts `/\byou('|’)?re right\b|\byou were right\b/i` typed by the user.
   - Example: "You admitted being wrong 14 times. 'nvm I was on the wrong branch' (dotfiles, Feb 9)".
3. **groveling**
   - Count assistant `grovel` flags, one per unique `messageKey`.
   - Receipts are the human prompt immediately before each `absolutelyRight` message.
   - Example: "Claude said 'You're absolutely right!' 212 times. You said: 'that's not how async works'".
4. **interruptions**
   - `count` = `interrupt` messages.
   - `maxInSession` = the session with the most interrupts.
   - `rageQuits` = sessions with `endedOnInterrupt`.
   - Receipts are the first human prompt within 5 min after an interrupt, with `detail: "after interrupting Bash"`. The interrupted tool is the last `toolUses` before the interrupt.
5. **rejections**
   - Rejected results joined to `toolUseId → name`, using a per-file map built from assistant `toolUses`.
   - `topRejectedCommands` takes `bashBase` from Bash rejections.
   - Receipts come from `rejection_feedback` prompts.
   - Example: "You told Claude 'no' 41 times. Most denied: Bash (29). Favorite veto: rm".
6. **typos** (no npm dependency)
   - (a) **Curated map** in `data/typoMap.ts`, about 200 entries of English and dev typos (teh, recieve, seperate, definately, occured, wierd, adn, taht, waht, hte, jsut, becuase, becasue, fucntion, funciton, functino, retrun, lenght, widht, heigth, pyhton, javscript, improt, udpate, delte, stirng, cosnt, flase, ture, reponse, sucess, succesful, accross, adress, enviroment, enviornment, dependancy, dependecy, paramter, arguement, commited, untill, wich, whcih, thier, recomend, refrence, exmaple, compnent, componet, databse, defualt, directroy, erorr, chnage, cahnge, mesage, porject, projcet, rpeo, settigns, srever, tempalte, thign, tihs, yuo, yoru, cna, …). Words of 2+ letters can match here.
   - (b) **Own-vocabulary near-misses.**
     - Token rules: lowercase tokens matching `^[a-z]{4,}$` from `cleanProse`. Skip tokens that were camelCase, snake_case or ALLCAPS in the original, and capitalized words mid-sentence (proper nouns).
     - A candidate has frequency <= 2, is not in `data/commonWords.ts` (about 5k most common English words, about 40 KB as one string split at load) and is not in `data/devWords.ts` (about 300 terms: repo, config, async, impl, refactor, kubectl, …).
     - It is flagged if some vocabulary word w with frequency >= 5 (or in commonWords), length >= 5, the same first letter, is at Damerau-Levenshtein distance 1. Use an O(n·m) DP bounded at 1, bucketing the vocabulary by first letter and length ±1.
     - Correction = w.
   - Doubled words: `/\b(\w{2,})\s+\1\b/i`, excluding `that that`, `had had`, `very very`.
   - `per1kWords` = total / words × 1000.
   - `worstPrompt` = the prompt with the most typos.
   - Example: `top:[{typo:"fucntion",correction:"function",count:9}]`.
7. **abandonedProjects**
   - Per project (grouped by cwd, displayed by basename and disambiguated with the parent folder on collisions): `lastActive`.
   - Abandoned if `referenceDate - lastActive >= 60` days (`thresholdDays: 60`) and (sessions >= 2 or prompts >= 5). Sort by prompts descending, max 5.
   - `oneNightStands` = projects with exactly 1 session and <= 3 prompts.
   - Example: "You ghosted side-project-v2 143 days ago after 22 sessions."
8. **politeness**
   - please: `\b(please|pls|plz)\b`; thanks: `\b(thanks|thank you|thx|ty|cheers|appreciate it)\b`; sorryToClaude: `^sorry\b|\bsorry,? claude\b`.
   - `rate` = politePrompts / prompts.
   - Verdict tiers: >= 0.25 "Robot Whisperer"; >= 0.08 "Courteous"; >= 0.02 "Transactional"; < 0.02 "First Against the Wall When the Robots Rise".
9. **rageRetries**
   - Consecutive prompts in the same session within 10 min where the earlier normalized prompt is >= 8 chars, is not VAGUE/ACK, and the pair is identical or has a Levenshtein ratio >= 0.9 on the first 200 chars.
   - Streaks are chained. Receipt detail: `"x4 in 6 min"`.
   - `stillBroken` counts `/\b(still|same) (broken|error|issue|problem|bug|failing|not working)|still (doesn'?t|does not|isn'?t) work/i`.
10. **lateNight**
    - Prompts with local hour 2–4. `sessions` = sessions containing one.
    - `latest` is the prompt with the latest local time before 05:00. The receipt has no quote; detail is "4:47 AM".
11. **vague**
    - VAGUE set (normalized, exact): `fix it, fix, fix this, fix that, continue, go, go on, keep going, do it, try again, again, still broken, doesn't work, it doesn't work, not working, broken, same error, why, ?, help, make it work, what, huh, hmm, ...`.
    - `laziest` = the prompt with <= 5 words that has the max `turn.outputTokens`, requiring >= 5,000 tokens.
    - Example detail: "'fix it' (2 words) -> 48,210 tokens, 37 tool calls".
12. **yesMan**: ACK set `yes, y, yep, yeah, ok, okay, k, sure, go ahead, do it, lgtm, ship it, sounds good, approved, proceed, 1`. This pairs with gh's "PRs you didn't read".
13. **contextBankruptcy**
    - `compactions` = `compaction` messages plus `/compact` slash commands.
    - `clears` = `/clear` slash commands.

`shameCards.ts` maps each non-zero block to a card:
- `severity` comes from count tiers.
- `title`/`roast` come from `roasts.ts`, picked deterministically by `count % variants.length`.
- Cards are sorted by severity, then count. Blocks with count 0 are omitted, except politeness when the rate is < 0.02 (zero politeness is itself the shame).

## 3. Privacy
- Everything stays local; no network.
- `makeReceipt` builds a quote in this order:
  1. `redactSecrets`
  2. strip code fences and backticks
  3. replace `/(home|Users)/<name>/` with `~/`
  4. mask emails as `[email]`
  5. censor profanity
  6. collapse whitespace
  7. truncate to 140 chars + `…`
- Never emit: tool outputs, tool inputs (except the tool name and Bash base command), file contents, assistant text, thinking, session titles, or full paths. Projects are shown as basenames only.
- `--no-quotes` omits `quote` everywhere. `prompts.shortest`, `mostRepeated`, `vague.top` and `yesMan.top` are then filtered to VAGUE/ACK canonical phrases only. Typo words stay, since they are single words.
- Optional `--anonymize-projects` maps names to `project-1…n`.
- Highlights never contain quotes. Interpolated names go through `escapeHtml`.
- Bind the server to `127.0.0.1` (see the top of this spec).

## 4. Highlights (`claude/highlights.ts`)
`generateClaudeHighlights(c: ClaudeStats): Highlight[]` uses `**bold**` only. New `iconKey`s: `robot`, `rage`, `typo`, `ghost`, `interrupt`, `grovel`, `prayer`, `moon`. Add them to `iconMap` in `HighlightsSection.tsx`.

| id | Condition | Example description |
|---|---|---|
| `claude-tokens` | sessions > 0 | You burned through **2.4M tokens** with Claude, about **3.1 War and Peaces** |
| `claude-absolutely-right` | absolutelyRight >= 5 | Claude told you **"You're absolutely right"** 212 times. At least someone thinks so. |
| `claude-temper` | heated >= 3; tiers 3 / 10 / 30 → "Mild Irritation" / "Keyboard Warrior" / "Anger Management Candidate" | **37** meltdowns. Your favorite word: **f\*\*k**. |
| `claude-trigger-finger` | interruptions >= 10 | Interrupted Claude **88** times. Let it finish a sentence. |
| `claude-typos` | typos >= 10 | You typed **fucntion** 9 times. Claude knew what you meant. |
| `claude-graveyard` | abandoned >= 1 | **3** projects ghosted, RIP **side-project-v2**. |
| `claude-politeness` | rate >= 0.2, or rate < 0.02 with prompts >= 50 | Robot Whisperer, or First Against the Wall |
| `claude-3am` | lateNight.prompts >= 5 | **19** prompts between 2 and 5 AM. |
| `claude-rage-retry` | count >= 3 | Same prompt, again, louder: **12** times. |
| `claude-delegation` | laziest exists | **2 words** → **48,210 tokens**. Maximum delegation. |
| `claude-rubber-stamp` | yesMan >= 50 | You said "yes" without reading **143** times. |

## 5. CLI integration
- **`src/index.ts`** adds these flags:
  - `--claude-dir <path>`
  - `--no-claude` (commander exposes it as `options.claude`, default true)
  - `--no-shell`: skip shell history
  - `--no-quotes`: shared with gh
  - optional `--anonymize-projects`

  Update the description: `historyPath` is optional. `--limit` applies to shell only.
- **`CLIOptions`** gains `claude: boolean; claudeDir?: string; shell: boolean; quotes: boolean`.
- **Flow in `cli.ts`:**
  1. `dateFilters = parseDateFilters(options)`.
  2. **Shell** (if `options.shell`):
     - If an explicit path is given and missing, throw `HistoryFileNotFoundError` as today.
     - If auto-detect fails or the file is missing, set `shellEvents = []` and keep the error for later.
     - Wrap in try/catch: a shell failure alone doesn't abort.
  3. **Claude** (if `options.claude`): `const {stats: claude, filesScanned} = await loadClaudeStats({ claudeDir, range, quotes, logger })`. It returns `stats: undefined` when no roots, files or prompts are found. Catch any error → `logger.warn`, continue.
  4. If no shell events, no `claude` and no gh: rethrow the saved shell error, or print the current "No commands found" message and return.
  5. `stats = calculateStats(shellEvents, dateFilters)`. Check that the aggregates tolerate `[]`; a quick check suggests they do.
  6. `stats = mergeSourceStats(stats, { claude })`, a new function in `src/analytics/merge.ts`. It sets `stats.claude`, `meta.sources`, and appends `generateClaudeHighlights`. The gh work adds `github` to the same function, so there is one merge point.
  7. The rest is unchanged (`--json` or serve).
- **Logging:**
  - `log`: "Reading Claude Code transcripts from ~/.claude/projects (412 sessions, 38 projects)".
  - `verbose`: roots, files scanned/skipped by mtime, malformed lines, permission errors, elapsed ms.
  - `warn` when `--claude-dir` is given but invalid.
  - If shell is missing but Claude was found: "No shell history found; showing Claude stats only."
- **Web requirements** (for the UI agent): treat `claude` as optional. When `meta.totalCommands === 0`, hide the shell sections and make sure HeroSummary handles a null `topCommand`. Render receipts as text nodes, never with innerHTML.

## 6. Tests and fixtures
- **Runner:** add `"test": "tsc -p tsconfig.json && TZ=UTC node --test test/"` to `packages/cli/package.json`, and a root `"test": "pnpm --filter terminal-wrapped test"`.
- **Test files:** `packages/cli/test/*.test.cjs`, using `node:test` and `node:assert/strict` and requiring `../dist/...`. No new dependencies.
- **Fixture root** `packages/cli/test/fixtures/claude/projects/`:
  - `-tmp-alpha/11111111-….jsonl` (cwd `/tmp/alpha`, dates 2025-06-01..2025-06-03) contains:
    - 1 normal prompt
    - 2 identical prompts 3 min apart (rage retry)
    - an "fix it" prompt followed by 3 assistant rows sharing one `message.id`, `usage.output_tokens: 6000` each (should total 6000, not 18000), and 2 `tool_use` (Bash `rm -rf x`, Edit)
    - a rejected tool_result (Bash) with `the user said:\nno wtf stop`
    - `[Request interrupted by user for tool use]`
    - an ALL-CAPS profane prompt at 03:12Z
    - an assistant text "You're absolutely right!"
    - "sorry I meant the other file"
    - a prompt with "teh fucntion"
    - "please" and "thanks" prompts
    - an `isMeta` system-reminder row
    - `<command-name>/clear</command-name>`
    - `<local-command-stdout>`
    - a `<bash-input>`
    - an image+text prompt
    - one malformed line
    - one `"model":"<synthetic>"` row
    - one `type:"summary"` row
    - one `ai-title` row
  - `-tmp-alpha/11111111-…/subagents/agent-x.jsonl`: `isSidechain` user string (must not count as a prompt) plus 1 assistant row with tokens (should count).
  - `-tmp-beta/2222….jsonl` (cwd `/tmp/beta`): 3 sessions' worth of prompts dated 2025-01-10 (abandoned, more than 60 days before the alpha data).
  - `-tmp-alpha/3333….jsonl`: a resumed copy repeating 2 uuids from file 1 (deduped).
  - `-tmp-gamma/4444….jsonl`: data from 2024 only, to test `--year 2025` exclusion and the mtime skip (set mtime with `fs.utimesSync` in test setup).
- **Assertions:** one test per detector with exact counts, plus:
  - `normalize` classification table tests
  - the token dedupe
  - `--no-quotes` strips `quote`
  - no fixture secret (e.g. an `ghp_…` token placed in a prompt) appears in the JSON output (grep the serialized stats)
  - malformed count === 1
- **Smoke test:** `pnpm build:cli && node packages/cli/bin/terminal-wrapped --no-shell --claude-dir packages/cli/test/fixtures/claude --json /tmp/claude.json && jq '.claude.embarrassing' /tmp/claude.json`. Then run the same against the real `~/.claude` to check how heavy the output is and whether there are false positives.

## 7. Parallel task breakdown

**Interfaces first.** Task A blocks the others; its interface changes are small.

| # | Task | Files | Depends on |
|---|---|---|---|
| A | Types and contracts | `analytics/models.ts` (Receipt, StatsSources, ClaudeStats…, `Stats.claude?`, `meta.sources?`); `claude/models.ts`; `claude/context.ts`; mirror in `web/src/api/types.ts` | — |
| B | Discovery + reader + normalize + sessions | `claude/discovery.ts`, `reader.ts`, `normalize.ts`, `sessions.ts`, `text.ts` (cleanProse, normalizePrompt, VAGUE/ACK) | A |
| C | Privacy and shared utils | `util/dateRange.ts` (+ refactor `history/parser.ts` and `analytics/index.ts` to use it); export `redactSecrets` in `aggregates/secrets.ts`; `util/html.ts`; `claude/privacy.ts` | A |
| D | Baseline aggregate | `claude/aggregates/baseline.ts` | A (fake ctx in tests) |
| E | Emotional detectors | `temper.ts`, `corrections.ts`, `politeness.ts`, `retries.ts`, `vague.ts`, `lateNight.ts` | A |
| F | Typos | `typos.ts`, `data/typoMap.ts`, `data/commonWords.ts`, `data/devWords.ts` | A |
| G | Behavioral detectors | `interrupts.ts`, `projects.ts`, `bankruptcy.ts` | A |
| H | Assembly + copy | `claude/index.ts` (loadClaudeStats: roots → files → normalize → sessions → ctx → detectors → shameCards), `shameCards.ts`, `roasts.ts`, `highlights.ts` | B–G |
| I | CLI wiring | `index.ts` flags, `cli.ts` flow, `analytics/merge.ts`, `server.ts` bind to 127.0.0.1, README flags section | A, C (H for e2e) |
| J | Tests + fixtures | `test/fixtures/claude/**`, `test/*.test.cjs`, package.json scripts | A; finish after H |
| K | Web (via the UI agent) | `HighlightsSection` iconMap, Claude sections/cards, null-safe shell sections | A |

D through G only need `ClaudeAnalysisContext` and can be built with hand-made contexts. B owns producing that context faithfully.

**Coordinate with the gh planner on:** `Receipt`, `StatsSources`, `--no-quotes`, `mergeSourceStats`, and making shell optional, so `cli.ts` and `analytics/models.ts` are edited in one shape.

### Critical Files for Implementation
- /home/user/terminal-wrapped/packages/cli/src/analytics/models.ts
- /home/user/terminal-wrapped/packages/cli/src/cli.ts
- /home/user/terminal-wrapped/packages/cli/src/analytics/aggregates/secrets.ts
- /home/user/terminal-wrapped/packages/cli/src/history/parser.ts
- /home/user/terminal-wrapped/packages/web/src/api/types.ts
- /home/user/terminal-wrapped/packages/web/src/components/summary/HighlightsSection.tsx
- /home/user/terminal-wrapped/packages/cli/src/server/server.ts
