# GitHub Wrapped

Your year on GitHub as a slideshow, Spotify Wrapped style, with the commentary nobody asked for. It counts your ghost repos, your 13-second merges and your force pushes, assigns you a class, and hands you badges for all of it. Every slide is sarcastic. None of it is straight stats.

It runs on your machine and reads GitHub through your own `gh` login.

![The class card: The Undertaker, a Legendary Disaster with a score of 90](./docs/screenshots/class-card.webp)

| | |
|---|---|
| ![Three tombstones: 57 ghost repos, 23 PRs rotting, 31 reviews ignored](./docs/screenshots/graveyard.webp) | ![2026 Vibe Coding Best Practices, ticked off, with Work-life balance crossed out. Fully compliant.](./docs/screenshots/best-practices.webp) |
| ![A word cloud of misspelled words under a gold sticker, "Acheivement Unlokced: #1 spell-ist"](./docs/screenshots/misspellings.webp) | ![Your most thorough review: a pull request merged 13 seconds after opening](./docs/screenshots/pull-request.webp) |

The data in the pictures is invented. Yours won't be. [The website](https://thegoldenmule.com/terminal-wrapped/) has a one-line install, and would like to know if you are square or AI-pilled.

## Run it

You need [Node](https://nodejs.org/) 22.13 or newer, [pnpm](https://pnpm.io/installation) and [`gh`](https://cli.github.com/), the GitHub CLI.

```bash
# Sign in to GitHub once, if you haven't
gh auth login

git clone https://github.com/thegoldenmule/terminal-wrapped
cd terminal-wrapped
pnpm install
pnpm build

# The last 365 days, opened in your browser. Ctrl-C stops it.
pnpm cli
```

Pass options straight after `pnpm cli`, with no `--` in between (pnpm would pass it on, and the CLI would read your first option as a file path):

```bash
pnpm cli --year 2025
pnpm cli --no-quotes --gh-redact-private
```

The package and binary are still called `terminal-wrapped`, after an earlier life. It is not on npm; run it from this repo.

## The slides

Full-screen, one idea each. Tap the right side (or press → / Space) to go on, the left side (or ←) to go back, or swipe. Nothing advances on its own. The URL keeps your place (`#/7`), so reload and Back work.

Each slide appears only when its data exists, so a full year runs 11 to 15 slides and a light one fewer.

1. **Cold open.** "We read the whole year. You weren't careful." The button says "Review self-worth".
2. **Episodes.** "3,209 contributions. Half in 39 days." Your contribution calendar, with the busiest days lit.
3. **The Announcement.** Your year as a professional-network post: "1,234 blindly merged pull requests taught me 3 things about B2B sales:", cut off at "…see more". Liked by Claude, Codex, Gemini and 0 humans. The number is your unreviewed self-merges; if that is only a sample, it is all your merges, and "blindly" goes.
4. **What Claude noticed.** Up to three slides of funny things you typed at Claude Code: a poster of your prompts, a chat, or a terminal log of Claude calling a tool named Human. "Good boy." Then *Don't worry.*: a word cloud of the words you misspell at Claude, and an achievement for it.
5. **Your habits.** Your fastest merge, with the pull request itself, among one slide per theme that has anything in it:
   - *Self-Service*: approvals faster than humanly readable, and friends.
   - *Vibe Coding Best Practices*: a checklist of the practices you follow, such as "If git objects, --force.", each ticked and stamped with your number. "Work-life balance" is crossed out. "Fully compliant."
   - *In Writing*: your longest run of fixes that fixed the fix before them, as a git log that goes in circles.
   - *The Graveyard*: tombstones for your ghost repos, your rotting PRs and the reviews you ignored.

   A spotless year gets one slide instead: "Nothing to report."
6. **The Reveal.** Your class, as a collectible card: your shame score is its power, and your New Year's resolution is its only quest. The worse the year, the shinier the foil.
7. **Your badges.** The same card, turned over ([picture](./docs/screenshots/badges.webp)): a badge for everything we noticed, best first, in gold, silver and bronze. Pick one to see what you did to earn it.
8. **Share.** Save or copy any slide as an image signed with your handle, copy a humblebrag to go with it, or save the whole deck as a PDF that LinkedIn shows as a slideshow. **Brag about this** on a slide brings you here with that slide picked.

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
- **Images of slides**, and the PDF made of them, show what the slides show, and you see them before you share them: your prompts, your misspellings, public repo names, pull request titles and commit subjects. Anything from a private repo is left out.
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
