# GitHub Wrapped

Your year on GitHub, wrapped and roasted. GitHub Wrapped reads a year of your GitHub history and plays it back as tap-through stories, Spotify Wrapped style: the story of your year, a few things Claude Code noticed about you, your worst offenses ranked, a shame score, your GitHub personality, and share cards built to be screenshotted.

![Screenshot](./screenshot.png)

> `screenshot.png` still shows the old shell-history dashboard and needs retaking.

The package and binary are still called `terminal-wrapped`. It is not published to npm; run it from this repo.

## Quick Start

```bash
pnpm install
pnpm build

# Sign in to GitHub once, if you haven't
gh auth login

# Run it: the last 365 days, opened in your browser
pnpm cli
```

Pass options straight after `pnpm cli`, with no `--`:

```bash
pnpm cli --year 2026
pnpm cli --no-quotes --gh-redact-private
```

pnpm passes a literal `--` through to the CLI, which then reads the first option as the shell history path. Use `pnpm cli [options]`, not `pnpm cli -- [options]`.

## The page

Full-screen slides, one idea each, in bold colour blocks. Tap the right side (or press → / Space) to go on, the left side (or ←) to go back, or swipe. Nothing advances on its own. The URL keeps your place (`#/7`), so reload and Back work.

1. **Intro.** The year in huge type, @you and the exact dates.
2. **Your year.** One opening line ("3,209 contributions. Half of them in 39 days."), your contribution calendar with numbered marks, then one slide per moment in up to five chapters: *The Quiet Bits* (silences and quiet months), *Your Favourites* (which repo led each month), *Peak You* (peak days, PR jumps), *In Writing* (what your commit messages admit) and *What You Left Behind* (old repos, closed PRs).
3. **Claude has notes.** Three to five of your funniest Claude Code prompts, one per slide, each with a dry remark from Claude. **Hide this** takes one out of the deck and off the share cards.
4. **The roast.** Your top three offenses get a slide each, with a giant number, the best receipt (with a link) and a **Share this** button; the rest share one slide.
5. **Shame score** and **your GitHub personality** ("The Undertaker, with a side of The Outlaw"), plus your New Year's resolution.
6. **Share.** Summary, Story or one offense, as a PNG or text. Your handle and quotes are left off unless you tick them.

**See everything** (top right, or `#/all`) shows the whole thing on one scrolling page: every offense with all its receipts, the data notes, and footnotes for anything that comes from a sample.

## What each source feeds

| Source | Where it reads from | What it feeds | Skip with |
|---|---|---|---|
| GitHub (required) | your [`gh`](https://cli.github.com/) CLI, using its login | the story, every offense, the score, the persona, the share cards | `--no-gh` (leaves only the Claude slides) |
| Claude Code | `~/.claude/projects/**/*.jsonl` (or `--claude-dir`) | the "Claude has notes" slides only: your funniest prompts, never metrics | `--no-claude` |
| Shell history | `[historyPath]`, or auto-detected from `$SHELL` | a few GitHub jokes only: `gh pr merge --admin`, approving PRs from the terminal, watching CI, `git push --force` | `--no-shell` |

GitHub Wrapped needs GitHub. Without GitHub data and Claude sightings it exits with `GitHub Wrapped needs GitHub. Install gh and run 'gh auth login'.` Shell history alone is not enough.

The default period is the last 365 days. `--year`, `--since` and `--until` change it; a range longer than a year is cut to its last 365 days. Large accounts are read as a sample spread across every month, and any number from a sample is marked `*` with a footnote saying how much was read.

## Options

| Flag | Description |
|---|---|
| `[historyPath]` | Shell history file (optional; auto-detected). Used only for jokes about your gh and git habits |
| `--year <n>` | Wrap a calendar year (default: the last 365 days) |
| `--since <date>` / `--until <date>` | Custom range (`YYYY-MM-DD`, local time, inclusive) |
| `--json <path>` | Write the stats JSON instead of starting the UI |
| `--port <n>` / `--no-open` / `--verbose` | UI server port, don't open the browser, verbose logs |
| `--limit <n>` | Max shell history commands to parse (default 50000) |
| `--no-gh` | Skip GitHub |
| `--gh-user <login>` | Wrap someone else's public activity. Their page skips your shell history and your Claude sessions |
| `--gh-max-calls <n>` | Max GitHub API calls (default 60) |
| `--gh-deep` | Enable expensive GitHub detectors (review-thread replies, per-commit CI) |
| `--gh-refresh` | Ignore cached GitHub responses |
| `--no-gh-cache` | Don't read or write the GitHub response cache |
| `--gh-redact-private` | Replace private repo names with aliases and drop their titles and links (use before sharing) |
| `--no-claude` | Skip Claude Code transcripts (no Claude slides) |
| `--claude-dir <path>` | Claude config dir (contains `projects/`) or the projects dir itself |
| `--no-shell` | Skip shell history |
| `--no-quotes` | Omit every quoted snippet (prompts, comments, commit messages) |

```bash
pnpm cli --year 2025                         # a calendar year
pnpm cli --since 2026-03-01 --until 2026-05-31
pnpm cli --gh-user octocat --gh-max-calls 120
pnpm cli --json stats.json                   # no UI
pnpm cli:help                                # every option
```

## Privacy

- **Everything stays on your machine.** The only network traffic is your own `gh` CLI talking to GitHub. The page makes no network requests and loads no external assets. There is no telemetry and no LLM.
- **The UI is served on `127.0.0.1` only**, from a temp directory.
- **Claude sightings are filtered hard.** A prompt is only eligible if it is short, single-line, typed by you, made of common words, and free of names, paths, URLs, numbers, secrets and sensitive topics. Anything doubtful is dropped, not redacted. Project names, session ids and paths are never emitted.
- **Quotes are sanitized** (secret redaction, email masking, profanity masking, 140-character cap). `--no-quotes` drops them entirely.
- **Share cards** never include repo names, receipts, other people's logins, your handle or quotes unless you opt in on the page.
- **`--json` output can contain private repository names and titles.** Use `--gh-redact-private` before sharing it.
- GitHub responses may be cached for 12 hours in your user cache directory (files are `0600`); disable with `--no-gh-cache`.

## Development

```bash
pnpm dev:web      # Vite dev server with a mock stats.json (packages/web/public/stats.json)
pnpm build:web    # React app
pnpm build:cli    # CLI + copy the web build into it
pnpm test         # all tests

# Offline end-to-end with fixtures (--no-shell keeps your own shell history out)
pnpm cli --no-shell --claude-dir packages/cli/src/claude/__fixtures__ \
  --gh-fixtures packages/cli/src/github/__fixtures__/graphql --json /tmp/out.json
```

See [`packages/web/README.md`](./packages/web/README.md) for the page's dev overrides, and `docs/plans/roast-contract.md` for the design.
