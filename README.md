# Terminal Wrapped

Spotify Wrapped, but for your terminal. Analyze your shell history, your Claude Code sessions and your GitHub activity, and get a beautiful, animated visualization of your habits — plus a hall of shame for the embarrassing parts.

![Screenshot](./screenshot.png)

## Quick Start

```bash
# Install dependencies
pnpm install

# Build everything
pnpm build

# Run it (defaults to ~/.zsh_history)
pnpm cli:zsh
```

Your browser will open with an animated dashboard showing:
- Your most-used commands
- Favorite flags and options
- Activity patterns by hour
- Command categories breakdown
- **Your dirty little secrets** (exposed credentials in your history)
- Personalized highlights and achievements
- Claude Code stats: tokens burned, models, tools, projects — and the times you lost your temper, admitted you were wrong, interrupted Claude, or typed `fucntion` again
- GitHub stats: PRs, reviews, commits, streaks — and the PRs you approved without reading, the red builds you merged, the reverts, and the repos you haven't touched in months
- A combined **shame score** across all sources

## Data Sources

Every source is optional. Terminal Wrapped uses whatever it can find and only fails if **every** enabled source comes up empty.

| Source | Where it reads from | Default range | Skip with |
|---|---|---|---|
| Shell history | `[historyPath]`, or auto-detected from `$SHELL` (`~/.zsh_history`, `~/.bash_history`, fish history) | all history | `--no-shell` |
| Claude Code | `~/.claude/projects/**/*.jsonl` (override with `--claude-dir`) | all transcripts | `--no-claude` |
| GitHub | your local [`gh`](https://cli.github.com/) CLI, using its existing login | rolling last 365 days | `--no-gh` |

`--year`, `--since` and `--until` apply the same range to all three sources. If GitHub isn't available (no `gh`, or not logged in), it is skipped with a one-line note.

```bash
# Everything, auto-detected
pnpm cli

# Only Claude Code + GitHub
pnpm cli -- --no-shell

# Only shell history (the original behaviour)
pnpm cli -- ~/.zsh_history --no-claude --no-gh

# Claude transcripts from a non-default location
pnpm cli -- --claude-dir /path/to/.claude

# Someone else's public GitHub activity, with a bigger API budget
pnpm cli -- --gh-user octocat --gh-max-calls 120
```

## Other Shells

```bash
# Bash
pnpm cli -- ~/.bash_history

# Fish
pnpm cli -- ~/.local/share/fish/fish_history

# Any history file
pnpm cli -- /path/to/history
```

## Options

```bash
# Export stats as JSON instead of launching the UI
pnpm cli:zsh --json stats.json

# Filter by year
pnpm cli:zsh --year 2024

# Verbose output
pnpm cli:zsh --verbose

# See all options
pnpm cli:help
```

| Flag | Description |
|---|---|
| `[historyPath]` | Shell history file (optional; auto-detected) |
| `--year <n>` / `--since <date>` / `--until <date>` | Date range for all sources (`YYYY-MM-DD`, local time, inclusive) |
| `--limit <n>` | Max shell commands to parse (default 50000) |
| `--json <path>` | Write stats JSON instead of starting the UI |
| `--port <n>` / `--no-open` / `--verbose` | UI server port, don't open the browser, verbose logs |
| `--no-shell` | Skip shell history |
| `--no-claude` | Skip Claude Code transcripts |
| `--claude-dir <path>` | Claude config dir (contains `projects/`) or the projects dir itself |
| `--no-gh` | Skip GitHub |
| `--gh-user <login>` | Analyze another user's public activity (default: the `gh` user) |
| `--gh-max-calls <n>` | Max GitHub API calls (default 60) |
| `--gh-deep` | Enable expensive GitHub detectors (review-thread replies, per-commit CI) |
| `--gh-refresh` | Ignore cached GitHub responses |
| `--no-gh-cache` | Don't read or write the GitHub response cache |
| `--gh-redact-private` | Replace private repo names with aliases and drop their titles/links (use before sharing screenshots) |
| `--no-quotes` | Omit every quoted snippet (prompts, comments, commit messages) from the output |

## Privacy

- **Everything stays on your machine.** Shell history and Claude transcripts are read locally; nothing is uploaded. The only network traffic is your own `gh` CLI talking to GitHub (or your GitHub Enterprise host). There is no telemetry.
- **The UI is served on `127.0.0.1` only**, from a temp directory.
- **Quotes are sanitized.** Any quoted snippet is passed through secret redaction (tokens, keys, passwords, credentials in URLs), email masking, home-directory shortening and profanity masking, and is capped at 140 characters. Use `--no-quotes` to drop them entirely.
- **Claude Code:** only your own prompts are analyzed. Tool outputs, file contents, assistant text and full paths are never emitted; projects are shown by folder name.
- **GitHub:** PR/issue bodies are not stored — only titles, your own review/comment/commit text (as sanitized quotes) and other people's logins. GitHub responses may be cached for 12 hours in your user cache directory (files are `0600`); disable with `--no-gh-cache`.
- **`--json` output can contain private repository names and titles.** Use `--gh-redact-private` before sharing it.

## What It Detects

- **Top Commands**: Your most-used commands ranked
- **Favorite Flags**: The options you reach for most (`-la`, `--verbose`, etc.)
- **Activity Patterns**: When you're most active in the terminal
- **Categories**: Git, Docker, navigation, file operations, and more
- **Secrets**: GitHub tokens, AWS keys, database URLs, and other credentials that shouldn't be in plain text (with appropriate shaming)
- **Claude Code shame**: meltdowns and swearing, "you're right" admissions, interruptions and rejected tool calls, typos, abandoned projects, 3 AM prompting, rage retries, "fix it" prompts that burned 50k tokens
- **GitHub shame**: rubber-stamp approvals, merged-while-red, reverts, stale and forever-draft PRs, ghost-town repos, lazy/desperate commit messages, fix-commit spirals, typos, temper, AI co-authors

## Development

```bash
# Dev server for the web UI
pnpm dev:web

# Build CLI only
pnpm build:cli

# Build web only
pnpm build:web

# Tests (node:test via tsx)
pnpm test
```
