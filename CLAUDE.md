# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

GitHub Wrapped is a CLI that roasts a year of your GitHub history, Spotify Wrapped style. It reads GitHub through the user's `gh` CLI, picks a few funny sightings (prompts) from Claude Code transcripts, uses shell history only to feed a few GitHub jokes, and serves animated tap-through stories locally, sarcastic on every slide: cold open → Episodes → The Announcement → Claude slides (≤3; Minimum Viable Management is parked) with the misspellings word cloud after the first → solo jokes interleaved with themed offense slides → The Reveal → its badges (the same card, turned over) → Share, plus a "See everything" page ("The full damage."). Spec: `docs/plans/sarcastic-deck.md`.

The package name (not published to npm), bin, temp dir and cache dir are still `terminal-wrapped`. The log prefix is `[github-wrapped]`.

## Git

All work is always done in `main`. Commit directly to `main`; don't create feature branches or work on another branch unless the owner asks for one.

## Commands

```bash
# Install dependencies
pnpm install

# Build everything (web first, then CLI copies web build)
pnpm build

# Build individual packages
pnpm build:web    # Build React app
pnpm build:cli    # Build CLI + copy web assets

# Development
pnpm dev:web      # Vite dev server at localhost:5173, serving the mock packages/web/public/stats.json

# Run the CLI. Pass options directly: no `--`. pnpm passes a literal `--` through,
# and the CLI then reads the first option as the shell history path.
pnpm cli [historyPath] [options]
pnpm cli:help

# Tests (CLI: node:test via tsx, colocated *.test.ts; web: src/lib/*.test.ts and src/share/*.test.ts)
pnpm test

# Offline end-to-end with fixtures (--no-shell keeps this machine's shell history out, so output is reproducible)
pnpm cli --no-shell --claude-dir packages/cli/src/claude/__fixtures__ \
  --gh-fixtures packages/cli/src/github/__fixtures__/graphql --json /tmp/out.json
```

## Architecture

**Monorepo with pnpm workspaces:**
- `packages/cli` - Node.js CLI (package name `terminal-wrapped`; not published to npm)
- `packages/web` - React SPA (built assets copied into CLI for distribution)
- `site/` - the website, plain HTML/CSS/JS with no build step, published to GitHub Pages by `.github/workflows/pages.yml`. Relative links only (it lives under `/terminal-wrapped/`), except the link-preview tags. Its two class cards are copied by hand from the app (`ClassCard`, `ClassEmblem`, `persona.ts`), with invented scores
- `docs/screenshots/` - the README's pictures: the mock data, never real data

**CLI Flow** (`src/index.ts` → `src/cli.ts`):
1. Parse args with `commander`
2. Parse shell events (a failure is verbose-only unless the path was explicit)
3. GitHub (`buildGitHubStats`) and testimony (`loadTestimony`) in parallel
4. Assemble `Stats`; exit 1 only when there is no GitHub data and no testimony
5. Either write JSON (`--json`) or copy the web build to a temp dir, write `stats.json`, start Express (`src/server/`) and open the browser

