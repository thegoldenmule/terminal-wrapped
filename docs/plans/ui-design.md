> Superseded by roast-contract.md.

# UI design: Terminal Wrapped, three sources, one story

Scope: `packages/web` only. Types come from `docs/plans/shared-contract.md` (which wins), `claude-spec.md` §2 and `gh-spec.md` §2.2. Mock data: `docs/plans/mock-stats.sample.json`.

---

## 0. Key decisions

1. **Keep scrolling. Don't build a story mode.** The page is a scroll of chapters, each made of `Section`s, built from the existing `Section`/`AnimatedSection`/`Nav` pieces. Why:
   - Receipts expand, and the finale links back into chapter cards. Both need a persistent DOM with deep links (`#shame-github-rubber-stamp`), which a tap-through story can't provide.
   - Any source can be missing. With chapters, a missing source just isn't rendered; a fixed slide deck would show holes.
   - Keyboard, screen-reader and reduced-motion support stay simple.
   - Wrapped-style pacing comes from **chapter title cards** (half-viewport headers with one big counted-up number) and a finale. We don't need slides for that.
2. **Story order:** Intro (hero) → Shell → Claude → GitHub → Hall of Shame (finale) → Share card. Chapters are numbered by what is present.
3. **One shame primitive everywhere.** Every embarrassing thing, from any source, renders through `ShameCard`, which owns severity, receipts, expansion and anchors. Bespoke visuals sit *inside* a ShameCard (`variant="feature"`) when an item exists, and inside a neutral `Panel` when it doesn't.
4. **The finale does not repeat the cards.** It shows the combined meter, the wrong tally, cross-source callouts, and a ranked list of `ShameRow` links that jump to, expand and flash the card inside its chapter.
5. **Single-source runs look like today's app.** With only one chapter there are no chapter headers and the nav lists that chapter's sections. A shell-only run is the current page plus a Share card.
6. **No HTML injection anywhere.** `RichText` parses `**bold**` into React nodes. Quotes are text nodes, and masked swears become a visual "bleep".
7. **No external requests.** Never render `github.meta.avatarUrl`; use a monogram instead. Links go out only when the user clicks them.

---

## 1. Narrative and information architecture

### 1.1 Page order (multi-source)

```
┌ Nav: Terminal Wrapped   Intro · Shell · Claude · GitHub · Shame · Share ┐
│                                                                          │
│ #hero  INTRO                                                             │
│   Your Terminal Wrapped              (existing gradient h1)              │
│   2026 · shell · Claude Code · GitHub                                    │
│   [>_ Shell 12,847 cmds] [✳ Claude 1.47B tokens] [⑂ GitHub 1,302 contrib]│  ← SourceBadge row
│   ┌tile┐ ┌tile┐ ┌tile┐   one MetricCard per present source               │
│   Shame score 92 · Legendary Disaster  ↓ see the receipts  (→ #shame)    │
│                                                                          │
│ #chapter-shell   ChapterHeader (Ch.1) + existing sections unchanged:     │
│   #commands #flags #activity #categories #secrets #highlights(shell)     │
│                                                                          │
│ #chapter-claude  ChapterHeader (Ch.2)                                    │
│   #claude-overview → #claude-tools → #claude-rhythm →                    │
│   #claude-relationship → #claude-typos → #claude-graveyard →            │
│   #claude-shame                                                          │
│                                                                          │
│ #chapter-github  ChapterHeader (Ch.3) [+ GitHubDataNotice]               │
│   #gh-overview → #gh-prs → #gh-commits → #gh-graveyard → #gh-shame       │
│                                                                          │
│ #shame   FINALE: The Hall of Shame                                       │
│   ShameMeter(combined) + mini meters per source                          │
│   WrongTally                                                             │
│   CrossSourceCallouts (≤3)                                               │
│   Top Offenses: ShameRow ×10 → "Show full docket (21 more)"             │
│                                                                          │
│ #share   ShareCard (1200×630 ratio) + [Copy as text]                     │
│ footer: Generated locally by Terminal Wrapped v0.1.0 ·                   │
│         Your stats never left this machine.                              │
└──────────────────────────────────────────────────────────────────────────┘
```

Inside a chapter, sections go from **stats to roast**: neutral numbers first, then behaviour, then the rap sheet. The bespoke visuals carry the jokes, and the chapter's "Other Offenses" grid catches the remaining items.

### 1.2 Chapter header (title card)

```
                    ──  >_  CHAPTER 2 · CLAUDE CODE  ──          eyebrow, {source}-300, tracking-[0.3em]
                          You and Claude                         h2 text-5xl md:text-7xl font-black, source gradient
     412 sessions, 5,238 prompts, and a complicated relationship.  text-lg text-slate-400
                              1.47B                              CountUp text-6xl md:text-8xl, {source} + glow
                           tokens burned                         text-sm uppercase tracking-wider text-slate-400
   ┌🤖 You burned through **1.47B tokens**…┐ ┌🙇 …┐ ┌😤 …┐         ≤3 headline chips (that source's highlights)
```
`min-h-[50vh] flex flex-col justify-center items-center text-center`. On `lg`, a left rail marks the chapter: `absolute -left-6 top-0 bottom-0 w-px bg-gradient-to-b from-{source}/60 to-transparent`.

### 1.3 Nav (`lib/nav.ts → buildNavItems`)

- **Multi-chapter (≥2 chapters):** `Intro(#hero)`, then one item per present chapter (`#chapter-shell` "Shell", `#chapter-claude` "Claude", `#chapter-github` "GitHub"), then `Shame(#shame)` if the finale renders, then `Share(#share)`.
- **Single chapter:** `Summary(#hero)`, then that chapter's section ids that exist in the DOM, then `Shame` if the finale renders, then `Share`.
  - Shell: Commands, Activity, Categories, Secrets, Highlights. This matches today's nav plus Secrets.
  - Claude: Overview, Rhythm, Relationship, Typos, Graveyard.
  - GitHub: Overview, PRs, Commits, Graveyard.
- `NavItem` gains an optional `source?: SourceId`. The active item gets `SOURCE_STYLES[source].navActive` (e.g. `text-claude-300 bg-claude/10`); items without a source keep `text-primary bg-primary/10`.
- **Active detection fix:** keep a `Set` of ids that are currently intersecting. The active item is the first id in `items` order that is in the set; if none is, keep the previous one. Chapter wrappers are tall, and the current "first changed entry" logic flickers.
- Markup: `<nav aria-label="Sections">`; the active button gets `aria-current="true"`.

---

## 2. Availability and graceful degradation

All gating goes through **one pure function**. Components never re-derive presence.

```ts
// src/lib/availability.ts
export type ChapterId = 'shell' | 'claude' | 'github';
export interface Availability {
  shell: boolean;          // meta.sources?.shell !== false && meta.totalCommands > 0
  claude: boolean;         // stats.claude != null
  github: boolean;         // stats.github != null
  chapters: ChapterId[];   // present, in order shell, claude, github
  multi: boolean;          // chapters.length >= 2
  combined: CombinedShame | null;   // getCombinedShame(stats), see lib/shame.ts
  quotesWithheld: boolean; // meta.quotesIncluded === false || stats.claude?.meta.quotesIncluded === false
  referenceDate: string;   // meta.generatedAt; used for every relative date (never Date.now())
  year: number;            // meta.filters.year ?? year of unionRange.end ?? year of referenceDate
  unionRange: { start?: string; end?: string };  // min/max of meta.dateRange, claude.meta.dateRange, github.meta.range (YYYY-MM-DD)
}
export function getAvailability(stats: Stats): Availability;
```

`meta.sources` is only a hint. Presence of the block (`stats.claude` / `stats.github`) is the truth. That keeps old `stats.json` files without `meta.sources` working.

### 2.1 Page-level matrix

