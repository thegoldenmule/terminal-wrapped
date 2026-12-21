# GitHub Wrapped

A year of your GitHub history, played back Spotify Wrapped style, with the commentary nobody asked for. GitHub Wrapped reads your GitHub activity and turns it into tap-through stories: the busiest days, your monthly favourite repos, what Claude Code noticed about you, your habits grouped by theme, a shame score, your GitHub personality, and share cards built to be screenshotted. Every slide is sarcastic. None of it is straight stats.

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

Each slide appears only when its data exists, so a full year runs 12 to 16 slides and a light one fewer.

1. **Cold open.** "GitHub Wrapped {year}", @you, "We read the whole year. You weren't careful." and a button: "Review self-worth".
2. **Episodes.** The opening line ("3,209 contributions. Half in 39 days.") over your contribution calendar, with the busiest days lit.
3. **The Announcement.** A parody professional-network post: "1,234 blindly merged pull requests taught me 3 things about B2B sales:", cut off at "…see more". The number is your unreviewed self-merges; if that is only a sample, it is all your merges, and "blindly" goes. Liked by Claude, Codex, Gemini and 0 humans.
4. **Claude slides.** Up to three kinds of funny things you typed at Claude Code, one slide each under a huge title: a poster that turns through your prompts, a chat with Claude's reply, or a terminal log of Claude calling a tool named Human ("You are Claude's favorite tool call." "Good boy."). Your shortest orders, *Minimum Viable Management*, have no slide for now; they are still on the full page. After the first comes *Don't worry.*: a word cloud of every word you misspell at Claude, and an achievement for it, which you can share on LinkedIn.
5. **Your habits.** A few one-joke slides (every unreviewed self-merge, the fastest merge) spread between one slide per theme that has anything in it: *Self-Service*, *Vibe Coding Best Practices*, *In Writing* and *The Graveyard*. A theme leads with its worst offense and up to two "Also:" lines, with a **Brag about this** share button; *Vibe Coding Best Practices* is a rulebook with every rule you broke struck out, *In Writing* is your longest confirmed run of fixes that fixed the fix before them, drawn as a git log that goes in circles, and *The Graveyard* is just tombstones: your ghost repos, your rotting PRs and the reviews you ignored. A spotless year gets one slide instead: "Nothing to report."
6. **The Reveal.** Your class, as a collectible card that flips over: "The Undertaker", with your shame score as its power, a rarity to match, and your New Year's resolution as its only quest. The worse the year, the shinier the foil.
7. **Your badges.** Go on and the same card turns over: a badge for everything we noticed, best first, in gold, silver and bronze. Pick one to see what you did to earn it.
8. **Share.** Any slide you just saw, as an image signed with your handle: pick one from the row of thumbnails, then save it, copy it, or copy a humblebrag to go with it. There is a highlights card too. **Brag about this** on a slide brings you here with that slide picked.

**Show me the damage** (on the last slide, or `#/all`) shows the whole thing on one scrolling page: every offense with all its receipts, the data notes, and footnotes for anything that comes from a sample.

## What each source feeds

| Source | Where it reads from | What it feeds | Skip with |
|---|---|---|---|
| GitHub (required) | your [`gh`](https://cli.github.com/) CLI, using its login | the story, every offense, the score, the persona, the share images | `--no-gh` (leaves only the Claude slides) |
| Claude Code | `~/.claude/projects/**/*.jsonl` (or `--claude-dir`) | the Claude slides only: your funniest prompts and your misspellings, never metrics | `--no-claude` |
| Shell history | `[historyPath]`, or auto-detected from `$SHELL` | a few GitHub jokes only: `gh pr merge --admin`, approving PRs from the terminal, watching CI, `git push --force` | `--no-shell` |

GitHub Wrapped needs GitHub. Without GitHub data and Claude sightings it exits with `Nothing to make fun of yet. GitHub Wrapped needs GitHub: install gh and run 'gh auth login'.` Shell history alone is not enough.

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
| `--gh-max-calls <n>` | Max GitHub API calls (default 150) |
| `--gh-deep` | Enable expensive GitHub detectors (review-thread replies, per-commit CI) |
| `--gh-refresh` | Ignore cached GitHub responses |
| `--no-gh-cache` | Don't read or write the GitHub response cache |
| `--gh-redact-private` | Replace private repo names with aliases and drop their titles and links (use before sharing) |
| `--no-claude` | Skip Claude Code transcripts (no Claude slides) |
| `--claude-dir <path>` | Claude config dir (contains `projects/`) or the projects dir itself |
| `--no-shell` | Skip shell history |
| `--no-quotes` | Omit every quoted snippet (prompts, misspellings, comments, commit messages) |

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
- **Misspellings are single words.** A word is listed only when it is one slip away from an everyday English word, so names, secrets and client terms stay out. The rest of the prompt is never emitted, and the words show only on their slide and in its image, if you share it.
- **Quotes are sanitized** (secret redaction, email masking, profanity masking, 140-character cap). `--no-quotes` drops them entirely.
- **Images of slides** show what the slide shows, and you see them before you share them: your prompts, your misspellings, public repo names, pull request titles and commit subjects. Anything from a private repo is left out.
- **The highlights card** and the copied text never include repo names, receipts, other people's logins or any quote.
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

See [`packages/web/README.md`](./packages/web/README.md) for the page's dev overrides, and `docs/plans/sarcastic-deck.md` for the deck and its voice.