**Data sources:**
- **GitHub** (`src/github/`), the story. GraphQL with REST fallback and a call budget (default 150), read in monthly windows spread across the period. One population per number: commits come only from git history (`fetch/commitHistory.ts`: non-merge, default branches, each once), never from commit search or the contributions count; anything not read to its end is `basis: 'sample'` with a footnote; answers GitHub cut short are never cached. Follow-ups after the lists: who else works in a repo (`repoPeople.ts`), checks as they stood at the merge (`mergeChecks.ts`), the diffs of at most 40 fixes that may be a loop (`fetch/fixLoop.ts`). Produces `stats.github`: totals, calendar, the story (`github/story/`), ranked charges (`github/detectors/`, `analytics/shameScore.ts`), persona (`analytics/persona.ts`). Period rules in `github/range.ts` (default: last 365 days).
- **Claude Code** (`src/claude/`): `~/.claude/projects/**/*.jsonl` → `stats.testimony`, 3–5 sightings (funny prompts) behind a strict safety gate. Never metrics, except the Minimum Viable Management `tally` (counts only). Also `testimony.misspellings` (`src/claude/misspellings.ts`): words one slip away from exactly one everyday English word, accuracy before recall. Its word lists (`src/claude/data/englishWords.ts`) are generated from SCOWL by `scripts/build-word-lists.mjs`; don't edit them by hand. A correct word reported as a misspelling goes in `NOT_MISSPELLINGS`.
- **Shell history** (`src/history/`, `github/shellSignals.ts`): only feeds GitHub charges (admin merges, terminal approvals, CI watching, force-push receipts). Never emitted on its own.
- Shared text heuristics (typos, profanity, tone, sanitizeQuote) in `src/analytics/text/`; every quoted snippet goes through `sanitizeQuote`/`redactSecrets`.
- Design: `docs/plans/roast-contract.md` wins over every other doc in `docs/plans/`.