| Case | Hero | Chapters | Finale `#shame` | Share | Nav |
|---|---|---|---|---|---|
| All 3 | badges all on; 1 tile per source | 3 headers numbered 1 to 3 | yes if `combined` | yes | chapter mode |
| Any 2 | the missing badge is dashed "not included" | 2 headers numbered 1 to 2 | yes if `combined` | yes | chapter mode |
| Shell only | legacy 3 tiles (total, unique, #1 cmd) | no header; legacy sections | no (no combined) | yes | single mode |
| Claude only | Claude 3 tiles (single-source set, §5.4) | no header | yes if `combined` | yes | single mode |
| GitHub only | GitHub 3 tiles | no header | yes if `combined` | yes | single mode |
| Shell present but `totalCommands === 0` or `topCommand === null` | shell counts as absent; badge "not included" | shell chapter not rendered | n/a | n/a | n/a |
| No source at all | `EmptyState`: 🫥 "Nothing to wrap." "Point us at a shell history file, Claude Code transcripts, or run `gh auth login`." | none | none | none | none |

Hero badge tooltips (the `title` on an "off" badge):
- Shell: "No shell history found (or --no-shell)"
- Claude: "No Claude Code transcripts found (or --no-claude)"
- GitHub: "GitHub skipped: gh missing, not logged in, or --no-gh"

### 2.2 Inside the Claude chapter (`stats.claude` present)

| Section / block | Render when | Otherwise |
|---|---|---|
| `#claude-overview` tiles | always | — |
| TokenShelf | `tokens.total > 0` | hidden |
| ModelShare | `models.length >= 1`; with one model render the line "100% {name}" instead of a bar | hidden |
| `#claude-tools` | `topTools.length + claudeTopShellCommands.length > 0`; each list hides independently | section hidden |
| Most-repeated prompt | `prompts.mostRepeated != null` | hidden |
| `#claude-rhythm` | `activityByDay.length > 0` (heatmap); `activityByHour.some(c>0)` (hourly); `longestSession != null` (tile) | each part independently; section hidden if all three are empty |
| `#claude-relationship` | any of: `totals.prompts >= 20` (Politeness), `groveling.absolutelyRight + groveling.apologies > 0`, `interruptions.count + rejections.count > 0` | each panel independently |
| `#claude-typos` | `typos.total > 0` | hidden |
| `#claude-graveyard` | `abandonedProjects.projects.length > 0` | hidden. If only `oneNightStands > 0`, show it as a single line in `#claude-shame` |
| `#claude-shame` | at least one `claude.shame.items` entry not in `CLAUDE_BESPOKE` | hidden |

When `totals.prompts === 0` (a subagent-only or token-only run), keep the overview and tools and hide every prompt-derived block. The ChapterHeader subtitle becomes "{sessions} sessions. You mostly watched."

### 2.3 Inside the GitHub chapter

| Condition | Treatment |
|---|---|
| `meta.partial` or `skipped.length` or `warnings.length` or `rangeClamped` or `cached` or `redactedPrivate` | Show `GitHubDataNotice` under the chapter header. It is an amber `Panel` with one line per applicable reason (§6.3). `cached` and `redactedPrivate` are neutral chips, not warnings. |
| `activity.byDay.length === 0` (contributions were null) | hide the calendar and streak tiles |
| `languages.length === 0` / `topRepos.length === 0` | hide that block |
| `prs.*` null | the tile shows "—"; null receipts are not rendered |
| `totals.prsOpened === 0 && totals.reviewsGiven === 0` | hide `#gh-prs` unless a `rubber-stamp` item exists |
| `commits.analyzed === 0` | hide the AI ring and top words; CommitCrimeWall still renders if its item exists (the shell fallback) |
| `commits.analyzed < commits.total` | footnote "Based on a sample of {analyzed} of {total} commits." |
| `github.shell == null` or `ghCommands === 0` | hide GhShellStrip |
| No `ghost-towns` and no `stale-prs` item | hide `#gh-graveyard` |
| A receipt without `url` (private + `--gh-redact-private`) | the label renders as plain text; no title |

### 2.4 Quotes and finale

| Condition | Treatment |
|---|---|
| `quotesWithheld` and a receipt has neither `quote` nor `title` | `Redacted` bar with caption "REDACTED · --no-quotes" |
| `quotesWithheld` and the receipt has `title`/`metric` | show those; no bar |
| quotes on, but this receipt has no `quote` (e.g. lateNight) | show label/metric only; no bar |
| Masked profanity inside a quote or RichText (`f**k`, `w*f`) | `Bleep` (§4.4) |
| `prompts.mostRepeated`, `vague.top`, `yesMan.top` under `--no-quotes` | the CLI already filtered these to canonical phrases; render as-is |
| `combined == null` | no finale, no hero shame teaser, no "Shame" nav item |
| `combined.items.length === 0` | the finale is a single "Clean Record" `Panel` with confetti: "Zero offenses. Either you're perfect or we need better detectors." |
| `combined.wrongTally.total === 0` | hide WrongTally |
| Share card with no combined | omit the shame row |

`lib/shame.ts → getCombinedShame(stats)` returns `stats.shame` if present. Otherwise, if exactly one of `claude.shame` / `github.shame` exists, it wraps that one:
- `items`, `score` and `scoreLabel` are copied over.
- `wrongTally` is built from gh: `{total, github: total, claude: 0, breakdown: [reverted 'PRs reverted', selfReverts 'Self-reverts', concessions 'Concessions in code review', notPlanned 'Issues closed as not planned', changesRequested 'Changes requested on your PRs'] filtered >0}`.
- Or it is built from Claude: `selfCorrections.count` 'Admitted to Claude' + `youWereRight` 'Told Claude "you're right"'.

If neither exists, it returns `null`.

---

## 3. Visual system

### 3.1 Color

Source colors were validated with the dataviz palette checker on the dark surface `#0b1120` (all-pairs): lightness band, chroma, CVD ΔE ≥ 8.3 and contrast all PASS. They always appear with an icon and a label, never as color alone.

| Token | DEFAULT | 300 (text on dark) | 600 (gradient end) | Use |
|---|---|---|---|---|
| `shell` | `#a855f7` (= primary) | `#c084fc` | `#7e22ce` | shell chapter, existing look |
| `claude` | `#df7a52` | `#f0a07e` | `#b85a35` | Claude chapter |
| `github` | `#38a3f5` | `#7cc0f8` | `#1d74c4` | GitHub chapter |

Severity is a single-hue rose ramp (ordinal, distinct from every source hue). It always ships with a chili count and a text label.

| Severity | Token | Hex | Label | Chilis |
|---|---|---|---|---|
| 1 | `shame-1` | `#fda4af` | Mild | 🌶 |
| 2 | `shame-2` | `#fb7185` | Spicy | 🌶🌶 |
| 3 | `shame-3` | `#f43f5e` | Nuclear | 🌶🌶🌶 + `shadow-glow-shame` + stamp |

Meter zones (keyed by score thresholds, not label strings): `meter-clean #34d399` (<15), `meter-chaotic #fcd34d` (<40), `meter-menace #fb923c` (<70), `meter-disaster #ef4444` (≥70).

Categorical chart slots are the validated dark order. Use them in this order and never cycle; past four segments, fold into "Other".
- `chart-1 #338ced`
- `chart-2 #e76624`
- `chart-3 #00a888`
- `chart-4 #d28e05`
- `chart-other #64748b`

They are used by ShareBar (models, token mix, languages; GitHub's linguist colors are ignored on purpose).

Text contrast on `slate-950`:
- slate-400 is 7.9:1. It is the **minimum for any text under 18px** in new components.
- slate-500 is 4.2:1. Use it only for ≥18px or decorative text.
- All `*-300` source tints and all `shame-*` tokens are ≥ 5:1.

Heatmap per source, six levels (full literal strings, no interpolation):
- `shell`: existing `bg-slate-800/30 bg-primary/20 bg-primary/40 bg-primary/60 bg-primary/80 bg-primary`
- `claude`: same pattern with `claude`
- `github`: same pattern with `github`

### 3.2 `tailwind.config.cjs` (replace the `extend` block)

```js
extend: {
  colors: {
    primary: '#a855f7', secondary: '#14b8a6', accent: '#22c55e',
    shell:  { DEFAULT: '#a855f7', 300: '#c084fc', 600: '#7e22ce' },
    claude: { DEFAULT: '#df7a52', 300: '#f0a07e', 600: '#b85a35' },
    github: { DEFAULT: '#38a3f5', 300: '#7cc0f8', 600: '#1d74c4' },
    shame:  { 1: '#fda4af', 2: '#fb7185', 3: '#f43f5e' },
    meter:  { clean: '#34d399', chaotic: '#fcd34d', menace: '#fb923c', disaster: '#ef4444' },
    chart:  { 1: '#338ced', 2: '#e76624', 3: '#00a888', 4: '#d28e05', other: '#64748b' },
  },
  boxShadow: {
    'glow-shell':  '0 0 32px -4px rgb(168 85 247 / 0.45)',
    'glow-claude': '0 0 32px -4px rgb(223 122 82 / 0.45)',
    'glow-github': '0 0 32px -4px rgb(56 163 245 / 0.45)',
    'glow-shame':  '0 0 28px -6px rgb(244 63 94 / 0.6)',
  },
  keyframes: {
    alarm: { '0%,100%': { boxShadow: 'inset 0 0 0 0 rgb(239 68 68 / 0)' },
             '50%':     { boxShadow: 'inset 0 0 120px 0 rgb(239 68 68 / 0.22)' } },
  },
  animation: { alarm: 'alarm 1.2s ease-in-out 2' },
  backgroundImage: {
    'police-tape': 'repeating-linear-gradient(-45deg, #facc15 0 16px, #0b1120 16px 32px)',
  },
},
```
**Rule:** Tailwind JIT only sees literal class names. Every per-source and per-severity class lives in the lookup objects in `lib/styles.ts` as complete strings. Never write `` `text-${source}` ``.

`globals.css` additions:
```css
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
::selection { background: rgb(168 85 247 / 0.35); }
```

### 3.3 `lib/styles.ts`

```ts
export const SOURCE_STYLES: Record<SourceId, {
  label: string;        // 'Shell' | 'Claude Code' | 'GitHub'
  navLabel: string;     // 'Shell' | 'Claude' | 'GitHub'
  text: string;         // 'text-claude-300'
  accentText: string;   // 'text-claude drop-shadow-[0_0_10px_rgba(223,122,82,0.5)]'  (big numbers)
  badge: string;        // 'bg-claude/15 text-claude-300 border border-claude/40'
  border: string;       // 'border-claude/40'
  ring: string;         // 'focus-visible:ring-claude'
  glow: string;         // 'shadow-glow-claude'
  gradientText: string; // 'bg-gradient-to-r from-claude-300 via-claude to-claude-600 bg-clip-text text-transparent'
  barGradient: string;  // shell: 'from-primary/80 to-secondary/60'; claude: 'from-claude/80 to-claude-300/50'; github: 'from-github/80 to-github-300/50'
  heat: [string, string, string, string, string, string];
  navActive: string;    // 'text-claude-300 bg-claude/10'
  rail: string;         // 'from-claude/60'
}>;
export const SEVERITY_STYLES: Record<1 | 2 | 3, {
  label: 'Mild' | 'Spicy' | 'Nuclear'; chilis: 1 | 2 | 3;
  text: string;    // 'text-shame-3'
  border: string;  // 'border-l-shame-3'
  pill: string;    // 'bg-shame-3/15 text-shame-3 border border-shame-3/40'
  extra: string;   // sev3: 'shadow-glow-shame'; others: ''
}>;
export function meterZone(score: number): { key: 'clean' | 'chaotic' | 'menace' | 'disaster'; text: string; stroke: string };
export const CHART_SLOTS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4'] as const; export const CHART_OTHER = 'bg-chart-other';
```
The shell `gradientText` keeps the hero's `from-primary via-secondary to-accent`.

### 3.4 Typography

The stack is unchanged (Tailwind sans, plus mono for anything the user typed).

| Role | Classes |
|---|---|
| Chapter title | `text-5xl md:text-7xl font-black tracking-tight` + source `gradientText` |
| Section title | existing `Section` (`text-3xl md:text-4xl font-bold`) |
| Big numbers / stats | `font-black tabular-nums`. Chapter stat `text-6xl md:text-8xl`; ShameCard stat `text-3xl md:text-4xl` in the severity color |
| Eyebrows | `text-xs font-semibold uppercase tracking-[0.3em]` |
| User-typed text (quotes, commands, typos, commit msgs, project/repo names) | `font-mono`, quotes wrapped in “ ” |
| Body / roast | `text-sm md:text-base text-slate-300`; bold segments `font-semibold text-slate-50` (highlights keep `text-primary`) |
| Stamp | `font-black uppercase tracking-[0.2em] border-4 border-double rounded-md` |

### 3.5 Motion choreography

`App` wraps everything in `<MotionConfig reducedMotion="user">`. CountUp, ConfettiBurst, ShameStamp, Gauge and the alarm additionally call `useReducedMotion()` and render their final state statically. CSS animations use the `motion-safe:` prefix.

| Moment | Choreography |
|---|---|
| Hero | existing h1 (0 to 0.8s) → badges stagger 0.06 from 0.4s → tiles at 0.6s (numbers count up 1.2s) → shame teaser fades in at 1.4s. Confetti stays (a positive). |
| ChapterHeader (in view, once, amount 0.4) | eyebrow fade (0) → title y 30→0 (0.1, 0.6s easeOut) → subtitle (0.25) → stat CountUp (0.35, 1.4s easeOut) → headline chips stagger 0.08 from 0.8 |
| Sections | existing `AnimatedSection` (y 40→0, 0.6s) |
| Bars / heatmaps | existing patterns; RankedBarList copies TopCommandsBarChart timing |
| ShameGrid | `StaggeredList` stagger 0.08; each card y 20→0 |
| ShameCard severity 3 | after the card enters: ShameStamp "NUCLEAR" slams in (scale 2.4→1, rotate -24→-12, opacity 0→0.9, spring stiffness 500 damping 22). Once only. |
| Receipts expand | `AnimatePresence` height 0→auto (0.25s), items x -8→0 + opacity, stagger 0.05. Collapse reverses without stagger. |
| Typos | chip fades in, then the wavy underline goes `decoration-transparent` → `decoration-shame-3` after 0.3s ("the squiggle appears") |
| Graveyard | tombstones rise y 40→0 with stagger 0.12, alternating `rotate-[-1.5deg]` / `rotate-[1.5deg]` |
| Crime wall | notes drop y -30→0, rotate 0→final, stagger 0.07 |
| Gauges | needle spring from 0 (stiffness 60, damping 12, slight overshoot); number counts 0→score over 1.4s |
| Finale score ≥ 70 | after the needle settles: a ShameStamp with the label ("LEGENDARY DISASTER") plus `motion-safe:animate-alarm` on the finale wrapper (2 red inner-glow pulses) |
| Finale score < 15, or clean record | `ConfettiBurst` (positive) |
| Positives elsewhere | hero confetti; secrets "Clean Record" (existing). Nothing else, so confetti still means something. |

**Rule:** confetti marks good news and stamps/alarms mark shame. Never mix them in one view.

### 3.6 Accessibility

- Receipts toggle: a native `<button type="button" aria-expanded aria-controls={listId}>` with visible text ("Show 2 more receipts" / "Hide receipts") and `focus-visible:ring-2 {source ring} ring-offset-2 ring-offset-slate-950`. The list is an `<ol>` with an `id`.
- External links: `target="_blank" rel="noopener noreferrer"`, a visible ↗ and `<span className="sr-only"> (opens in new tab)</span>`. Only `https://` URLs become links; anything else renders as plain text.
- Gauges, heatmaps, ShareBar and PercentRing use `role="img"` plus an `aria-label` that states the value ("Shame score 92 out of 100: Legendary Disaster"). ShareBar segments also carry a `title` for hover.
- CountUp: the animated span is `aria-hidden`, with a sibling `sr-only` holding the final formatted value.
- Severity is never conveyed by color alone (label plus chilis). Source is never conveyed by color alone (icon plus label).
- Decorative emoji are `aria-hidden`. Stamps are `aria-hidden` (the severity pill already says it).
- `Bleep`: the visible masked word is `aria-hidden`, with sr-only "(censored)". Bleeps are not focusable.
- `<time dateTime={iso} title={absolute}>relative</time>` for every receipt date.
- Hash targets (`#shame-…`) and sections get `scroll-mt-20` so they clear the fixed nav.

---

## 4. Copy

### 4.1 Tone rules

1. Roast **habits, never the person**: no identity jokes, no insults about intelligence. Teammates (logins) are never the butt of a joke.
2. Second person, present tense, deadpan. Summaries are at most 2 sentences and end on a dry kicker ("Bold.", "Yeehaw.", "Noted.").
3. **Bold** the number and the noun of shame: "You hit Esc **488** times."
4. Our copy never swears. Profanity only appears inside the user's own quotes, masked by the CLI and bleeped by the UI.
5. Quotes are evidence. They stay verbatim in “ ” and mono, and never appear in highlights, headers or the share card.
6. Positives get earnest praise with a light backhand ("Team player.").
7. Empty states are wins: hide sections, and celebrate only at the finale/secrets level.

### 4.2 Titles

| Where | Eyebrow | Title | Subtitle (template) | Big stat / label |
|---|---|---|---|---|
| Hero | — | Your Terminal Wrapped (unchanged) | `{dateRange} · shell · Claude Code · GitHub` (present sources only) | — |
| Hero teaser | — | — | `Shame score {score} · {scoreLabel}` + link "see the receipts ↓" | — |
| Shell chapter | Chapter {n} · Shell | Where You Actually Work | `{totalCommands} commands across {distinctCommands} tools. Mostly {topCommand.name}.` | `totalCommands` / "commands run" |
| Claude chapter | Chapter {n} · Claude Code | You and Claude | `{sessions} sessions, {prompts} prompts, and a complicated relationship.` | `compact(tokens.total)` / "tokens burned" |
| GitHub chapter | Chapter {n} · GitHub | What GitHub Remembers | `Public record. Timestamped. Forever. · @{login}` | `totals.contributions` / "contributions" |
| `#claude-overview` | | The Damage | Tokens, sessions, and the models that took the hits. | |
| `#claude-tools` | | Claude's To-Do List | What it ran while you watched (or didn't). | |
| `#claude-rhythm` | | When You Summon Claude | Your on-call schedule for a language model. | |
| `#claude-relationship` | | It's Complicated | Manners, apologies, and the Esc key. | |
| `#claude-typos` | | Speling Bee | Claude knew what you meant. Every single time. | |
| `#claude-graveyard` | | The Graveyard | Projects you started with Claude and never finished. | |
| `#claude-shame` / `#gh-shame` | | Other Offenses | The rest of the rap sheet. | |
| `#gh-overview` | | Contributions | Green squares and where they came from. | |
| `#gh-prs` | | Pull Requests & Reviews | How fast you ship, and how fast you "read". | |
| `#gh-commits` | | Commit Log | What you told git, and who helped you write it. | |
| `#gh-graveyard` | | Ghost Towns | Repos and PRs you left to rot. | |
| `#shame` | Finale | The Hall of Shame | Every receipt, ranked. Exhibits A through Z. | |
| `#share` | | Your Year, Wrapped | Screenshot it. Or don't. We won't tell. | |
| Loading | | | "Gathering the evidence…" | |
| Error | | Couldn't load stats | (existing) | |

Politeness verdict sub-copy, keyed by `politeness.verdict` (unknown verdicts get no sub-copy):

| Verdict | Sub-copy |
|---|---|
| First Against the Wall When the Robots Rise | The robots are keeping a list. You're on it. |
| Transactional | Claude is a vending machine to you. Noted. |
| Courteous | Polite enough to be spared. Probably. |
| Robot Whisperer | You say please to a language model. Adorable. Safe. |

### 4.3 "Redacted" (`--no-quotes`)

`Redacted` renders 2–3 inline bars (`bg-slate-700 rounded-sm h-[0.9em] inline-block`). Widths cycle deterministically through `w-24 w-16 w-32` by index. Under them sits the caption `REDACTED · --no-quotes` (`text-[10px] tracking-[0.25em] text-slate-400`), and the whole thing has `aria-label="Quote withheld (--no-quotes)"`. On the CommitCrimeWall the note shows the same bars in `bg-slate-900/80`.

### 4.4 Masked profanity ("bleep")

The CLI masks words as first letter, `*`s, last letter (see contract request C3). The UI detects `/\b[a-z]\*+[a-z]{1,3}\b/gi` inside quotes and RichText segments. Each match renders as `Bleep`:
- Wrapper `<span className="inline-block rounded-sm bg-slate-100 px-1 font-mono text-transparent transition-colors hover:bg-shame-3/25 hover:text-shame-1">`.
- Inside it, the masked word sits in an `aria-hidden` span, followed by `sr-only` "(censored)".

The effect is a black-marker bar that reveals the already-masked form on hover. Topswear pills on the Claude temper card use the same component.

---

## 5. Component inventory

Every path is under `packages/web/src/`. Types are imported from `api/types.ts` (`Stats`, `StatsMeta`, `Highlight`, `SourceId`, `Receipt`, `ShameItem`, `CombinedShame`, `ClaudeStats`, `ClaudeEmbarrassing`, `GitHubStats`, `GhShellSignals`, `DayActivity`, `HourActivity`). (W1) etc. = owner (§9).

### 5.1 `lib/` (pure TS, no React except where noted)

| File | Exports |
|---|---|
| `lib/format.ts` | `formatNumber(n)` (en-US grouping). `formatCompact(n)` (≥10k → `12.8K`/`2.4M`/`1.47B`, 3 significant digits). `formatPercent(share, digits=0)`. `formatHour(h)` → "3 AM". `formatDuration(min)` → "5h 12m". `parseYmd(s)` builds a **local** date via `new Date(y, m-1, d)` (never `new Date('YYYY-MM-DD')`, which is UTC and shifts the day). `formatDateShort(isoOrYmd, refIso)` → "Sep 17", or "Sep 17, 2025" when the year differs from ref. `formatRelative(atIso, refIso)`: <1d "today", <2d "yesterday", <14d "N days ago", <60d "N weeks ago", <365d "N months ago" (round /30), else "N years ago". `formatDateRange(start?, end?)` (moved from HeroSummary). `weeksSpan(start, end)` → clamp(weeks+1, 12, 53). `humanizeId('rubber-stamp')` → "Rubber stamp". `pluralize(n, one, many = one + 's')`. |
| `lib/styles.ts` | §3.3 |
| `lib/availability.ts` | §2 |
| `lib/shame.ts` | `getCombinedShame(stats)` (§2.4); `shameAnchorId(item) = \`shame-${item.source}-${item.id}\``; `findItem(items, id)`; `withoutIds(items, ids)`; `CLAUDE_BESPOKE = ['typos','abandonedProjects','politeness','interruptions','groveling']`; `GITHUB_BESPOKE = ['rubber-stamp','commit-crimes','ghost-towns','ai-coauthor','stale-prs']`. `EXHIBIT = 'ABCDEFGHIJ'`. |
| `lib/highlights.ts` | `highlightSource(h): SourceId` = `h.source ?? (h.id.startsWith('claude-') ? 'claude' : h.id.startsWith('gh-') ? 'github' : 'shell')`. `highlightsFor(stats, source)`. Always read `stats.highlights`; **never** render `github.highlights` (merge already appends them). |
| `lib/icons.ts` | `ICON_MAP: Record<string,string>` = existing map + `robot 🤖, rage 😤, typo ✍️, ghost 👻, interrupt ✋, grovel 🙇, prayer 🙏, stamp 👍, inbox 📥, revert ↩️, skull 💀, merge 🔀, clock ⏰, bot 🤖`. `iconFor(key?) → ICON_MAP[key] ?? '✨'` |
| `lib/nav.ts` | `buildNavItems(av, stats): NavItem[]` (§1.3) |
| `lib/crossSource.ts` | `getCrossSourceCallouts(stats, av): Callout[]` (§6.4). `interface Callout { id: string; title: string; body: string /* **bold** allowed */; sources: SourceId[] }` |
| `lib/parseBold.ts` | `type RichSegment = { text: string; bold: boolean }`; `parseBold(s): RichSegment[]` (§5.2) |
| `lib/bleep.ts` | `BLEEP_RE`; `splitBleeps(s): { text: string; bleep: boolean }[]` |
| `lib/devOverrides.ts` | `applyDevOverrides(stats, search): Stats` (§7.2). Only called when `import.meta.env.DEV`. |
| `lib/*.test.ts` | `node:test` tests for parseBold, bleep and format. Exclude them from `tsconfig.app.json` (`"exclude": ["src/**/*.test.ts"]`) and add `"test": "node --experimental-strip-types --test src/lib/*.test.ts"` to the web `package.json`. |

### 5.2 `parseBold` (replaces `dangerouslySetInnerHTML`)

- Scan the string for runs of `*`.
- A run is a **delimiter** iff its length is exactly 2 **and** it is not sandwiched between two word characters (`/[A-Za-z0-9]/` on both sides). Every other run is literal text.
- Delimiters toggle bold.
- If the final open delimiter is never closed, re-emit it as the literal `**`.
- Output is plain text segments. React renders `<strong>` / text nodes only.

Required test cases:

| Input | Segments |
|---|---|
| `You ran **git** 3,421 times.` | `You ran ` · **`git`** · ` 3,421 times.` |
| `**37** meltdowns. Your favorite word: **f**k**.` | **`37`** · ` meltdowns. Your favorite word: ` · **`f**k`** · `.` |
| `**2 words** → **48,210 tokens**` | **`2 words`** · ` → ` · **`48,210 tokens`** |
| `rate is 5**2` | literal `rate is 5**2` |
| `**unclosed` | literal `**unclosed` |
| `b******t` | literal |
| `<img src=x onerror=alert(1)>` | literal text (no HTML) |

### 5.3 Primitives

```ts
// components/text/RichText.tsx (W1)
export interface RichTextProps { text: string; boldClassName?: string /* default 'font-semibold text-slate-50' */; className?: string; as?: 'p' | 'span' /* default 'span' */ }
// parseBold → splitBleeps in each segment → <strong className> / text / <Bleep>

// components/text/QuoteText.tsx (W1): renders “{text}” in mono with Bleeps
export interface QuoteTextProps { text: string; className?: string }
// components/text/Bleep.tsx (W1)
export interface BleepProps { word: string; tone?: 'dark' | 'light' /* light = on sticky notes: bg-slate-900 */ }
// components/text/Redacted.tsx (W1)
export interface RedactedProps { bars?: 2 | 3; caption?: boolean /* default true */; tone?: 'dark' | 'light' }

// components/sources/SourceIcon.tsx (W1): 16×16 inline SVG, stroke=currentColor, aria-hidden.
//   shell: '>_' (path M3 4l4 4-4 4 + M9 12h4); claude: 8-ray asterisk/sparkle (4 lines through center);
//   github: generic git-merge glyph (circles at 4,3 / 4,13 / 12,8 + connector). No brand logos.
export interface SourceIconProps { source: SourceId; className?: string }
// components/sources/SourceBadge.tsx (W1)
export interface SourceBadgeProps { source: SourceId; state?: 'on' | 'off'; detail?: string; size?: 'sm' | 'md'; title?: string }
// on: SOURCE_STYLES[s].badge, rounded-full px-3 py-1 (sm: px-2 py-0.5 text-xs), icon + label + (detail in text-slate-300)
// off: 'border border-dashed border-slate-700 text-slate-400' + detail "not included"

// components/motion/CountUp.tsx (W1)
export interface CountUpProps { value: number; format?: (n: number) => string /* default formatNumber */; duration?: number /* 1.2 */; delay?: number; className?: string }
export function CountUpText(props: { text: string; className?: string }): JSX.Element
// CountUpText: match /^(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/. Count up the numeric prefix, keeping the same
// decimal places and grouping; append the rest verbatim. No match → static text. Starts on useInView(once).
// components/motion/ShameStamp.tsx (W1)
export interface ShameStampProps { text: string; className?: string /* positioning */; colorClass?: string /* default 'text-shame-3 border-shame-3' */ }
// components/motion/ConfettiBurst.tsx (W1, modify): add useReducedMotion() → return null. API unchanged.

// components/cards/MetricCard.tsx (W1, modify)
//   accentColor: add 'claude' | 'github' | 'danger' (danger = text-shame-3)
//   add countUp?: boolean. When value is a number and countUp is set, render <CountUp value/>; also add format?: (n)=>string
// components/cards/Panel.tsx (W2): neutral glass container (existing card style)
export interface PanelProps { title?: string; subtitle?: string; source?: SourceId; tone?: 'default' | 'warning'; children: ReactNode; className?: string }
// default: 'bg-slate-800/30 backdrop-blur-md border border-slate-700/50 rounded-xl p-6'
// warning: 'bg-amber-500/10 border-amber-500/30'
```

### 5.4 Layout (W1)

```ts
// layout/Chapter.tsx
export interface ChapterProps { id: `chapter-${ChapterId}`; source: SourceId; header?: ChapterHeaderProps /* omit in single mode */; children: ReactNode }
// renders <div id className="relative scroll-mt-20"> + lg rail + header + children
// layout/ChapterHeader.tsx
export interface ChapterHeaderProps {
  source: SourceId; number: number; eyebrow: string; title: string; subtitle: string;
  stat?: { value: number; format?: 'number' | 'compact'; label: string };
  headlines?: Highlight[];  // highlightsFor(stats, source).slice(0, 3); NOT used for shell
  notice?: ReactNode;       // GitHubDataNotice
}
// Headline chip: 'rounded-full border {border} bg-slate-900/60 px-4 py-2 text-sm text-slate-300'
//   = iconFor(iconKey) + <RichText text={description} boldClassName={SOURCE_STYLES[s].text + ' font-semibold'} />
// layout/Nav.tsx (modify): NavItem { id; label; source?: SourceId } + active-set fix + aria (§1.3)
// layout/LayoutShell.tsx (modify): props { navItems: NavItem[]; version?: string; children }. Drop the hardcoded items.
//   Footer: "Generated locally by Terminal Wrapped v{version} · Your stats never left this machine."
// layout/Section.tsx (modify): add 'scroll-mt-20' to the wrapper; add optional `source?: SourceId`
//   (when set, the subtitle gets a 2px left border in the source color). API otherwise unchanged.
```

**HeroSummary** (W1, modify): `props { stats: Stats; av: Availability }`.
- **Badge row:** for each of the 3 sources, `SourceBadge`.
  - Shell detail: `{formatNumber(totalCommands)} commands`
  - Claude detail: `{formatCompact(tokens.total)} tokens`
  - GitHub detail: `{formatNumber(totals.contributions)} contributions`
- **Tiles, multi mode** (one per present source; `md:grid-cols-{n}`):

| Source | label | value | subtitle | accent |
|---|---|---|---|---|
| shell | Shell Commands | totalCommands | `#1: {top.name} ×{count}` (omit if null) | primary |
| claude | Claude Tokens | `formatCompact(tokens.total)` | `{sessions} sessions · {prompts} prompts` | claude |
| github | GitHub Contributions | totals.contributions | `@{login} · {prsMerged} PRs merged` | github |

- **Tiles, single mode:**
  - shell: existing 3.
  - claude: Tokens (compact), Prompts (`avg {avgWords} words`), Active Hours (`{activeDays} active days`).
  - github: Contributions, PRs Merged (`of {prsOpened} opened`), Reviews Given (`{approvals} approvals`).
- **Teaser:** when `av.combined` exists, a link `<a href="#shame">` reads `Shame score **{score}** · {scoreLabel}`, colored with `meterZone(score).text`.

**HighlightsSection** (W1, modify):
- Replace `dangerouslySetInnerHTML` with `<RichText text={h.description} boldClassName="text-primary font-semibold" />`.
- Use `iconFor`.
- In App it is passed only `highlightsFor(stats, 'shell')`. Props unchanged.

### 5.5 Shame system (W2)

```ts
// shame/SeverityPill.tsx
export interface SeverityPillProps { severity: 1 | 2 | 3 }  // '🌶🌶 SPICY' (chilis aria-hidden)

// shame/ReceiptItem.tsx
export interface ReceiptItemProps {
  receipt: Receipt; exhibit?: string; referenceDate: string; quotesWithheld: boolean;
  caption?: string;      // e.g. 'Fastest merge' (PrStatsPanel); replaces the 'EXHIBIT A' eyebrow
  showSource?: boolean;  // prepend SourceIcon (use when receipt.source differs from the card's source)
}
// shame/ReceiptList.tsx
export interface ReceiptListProps { receipts: Receipt[]; startIndex?: number; id?: string; referenceDate: string; quotesWithheld: boolean; parentSource?: SourceId }
// <ol id className="space-y-3"> of <li><ReceiptItem exhibit={EXHIBIT[startIndex+i]} showSource={r.source !== parentSource}/></li>
```
ReceiptItem layout:
```
EXHIBIT A · acme/api#412 ↗ · 3 weeks ago                    text-xs uppercase tracking-wider text-slate-400; label in font-mono normal-case
“lgtm”                                                       QuoteText text-sm text-slate-100 (if quote)
Refactor billing service to event sourcing                   text-sm text-slate-400 truncate, title attr = full (if title)
1,240 lines in 47s                                           text-sm font-medium text-slate-200 (if metric)
```
- With no quote, no title, and `quotesWithheld`, the quote line becomes `<Redacted/>`.
- Container: `border-l-2 border-slate-700 pl-3`.
- The label is a link only when `url` starts with `https://`. The date is `<time>`, omitted without `at`.

```ts
// shame/ShameCard.tsx
export interface ShameCardProps {
  item: ShameItem; referenceDate: string; quotesWithheld: boolean;
  variant?: 'card' | 'feature';   // feature: full width, children between summary and receipts
  showSource?: boolean;           // SourceBadge sm in the header (finale / mixed contexts)
  rank?: number;                  // '#2' top-right
  maxReceipts?: number;           // default 5
  children?: ReactNode;
}
```
```
┌▌──────────────────────────────────────────────── #2 ┐   article#shame-{source}-{id}
│▌ 🌶🌶🌶 NUCLEAR   [⑂ GitHub]                 [STAMP] │   SeverityPill · SourceBadge? · ShameStamp (sev 3)
│▌ Rubber Stamp Champion                               │   h3 text-lg font-semibold text-slate-100
│▌ 1,240 lines in 47s                                  │   CountUpText, text-3xl md:text-4xl font-black {sev.text}
│▌ You approved **23** PRs faster than humanly…        │   RichText text-sm text-slate-300
│▌ [fastest read: 3,694 lines/min]                     │   metric chip: `${label}: ${formatNumber(value)}${unit==='%'?'%':unit?' '+unit:''}`
│▌ { children: feature viz }                           │
│▌ EXHIBIT A …                                         │   receipts[0] always visible
│▌ [▸ Show 2 more receipts]                            │   only when receipts.length > 1
└──────────────────────────────────────────────────────┘
```
- Base classes: `relative rounded-xl border border-slate-700/50 border-l-4 {sev.border} bg-slate-900/60 p-5 md:p-6 {sev.extra}`. The `feature` variant adds `md:p-8`.
- **Hash behaviour:** on mount and on `hashchange`, if `location.hash === '#'+anchorId`:
  - set `expanded = true`;
  - call `el.scrollIntoView({block:'center'})`;
  - add a 1.2s flash `ring-2 ring-shame-3`.
- Receipts are capped at `maxReceipts`, and the count in the toggle reflects the cap.

```ts
// shame/FeatureCard.tsx: chooses the ShameCard or Panel wrapper for bespoke visuals
export interface FeatureCardProps { item?: ShameItem; fallbackTitle: string; fallbackSubtitle?: string; source: SourceId; referenceDate: string; quotesWithheld: boolean; children: ReactNode }

// shame/ShameGrid.tsx
export interface ShameGridProps { items: ShameItem[]; referenceDate: string; quotesWithheld: boolean; showSource?: boolean; initialVisible?: number /* 6 */;
  childrenFor?: (item: ShameItem) => ReactNode /* extra viz inside a given card, e.g. TemperSwears */ }
// grid-cols-1 md:grid-cols-2 gap-4. A "Show {n} more offenses" button reveals the rest.
// On hashchange (and mount): if the hash targets a hidden item → reveal all (the card then self-expands).

// shame/Graveyard.tsx (shared by Claude and GitHub)
export interface Tombstone { key: string; name: string; epitaph: string; lifespan?: string; href?: string }
export interface GraveyardProps { tombstones: Tombstone[]; source: SourceId; footer?: ReactNode; max?: number /* 6 */ }
```
- Graveyard grid: `grid-cols-2 md:grid-cols-3 gap-6`.
- Tombstone: `rounded-t-[2.5rem] bg-slate-800 border border-slate-600 px-4 pt-6 pb-4 min-h-40 text-center`, containing:
  - "R.I.P." (`text-xs tracking-[0.3em] text-slate-400`);
  - the name (`font-mono text-slate-100 break-all`, a link if `href`);
  - the lifespan (`text-xs text-slate-400`);
  - the epitaph (`text-xs text-slate-300 italic`);
  - a ground line `h-2 rounded-b bg-emerald-950/70 border-t border-emerald-800/60`.

### 5.6 Charts

```ts
// charts/RankedBarList.tsx (W2): generic version of the TopCommandsBarChart look
export interface RankedBarListProps { items: { label: string; count: number; sublabel?: string; icon?: string }[]; source: SourceId; maxItems?: number /* 10 */; mono?: boolean /* default true */; unit?: string; ariaLabel: string }
// width = count / max; bar = SOURCE_STYLES[source].barGradient; sublabel under the label in text-xs text-slate-400
// charts/ShareBar.tsx (W2)
export interface ShareBarSegment { key: string; label: string; value: number }
export interface ShareBarProps { segments: ShareBarSegment[]; maxSegments?: number /* 4 */; ariaLabel: string; format?: (share: number) => string }
// sort desc → first maxSegments get CHART_SLOTS[i], remainder folds into 'Other' (CHART_OTHER).
// h-4 rounded-full flex gap-0.5; segments animate width 0→share. Legend below: swatch · label · formatPercent.
// charts/ActivityHeatmap.tsx (W2, modify): add source?: SourceId ('shell'), endDate?: string (default: max date in data, else today),
//   unit?: string ('commands'), ariaLabel?: string. Intensity classes come from SOURCE_STYLES[source].heat.
//   **Fixes a current bug:** the grid ends at today, so any older stats.json renders empty.
// charts/HourlyPatternBarChart.tsx (W2, modify): add source?: SourceId, unit?: string. Peak bar = SOURCE_STYLES barGradient.
// charts/Gauge.tsx (W3): semicircle gauge used by ShameMeter and RubberStampGauge
export interface GaugeProps { value: number; max: number; zones: { to: number; strokeClass: string; label?: string }[];
  ticks?: { value: number; label: string }[]; size?: 'sm' | 'lg'; ariaLabel: string; children?: ReactNode /* centre readout */ }
// SVG viewBox 0 0 200 120; r 90; stroke-width 14 (sm 10); 2px gaps between zones; the needle angle maps 0..max onto 180°..0°.
// charts/PercentRing.tsx (W3)
export interface PercentRingProps { value: number /* 0..1 */; label: string; sublabel?: string; source: SourceId; size?: number /* 160 */ }
```

### 5.7 Claude chapter (W2): `components/claude/`

| File | Props | Consumes |
|---|---|---|
| `ClaudeChapter.tsx` | `{ claude: ClaudeStats; stats: Stats; av: Availability; number: number }` | composes everything below; `header` is omitted when `!av.multi` |
| `TokenShelf.tsx` | `{ tokens: ClaudeStats['tokens'] }` | `total`, `warAndPeace`, `input/output/cacheCreation/cacheRead` |
| `ModelShare.tsx` | `{ models: ClaudeStats['models'] }` | `name`, `share`, `messages` |
| `ClaudeToolsSection.tsx` | `{ claude: ClaudeStats }` | `topTools`, `claudeTopShellCommands`, `prompts.slashCommands`, `prompts.mostRepeated`, `prompts.shortest`, `prompts.longestChars`, `prompts.imagesPasted`, `prompts.bashModeCommands`, `prompts.wallsOfText` |
| `ClaudeRhythm.tsx` | `{ claude: ClaudeStats; referenceDate: string }` | `activityByDay`, `activityByHour`, `longestSession`, `busiestDay`, `lateNightSessions`, `meta.dateRange` |
| `PolitenessVerdict.tsx` | `{ politeness: ClaudeEmbarrassing['politeness'] }` | all fields |
| `AbsolutelyRight.tsx` | `{ groveling: ClaudeEmbarrassing['groveling'] }` | `absolutelyRight`, `apologies`, `goodCatch` |
| `TriggerFinger.tsx` | `{ interruptions: ClaudeEmbarrassing['interruptions']; rejections: ClaudeEmbarrassing['rejections']; referenceDate: string }` | `count`, `sessionsAffected`, `rageQuits`, `maxInSession`, `rejections.byTool`, `topRejectedCommands` |
| `TypoWall.tsx` | `{ typos: ClaudeEmbarrassing['typos'] }` | `top`, `total`, `unique`, `per1kWords`, `doubledWords` |
| `TemperSwears.tsx` | `{ temper: ClaudeEmbarrassing['temper'] }` | `topSwears`, `capsLockPrompts`, `worstDay`. Passed as children of the `temper` ShameCard inside `#claude-shame`. |

Visual specs:
- **TokenShelf.**
  - A big `CountUp` of `tokens.total` formatted compact, with the full number in `title`.
  - The line `≈ **{warAndPeace formatted 1dp}** copies of *War and Peace*`.
  - **Shelf:**
    - If `copies ≤ 40`, draw one spine per copy (the last spine's height scaled by the fraction).
    - Otherwise `unit = 10^ceil(log10(copies/40))`, `spines = ceil(copies/unit)`, captioned "each spine = {unit} copies".
    - If `copies < 1`, draw one partial spine with "{pct}% of the way through War and Peace."
    - Spines: `w-3 rounded-sm bg-gradient-to-t from-claude-600 to-claude` with heights cycling `h-14 h-16 h-20 h-[4.5rem]`, a 2px `bg-amber-300/70` band at 30% height, a shelf line under them (`h-1 bg-slate-600`), staggered y 20→0.
  - Under the shelf, a ShareBar of Input/Output/Cache writes/Cache reads. If `cacheRead/total > 0.5`, add the caption "**{pct}** of it was cache reads. Claude re-read your codebase. A lot."
- **ModelShare.** A ShareBar of models by share, with the caption "**{top.name}** took {pct} of {formatNumber(Σmessages)} messages."
- **ClaudeToolsSection.**
  - Two columns: `RankedBarList` of tools (`source="claude"`, mcp names are already `srv:tool`) and `RankedBarList` "Commands Claude ran for you" (`claudeTopShellCommands`).
  - Below them: slash commands as `CommandPill` with count; shortest prompts as pills labelled "Your most eloquent prompts"; the most-repeated prompt as `QuoteText` ×count.
  - Trivia tiles: longest prompt "{longestChars} characters" (sub "a wall of text, {wallsOfText} total"), images pasted, `!` bash commands.
- **ClaudeRhythm.**
  - Heatmap with `source="claude" unit="prompts" endDate={meta.dateRange.end} weeks={weeksSpan(start,end)}` and the hourly chart with `unit="prompts"`.
  - Three MetricCards (accent claude):
    - Longest session `formatDuration(activeMinutes)`, sub `{project} · {prompts} prompts · {toolCalls} tool calls`.
    - Busiest day `{prompts} prompts`, sub `formatDateShort(date)`.
    - Late-night sessions, sub "with a prompt between midnight and 5 AM".
- **PolitenessVerdict.**
  - A 4-band horizontal scale labelled (left to right) First Against the Wall · Transactional · Courteous · Robot Whisperer.
  - Bands are equal width. The marker position is piecewise-linear: [0,.02)→band 0, [.02,.08)→1, [.08,.25)→2, [.25,.5]→3 (clamped).
  - The 🤖 marker springs to that position. The verdict text goes below in `text-2xl font-black text-claude-300`, then the sub-copy (§4.2).
  - Counters: "please ×233 · thanks ×141 · sorry ×12 · {formatPercent(rate,1)} polite".
- **AbsolutelyRight.** A giant mono quote “You're absolutely right!” plus `×{absolutelyRight}` as a CountUp in `text-claude`. Side stats: apologies, "good catch". Receipts come from the wrapping ShameCard (the human prompt that triggered it).
- **TriggerFinger.**
  - A keycap graphic (`esc` in `rounded-lg border-b-4 border-slate-600 bg-slate-800 px-4 py-3 font-mono`) that presses 3× on view (scale 0.92, y 2).
  - Next to it, the interruption count. Tiles: Sessions affected, Rage quits.
  - "Record: **{max.count}** in one session ({max.where}, {formatDateShort(max.at)})".
  - Right column: a RankedBarList of `rejections.byTool` plus "Favorite veto:" `<CommandPill command={topRejectedCommands[0].name} variant="highlight">`.
- **TypoWall.**
  - Header stats: `{total} typos · {unique} unique · {per1kWords} per 1,000 words · {doubledWords} doubled words (the the)`.
  - A `flex flex-wrap gap-3` of chips, each:
    ```
    <span class="font-mono text-lg underline decoration-wavy decoration-2 underline-offset-4 {anim: decoration-transparent→decoration-shame-3}">fucntion</span>
    → <span sr-only>should be</span><span class="font-mono text-slate-400">function</span> <span class="text-xs text-slate-400">×9</span>
    ```
- **Graveyard mapping (Claude).** For each `abandonedProjects.projects` entry:
  - `name` is the project name.
  - `lifespan` is `${formatDateShort(topProjects.find(n)?.firstActive) ?? '?'} – ${formatDateShort(lastActive)}`.
  - `epitaph` is `${sessions} sessions, ${prompts} prompts. Last seen ${daysSince} days ago.`
  - Footer: `+ **{oneNightStands}** one-night stands (one session, never again)`.

**Claude chapter composition** (each wrapped in `<Section source="claude">`, gated by §2.2):
1. `#claude-overview`:
   - 4 MetricCards (Sessions; Prompts with sub `avg {avgWords} words`; Active hours with sub `{activeDays} active days`; Projects with sub `{subagentRuns} subagent runs`).
   - TokenShelf.
   - ModelShare.
2. `#claude-tools`
3. `#claude-rhythm`
4. `#claude-relationship` (each a FeatureCard):
   - `FeatureCard item=findItem('politeness') fallbackTitle="Manners"` → PolitenessVerdict
   - `item=findItem('groveling') fallbackTitle="Claude's Apologies"` → AbsolutelyRight
   - `item=findItem('interruptions') fallbackTitle="Trigger Finger"` → TriggerFinger
5. `#claude-typos`: `FeatureCard item=findItem('typos') fallbackTitle="Speling Bee"` → TypoWall
6. `#claude-graveyard`: `FeatureCard item=findItem('abandonedProjects') fallbackTitle="The Graveyard"` → Graveyard
7. `#claude-shame`: a ShameGrid of `withoutIds(claude.shame.items, CLAUDE_BESPOKE)`. The `temper` card gets `<TemperSwears/>` via `childrenFor`.

### 5.8 GitHub chapter (W3): `components/github/`

| File | Props | Consumes |
|---|---|---|
| `GitHubChapter.tsx` | `{ github: GitHubStats; stats: Stats; av: Availability; number: number }` | composition |
| `GitHubDataNotice.tsx` | `{ meta: GitHubStats['meta'] }` | `partial`, `apiCalls`, `maxCalls`, `skipped`, `warnings`, `rangeClamped`, `range`, `cached`, `redactedPrivate` |
| `GitHubOverview.tsx` | `{ github: GitHubStats; referenceDate: string }` | `totals`, `activity.*`, `languages`, `topRepos`, `meta.login`, `meta.name` |
| `PrStatsPanel.tsx` | `{ github: GitHubStats; referenceDate: string; quotesWithheld: boolean }` | `totals.prs*`, `prs.*`, `reviews.*`, `totals.approvals`, `changesRequestedGiven` |
| `RubberStampGauge.tsx` | `{ item: ShameItem }` (requires `item.metric`) | `metric.value` (lines/min) |
| `AiCoauthorPanel.tsx` | `{ commits: GitHubStats['commits']; claudeHours?: number }` | `aiCoauthored`, `analyzed`, `total`, `aiCoauthors` |
| `CommitCrimeWall.tsx` | `{ item: ShameItem; quotesWithheld: boolean }` | `receipts[]` (`quote ?? title`, `metric` as crime tag, `label`/`url`) |
| `CommitWords.tsx` | `{ commits: GitHubStats['commits']; referenceDate: string; quotesWithheld: boolean }` | `topWords`, `avgSubjectLength`, `shortest`, `longest` |
| `GhShellStrip.tsx` | `{ signals: GhShellSignals }` | `ghCommands`, `topSubcommands`, `terminalApprovals`, `terminalLgtmApprovals`, `adminMerges`, `ciWatching`, `forcePushes`, `amends` |

Visual specs:
- **GitHubOverview.**
  - An identity row: a monogram circle (`bg-github/20 text-github-300 font-black`, first letter of login) with `name ?? login` and `@login` in mono. Never show an `<img>`.
  - 4 MetricCards (accent github):
    - Contributions, sub `{restrictedContributions} private`
    - Commits
    - PRs merged, sub `of {prsOpened} opened`
    - Reviews given, sub `{approvals} approvals`
  - Calendar: `ActivityHeatmap data={activity.byDay} source="github" unit="contributions" weeks={53} endDate={meta.range.to.slice(0,10)}`.
  - Streak tiles:
    - longest streak `{days} days`, sub `formatDateShort(start)–formatDateShort(end)`
    - current streak
    - weekend share `formatPercent(weekendShare)` "on weekends"
    - busiest day
  - Languages: ShareBar. Top repos: `RankedBarList` with `label=name` (🔒 icon if private), `count = commits+prs+reviews`, sublabel `{commits} commits · {prs} PRs · {reviews} reviews`.
- **PrStatsPanel.**
  - Two tile rows:
    - Shipping: opened, merged, merge rate %, median time to merge (`{h}h`, or `{d}d` when ≥ 48h)
    - Reviewing: reviews given, approvals, changes requested, median response
  - Then three `ReceiptItem`s with captions "Fastest merge", "Slowest merge", "Biggest PR" (null → skip).
  - Then two lists: "You reviewed most" / "Reviewed you most" (login in mono; logins ending `[bot]` get the 🤖 suffix). Null → "—".
- **RubberStampGauge.**
  - `max = niceCeil(value*1.2)` (1/2/5×10^k).
  - Zones: `[0,6] meter-clean 'careful'`, `(6,60] meter-chaotic 'skimming'`, `(60,max] meter-disaster "didn't read"`.
  - Tick at 6, labelled "recommended ≈6/min".
  - Centre readout: CountUp of the value, then "lines/min".
  - A ShameStamp "APPROVED" overlaps the gauge at bottom-right.
  - Caption: "Review guidance is roughly 400 lines an hour (≈6 a minute). Your record: **{value} lines/min**."
  - Wrapped as the feature child of the `rubber-stamp` ShameCard.
- **AiCoauthorPanel.**
  - A PercentRing (`aiCoauthored/analyzed`, label "co-written with AI").
  - A list of `aiCoauthors` (name · count).
  - If `claudeHours` is set: "…plus **{claudeHours}** hours prompting Claude directly."
  - Footnote when sampled.
  - Wrapped by FeatureCard(`ai-coauthor` item, fallback "Co-Authored-By: Robots"). Hidden when `aiCoauthored === 0` and there is no item.
- **CommitCrimeWall.**
  - A police-tape strip `h-10 bg-police-tape` with a centred chip `bg-yellow-400 text-slate-950 font-black tracking-[0.3em] px-3`: "COMMIT CRIMES · DO NOT CROSS".
  - Below it, a `grid-cols-2 md:grid-cols-3 gap-5` of sticky notes: `relative bg-amber-100 text-slate-900 font-mono p-4 shadow-lg`, rotations cycling `rotate-[-2deg] rotate-[1deg] rotate-[-1deg] rotate-[2deg]`, and a pin `absolute -top-2 left-1/2 w-3 h-3 rounded-full bg-shame-3`.
  - Note body:
    - `quote ?? title` via `QuoteText` (Bleep tone light);
    - else `<Redacted tone="light"/>`;
    - the crime tag (`metric`) as a `text-[10px] uppercase tracking-wider bg-slate-900 text-amber-100 px-1.5 rounded`;
    - the label (link) in `text-xs text-slate-600` (contrast on amber-100 is about 5:1).
- **CommitWords.** `topWords` as CommandPills plus "Avg subject: **{avgSubjectLength}** chars". `shortest`/`longest` are ReceiptItems captioned "Shortest" / "Longest".
- **GhShellStrip.** Panel "gh in your terminal": `topSubcommands` pills plus chips "{adminMerges} admin merges", "{ciWatching} times watching CI", "{terminalApprovals} approvals from the CLI ({terminalLgtmApprovals} just 'lgtm')", "{forcePushes} force pushes", "{amends} amends". Chips with value 0 are hidden.
- **Graveyard mapping (GitHub).** From the `ghost-towns` item receipts:
  - `name = label`
  - `epitaph = metric`
  - `lifespan = at ? 'last push ' + formatDateShort(at) : undefined`
  - `href = url`

**GitHub chapter composition** (Sections with `source="github"`):
1. `#gh-overview`
2. `#gh-prs`: PrStatsPanel, then `rubber-stamp` ShameCard (feature) with RubberStampGauge (if the item has a metric)
3. `#gh-commits`: AiCoauthorPanel (FeatureCard), `commit-crimes` ShameCard (feature) with CommitCrimeWall, CommitWords, GhShellStrip
4. `#gh-graveyard`: FeatureCard(`ghost-towns`, fallback "Ghost Towns") → Graveyard, then a `stale-prs` ShameCard
5. `#gh-shame`: ShameGrid of `withoutIds(github.shame.items, GITHUB_BESPOKE)`

### 5.9 Finale (W3): `components/finale/`

```ts
// finale/HallOfShame.tsx: Section id="shame" (title/subtitle §4.2)
export interface HallOfShameProps { stats: Stats; av: Availability; combined: CombinedShame }
// finale/ShameMeter.tsx
export interface ShameMeterProps { score: number; label: string; size?: 'lg' | 'sm'; caption?: string /* sm: source name */; source?: SourceId }
// Gauge with zones [15 clean, 40 chaotic, 70 menace, 100 disaster], value=score, max=100;
// centre readout: CountUp score (text-6xl font-black, meterZone(score).text) + label uppercase.
// lg + score>=70 → ShameStamp(label) + wrapper motion-safe:animate-alarm; lg + score<15 → ConfettiBurst.
// finale/WrongTally.tsx
export interface WrongTallyProps { tally: CombinedShame['wrongTally']; av: Availability }
// finale/CrossSourceCallouts.tsx
export interface CrossSourceCalloutsProps { callouts: Callout[] }
// finale/ShameRow.tsx
export interface ShameRowProps { item: ShameItem; rank: number }
// finale/ShareCard.tsx: Section id="share"
export interface ShareCardProps { stats: Stats; av: Availability }
```
HallOfShame layout:
```
[ ShameMeter lg (combined) ]   [ mini: ShameMeter sm claude.shame ]  [ mini: github.shame ]   (minis only if av.multi and that block has shame)
WrongTally
CrossSourceCallouts (grid md:grid-cols-3; each a Panel with SourceIcons of involved sources + RichText body)
"Top Offenses": <ol> of ShameRow for combined.items[0..9]; button "Show full docket ({n} more)" reveals the rest
```
- **ShameRow** is `<li><a href={'#'+shameAnchorId(item)} className="flex items-center gap-4 rounded-lg px-4 py-3 hover:bg-slate-800/50 focus-visible:ring-2">`:
  - rank `#n` in `font-black tabular-nums text-slate-400 w-8`
  - SeverityPill
  - SourceBadge sm
  - title (`text-slate-100 font-semibold flex-1`)
  - stat (`font-mono {sev.text}`)

  The card expands itself through the hash logic.
- **WrongTally.**
  - Left: a CountUp of `tally.total` in `text-7xl font-black`, captioned "times you were wrong (documented)".
  - Tally-mark SVG in groups of 5 (4 verticals plus a diagonal), at most 50 marks (`+{n} more` after that). Draw each with `pathLength` 0→1, stagger 0.03, `stroke-slate-300 stroke-2`.
  - Right: `breakdown` rows `label ····· count` (dotted leader `border-b border-dotted border-slate-700 flex-1 mx-2`).
  - Under that, a two-segment bar of `claude` vs `github` using source colors, with SourceBadges as the legend. Show only the sources with a count > 0.
- **ShareCard.**
  - `aspect-[1200/630] w-full max-w-3xl mx-auto rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 via-slate-950 to-black p-8 flex flex-col justify-between`.
  - Top: "TERMINAL WRAPPED {year}" in the shell gradient text.
  - Middle: one column per present source (SourceIcon, big number, label; same values as the hero multi tiles).
  - Bottom row of chips:
    - `Shame {score}/100 · {label}`
    - `Wrong {total}×`
    - `Top offense: {combined.items[0].title}`
  - **No quotes, repo names, project names or login.**
  - The button "Copy as text" calls `navigator.clipboard.writeText(buildShareText())`. On success it shows "Copied!" for 2s. If clipboard is unavailable, show the text in a `<textarea readOnly>` that is auto-selected.
  - Text format (lines only for present data):
    ```
    My Terminal Wrapped 2026
    >_ 12,847 shell commands (#1: git)
    ✳ 1.47B Claude tokens (1,887.2 War and Peaces)
    ⑂ 1,302 GitHub contributions
    Shame score 92/100: Legendary Disaster
    Wrong 75 times. Top offense: The Yes Man.
    ```

### 5.10 `App.tsx` (W1)

```tsx
const av = getAvailability(stats);
<MotionConfig reducedMotion="user">
  <LayoutShell navItems={buildNavItems(av, stats)} version={stats.meta.version}>
    {av.chapters.length === 0 ? <EmptyState/> : <>
      <HeroSummary stats={stats} av={av} />
      {av.shell && <Chapter id="chapter-shell" source="shell" header={av.multi ? shellHeader : undefined}>
         {/* existing sections, verbatim, except: ActivityHeatmap endDate={meta.dateRange.end};
             HighlightsSection highlights={highlightsFor(stats,'shell')} */}
      </Chapter>}
      {av.claude && <ClaudeChapter claude={stats.claude!} stats={stats} av={av} number={av.chapters.indexOf('claude')+1} />}
      {av.github && <GitHubChapter github={stats.github!} stats={stats} av={av} number={av.chapters.indexOf('github')+1} />}
      {av.combined && <HallOfShame stats={stats} av={av} combined={av.combined} />}
      <ShareCard stats={stats} av={av} />
    </>}
  </LayoutShell>
</MotionConfig>
```
`EmptyState` is a small inline component in App.tsx.

---

## 6. Data rules the UI applies

### 6.1 Relative dates
Every relative date is computed against `av.referenceDate` (`meta.generatedAt`). That keeps screenshots and mock renders deterministic.

### 6.2 Number formats
- Counts use `formatNumber`. Tokens use `formatCompact`.
- `share` and `rate` are 0..1 and go through `formatPercent`.
- `ShameItem.stat` is shown verbatim through CountUpText.

### 6.3 `GitHubDataNotice` lines

| Condition | Line |
|---|---|
| `partial` | "Partial data: we hit the API budget ({apiCalls}/{maxCalls} calls). Re-run with `--gh-max-calls 120` for the full roast." |
| `skipped.length` | "Skipped: {skipped.map(humanizeId).join(', ')}." |
| `warnings` | each warning verbatim (text node) |
| `rangeClamped` | "Range clamped to {formatDateShort(range.from)} – {formatDateShort(range.to)}." |
| `cached` | chip "from cache" |
| `redactedPrivate` | chip "private repos redacted" |

### 6.4 Cross-source callouts (`lib/crossSource.ts`)

Callouts are only computed when `av.multi`. Show at most 3, in this order:

| id | Condition | Title | Body |
|---|---|---|---|
| `yes-to-everything` | `claude.embarrassing.yesMan.count >= 10` and gh has a `rubber-stamp` or `lgtm-huge` item | Consistent, At Least | You said **yes** to Claude without reading **{yes}** times and approved **{n}** PRs at superhuman speed. Same energy. |
| `angry-everywhere` | `claude.embarrassing.temper.heatedPrompts >= 3` and gh has a `temper` item | Angry Everywhere | **{c}** meltdowns at Claude, **{g}** heated comments on GitHub. The common factor is you. |
| `serial-abandoner` | claude abandoned projects + gh `ghost-towns` count ≥ 3, both > 0 | Serial Abandoner | **{a}** projects ghosted in Claude, **{b}** repos left to rot on GitHub. If a Claude project name equals the repo-name tail of a ghost-town receipt label, append: **{name}** died twice. |
| `night-shift` | at least 2 of these are > 0, with a sum ≥ 20: shell Σ`activityByHour[0..4]`, `claude.embarrassing.lateNight.prompts`, gh `late-night` count | The Night Shift | Built from the present parts: "After midnight: **{s}** commands, **{g}** commits. After 2 AM: **{c}** Claude prompts." |
| `who-wrote-this` | `github.commits.aiCoauthored > 0` and claude present | Who Wrote This? | **{pct}** of your commits were co-authored by AI, and you spent **{claude.totals.activeHours}** hours prompting Claude. |

---

## 7. Mock data and dev affordances

### 7.1 `docs/plans/mock-stats.sample.json`

W1 copies this file over `packages/web/public/stats.json`. It contains:
- **Shell:** copied from the current `public/stats.json`, with dates shifted +2 years so all three sources share 2026, `meta.sources` added, and the requested `meta.quotesIncluded` and `Highlight.source` fields included. It also adds the **missing required `parameters` and `secrets` blocks**: the current `public/stats.json` lacks them, and `App` crashes on `stats.parameters.topFlags`. The stray `streaks` key is kept; it is harmless.
- **`claude`:** the full `ClaudeStats`, with `shame` in place of `shameCards` and unified `Receipt`s. It contains 13 items (score 85, "Legendary Disaster"), masked swears (`f**k`, `s**t`, `w*f`), and the `**f**k**` highlight that exercises the parser's in-word rule.
- **`github`:** the full `GitHubStats` (login `octo-dev`, repos `acme/*`, `octo-dev/*`), with 18 shame items (score 81), a receipt with no `at`, ghost-town receipts with no `url`, and a `source:'shell'` receipt.
- **`shame`:** `CombinedShame` with 31 items, score 92, and `wrongTally` total 75 (github 55, claude 20).

Scores use the formula from request C4.

### 7.2 Dev overrides (`lib/devOverrides.ts`, wired in `useStats` only when `import.meta.env.DEV`)

| Query | Effect |
|---|---|
| `?drop=shell` | `totalCommands=0`, `distinctCommands=0`, `topCommands=[]`, `activityByDay=[]`, `meta.sources.shell=false` |
| `?drop=claude` / `?drop=github` | delete the block, set `meta.sources.*=false`, and remove that source's items from `stats.shame` (rescoring is not needed) |
| `?drop=shame` | delete `stats.shame`, `claude.shame` and `github.shame` |
| `?quotes=0` | deep-delete every `quote` key; set `meta.quotesIncluded=false` and `claude.meta.quotesIncluded=false` |
| `?gh=partial` | `partial=true`, `skipped=['commit-crimes','fix-spiral']` (remove those items), `warnings=['Search API rate limit hit; commits were sampled.']`, `prs.fastestMerge=null`, `prs.medianHoursToMerge=null` |
| `?score=N` | override `shame.score` with N and recompute `scoreLabel` from the thresholds |
| `?claude=empty` | `totals.prompts=0`, empty prompt-derived arrays, `embarrassing.*` zeroed, `shame.items=[]` |

The options combine, e.g. `?drop=shell,github&quotes=0`.

---

## 8. Contract changes requested (minimal)

| # | Change | Why | Web fallback if not done |
|---|---|---|---|
| C1 | `StatsMeta.quotesIncluded: boolean` (set from `--no-quotes`) | gh has no equivalent of `claude.meta.quotesIncluded`, so a gh-only run can't tell "withheld" from "none". | `claude?.meta.quotesIncluded ?? true` |
| C2 | `Highlight.source?: SourceId`, set by `mergeSourceStats` (shell highlights get `'shell'`) | Lets chapter headers pick their own headlines without guessing from the id. | id prefix `claude-` / `gh-`, else shell |
| C3 | **Already satisfied, keep it:** `censorWord` (analytics/text/profanity.ts) keeps the first and last letter (`f**k`, `w*f`, `b******t`). Don't change it to a bare `****`. | The UI bleep regex `/\b[a-z]\*+[a-z]{1,3}\b/i` and `parseBold`'s in-word rule depend on it. | Words masked otherwise render as plain text (no bleep) |
| C4 | Shame score in `analytics/shameScore.ts` (`computeShameScore`): `score = round(100·(1−e^(−raw/100)))` (currently /25). The combined score uses `raw / √(number of sources contributing items)`. | With /25 every active user pins at 100: the mock's Claude raw is about 190 and gh raw is 165, so both score 100 and the meter is meaningless. With the change they score 85, 81 and 92 combined. Labels and thresholds are unchanged. | none; the UI shows whatever number arrives |
| C5 | Conventions only, no type change: set `Receipt.at` on ghost-towns (pushedAt), stale-prs (createdAt) and abandoned-project receipts (lastActive). Commit receipts carry the subject in `title`. Items in `stats.shame.items` must keep the same `(source, id)` as in `claude.shame` / `github.shame`. | Tombstone dates, the crime wall, and the finale→card anchors (`shame-{source}-{id}`) | missing `at` hides the date |

Not requested: `--anonymize-projects` stays dropped, `avatarUrl` is ignored by the UI, and `github.highlights` is ignored by the UI (merge copies them into `stats.highlights`).

---

## 9. Implementation breakdown (3 parallel subagents, no overlapping files)

Each agent codes against the signatures in §5. Start order:
1. W1 lands `tailwind.config.cjs`, `lib/format.ts`, `lib/styles.ts`, `lib/shame.ts`, `components/text/*`, `components/sources/*` and `components/motion/{CountUp,ShameStamp}.tsx` **first** (its first commit).
2. W2 lands `components/shame/*` and `cards/Panel.tsx` first.
3. W3 starts with `charts/Gauge.tsx`, `PercentRing.tsx` and `lib`-free GitHub visuals.

`api/types.ts` is owned by the contract task (T0). If it isn't merged yet, W1 mirrors `analytics/models.ts` plus C1 and C2 before anything else.

| Agent | Owns (create / modify) |
|---|---|
| **W1: foundation, frame, shell, integration** | `tailwind.config.cjs`, `src/styles/globals.css`, `package.json` (test script), `tsconfig.app.json` (exclude tests), `public/stats.json` (copy of the mock), `src/api/useStats.ts`, `src/lib/{format,styles,availability,shame,highlights,icons,nav,crossSource,parseBold,bleep,devOverrides}.ts`, `src/lib/{parseBold,bleep,format}.test.ts`, `src/components/text/{RichText,QuoteText,Bleep,Redacted}.tsx`, `src/components/sources/{SourceIcon,SourceBadge}.tsx`, `src/components/motion/{CountUp,ShameStamp}.tsx`, `ConfettiBurst.tsx` (mod), `src/components/cards/MetricCard.tsx` (mod), `src/components/layout/{Chapter,ChapterHeader}.tsx`, `Nav.tsx`, `LayoutShell.tsx`, `Section.tsx` (mods), `src/components/summary/{HeroSummary,HighlightsSection}.tsx` (mods), `src/App.tsx` |
| **W2: shame system + Claude chapter** | `src/components/shame/{SeverityPill,ReceiptItem,ReceiptList,ShameCard,FeatureCard,ShameGrid,Graveyard}.tsx`, `src/components/cards/Panel.tsx`, `src/components/charts/{RankedBarList,ShareBar}.tsx`, `ActivityHeatmap.tsx`, `HourlyPatternBarChart.tsx` (mods), `src/components/claude/{ClaudeChapter,TokenShelf,ModelShare,ClaudeToolsSection,ClaudeRhythm,PolitenessVerdict,AbsolutelyRight,TriggerFinger,TypoWall,TemperSwears}.tsx` |
| **W3: GitHub chapter + finale** | `src/components/charts/{Gauge,PercentRing}.tsx`, `src/components/github/{GitHubChapter,GitHubDataNotice,GitHubOverview,PrStatsPanel,RubberStampGauge,AiCoauthorPanel,CommitCrimeWall,CommitWords,GhShellStrip}.tsx`, `src/components/finale/{HallOfShame,ShameMeter,WrongTally,CrossSourceCallouts,ShameRow,ShareCard}.tsx` |

Note for the gh CLI task T7: do **not** edit `packages/web/public/stats.json`; W1 owns it.

### Acceptance (whoever integrates last runs these)
- `pnpm --filter terminal-wrapped-web build` and `lint` pass. `pnpm --filter terminal-wrapped-web test` passes (parseBold, bleep and format cases from §5.2).
- `grep -r dangerouslySetInnerHTML packages/web/src` returns nothing. Every `target="_blank"` has `rel="noopener noreferrer"`.
- `pnpm dev:web` renders without console errors for each of:
  - `/` (all sources)
  - `?drop=claude,github` (must look like today's app plus the Share card)
  - `?drop=shell`
  - `?drop=shell,github`
  - `?drop=shell,claude`
  - `?quotes=0`
  - `?gh=partial`
  - `?drop=shame`
  - `?score=8` (confetti)
  - `?claude=empty`
- Clicking a finale ShameRow scrolls to the card, expands its receipts and flashes it, including cards hidden behind "Show more".
- With reduced motion emulated in DevTools: no confetti, stamps, alarm or count-ups (final values shown), and receipts still expand.
- Keyboard only: Tab reaches every receipts toggle and link; Enter/Space toggles.