**Web App** (`packages/web`, see its README):
- Fetches `/stats.json` via `useStats`; renders with `motion/react` inside `MotionConfig reducedMotion="user"` (reduced motion → instant slide changes, final count-up values).
- Spotify-Wrapped-style tap-through stories, sarcastic on every slide; never says "roast" and no trial words in anything the page shows (internal identifiers like `testimony`, `chargeId`, tier `'count'` stay). Deck order (`src/lib/slides.ts`, `buildSlides`; each slide only when its data exists): cold open → Episodes (opening over the calendar, busiest days lit) → The Announcement (`lib/announcement.ts`, "n blindly merged pull requests taught me 3 things about B2B sales:" with the exact `cowboy-merge` count, else `prsMerged` and no "blindly", cut off at "…see more", liked by Claude, Codex, Gemini and 0 humans) → up to 3 Claude slides (the sighting title as the huge headline; layouts poster, chat, terminal by position; types in `PARKED_SIGHTINGS`, now Minimum Viable Management, get no slide and nothing moves up into the gap), with the misspellings slide right after the first of them, or after The Announcement when there are none (`MisspellingsSlide`, always ink, at least 8 words, no counts; its achievement, "Acheivement Unlokced" / "#1 spell-ist", a sticker turned a few degrees over the cloud with its own share link, placed by `lib/badgeSpot.ts` so it never covers the biggest word, is misspelled on purpose; cloud layout in `lib/wordCloud.ts`) → the offense section (`lib/themes.ts`, `offenseSection`: solos cowboy-merge (its number is every unreviewed self-merge, not only those in shared repos; in `PARKED_SOLOS`, so no slide for now and nothing in its place), blink-merge interleaved with the themes Self-Service, Vibe Coding Best Practices, In Writing, The Graveyard; or "Nothing to report." when there is no offense at all; `ai-coauthor`, `lgtm-huge`, `ghosted-issues`, `rejected-issues` and `changes-requested` have no slide; The Graveyard is one to three tombstones, `GraveyardSlide`, always the `night` palette theme, stones picked in `lib/graveyard.ts`: ghost repos, rotting PRs, ignored reviews, and no text but their stats, "RIP" and the buttons) → The Reveal (`RevealSlide`: the persona as a foil game card on the dark `arena` theme, no side persona, kicker or callbacks; `lib/gameCard.ts`, `styles/classCard.css`; the next slide is the same card turned over to a badge per offense, metal by `tier`, plus the misspellings' sticker; both slides have `frame: 'reveal'`, so one `RevealSlide` stays mounted and takes its side from the slide: `BadgeSide`, `BadgeIcons`, `lib/badges.ts`, and a new offense id needs an icon and a field colour there) → Share (`ShareSlide`: any slide as an image, picked from a row of thumbnails, or the highlights card; opens on The Reveal, or on the slide whose "Brag about this" led there; never asks about privacy or "exposure"). Without GitHub: cold open → `gh auth login` → Claude. The page's own copy is in `src/lib/copy.ts`; story/offense/persona text comes from the CLI unchanged. `components/deck/` is the deck shell, `components/deck/slides/` the slides, `components/all/AllView` the "See everything" page; `share/**` is sharing: images of slides are the real slide components, rendered in a hidden frame with reduced motion and drawn through an SVG `foreignObject` (`studio.ts`, `stage.ts`, `snapshot.ts`; mark what only makes sense live with the class `live-only`), only ever from `publicOnly` stats (`lib/imageStats.ts`), so nothing from a private repo is in one; the drawn cards (`layout.ts`) and the copied text never have a repo name or a quote.
- Routes: `#/N` = slide N (reload and Back keep your place), `#/all` = See everything ("The full damage."), `#charge-{id}` = See everything at that offense (expand, scroll, focus, flash).
- Colours come from per-slide themes in `src/lib/palette.ts`, applied as CSS variables (`--bg`, `--fg`, `--muted`, `--panel`, `--line`, …) that Tailwind's `bg`/`fg`/`muted`/`panel`/`line`/`accent`/`shape` point at (no opacity modifiers on those). Text must stay ≥ 4.5:1 (`palette.test.ts`). System fonts only.
- Never use `dangerouslySetInnerHTML`; render `**bold**` via `components/text/RichText`. Links only from `Receipt.url`, with one exception: the fixed LinkedIn share URLs (`linkedInShareUrl` in `src/lib/linkedInShare.ts`) on the Announcement slide, carrying only the post text, on the misspellings achievement, carrying only "Acheivement Unlokced 🏆 #1 spell-ist" (`ACHIEVEMENT_POST`), and "Open LinkedIn →" on the Share slide once the slideshow is saved, carrying a humblebrag under the copied text's rules: no repo name, no quote (`slideshowText` in `src/share/data.ts`).
- `packages/web/src/api/types.ts` is a byte-identical copy of `packages/cli/src/analytics/models.ts` — keep in sync
- Dev overrides on the Vite dev server: `?slide=N`, `?drop=github|claude`, `?quotes=0`, `?gh=partial|rest`, `?quiet=1`, `?charges=0`, `?viewer=0`, `?score=N`

**Build Pipeline:**
The CLI build script (`pnpm build:cli`) runs TypeScript compilation then executes `scripts/copy-web-build.mjs` to copy `packages/web/dist` → `packages/cli/assets/web-build`.

## Key Types

`Stats` - `meta`, optional `github: GitHubStats`, optional `testimony: Testimony`
`GitHubStats` - `meta` (period, coverage, partial…), `totals`, `calendar`, `story: GitHubStory`, `shame: ShameReport`
`ShameItem` - one offense: `title`, `stat`, `summary`, `shareLine`, `receipts`, `basis` (`exact` | `sample` + `footnote`), `rank`, `tier` (count / charge / misdemeanor); `fix-spiral` also has `loop`, the subjects and times of the fixes in it (oldest first, at most 12; absent under `--no-quotes`, never on share cards). That offense needs each fix to change lines the fix before it wrote (`github/fixLoop.ts`); no diffs, no offense
`Receipt` - the proof behind an offense, rendered as text only
`Sighting` - one funny Claude Code prompt, with Claude's one-line remark; `quotes` lists every gated prompt of that type (best first, at most 8, starting with `quote`; absent under `--no-quotes`, never on share cards). Minimum Viable Management (≤4 words, ≥20 tool calls) also has `quoteToolCalls` (aligned with `quotes`, absent with them) and `tally` (`count`, `words`, `toolCalls` over every prompt of the type, gated out or not; counts only, so kept under `--no-quotes`); neither goes on share cards
`Misspelling` - `word` as typed, `fix` (always an everyday dictionary word), `count`; at most 60 in `testimony.misspellings`; absent under `--no-quotes`, never on share cards or in copied text, and the count is never shown
`CommandEvent` - normalized shell history entry (input only)
