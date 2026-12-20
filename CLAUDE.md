# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Terminal Wrapped is a CLI tool that generates Spotify Wrapped-style statistics from shell history files. It parses history (zsh/bash/fish), computes analytics, and serves an animated React visualization locally.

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
pnpm dev:web      # Start Vite dev server at localhost:5173

# Run the CLI
pnpm cli -- [historyPath] [options]
pnpm cli:help

# Tests (CLI: node:test via tsx, colocated *.test.ts; web: lib/*.test.ts)
pnpm test

# Offline end-to-end with fixtures for every source
pnpm cli -- --claude-dir packages/cli/src/claude/__fixtures__ \
  --gh-fixtures packages/cli/src/github/__fixtures__/graphql --json /tmp/out.json
```

## Architecture

**Monorepo with pnpm workspaces:**
- `packages/cli` - Node.js CLI (published as `terminal-wrapped` on npm)
- `packages/web` - React SPA (built assets copied into CLI for distribution)

**CLI Flow:**
1. Parse CLI args with `commander` (`src/index.ts` → `src/cli.ts`)
2. Read and parse shell history file (`src/history/`)
3. Compute statistics (`src/analytics/`)
4. Either write JSON (`--json`) or:
   - Copy web build to temp dir
   - Write `stats.json`
   - Start Express server (`src/server/`)
   - Open browser

**Data sources** (each optional; fatal only if all are empty), merged in `analytics/merge.ts`:
- Shell history (`src/history/`, `src/analytics/`)
- Claude Code transcripts (`src/claude/`): reads `~/.claude/projects/**/*.jsonl` → `stats.claude`
- GitHub via the user's `gh` CLI (`src/github/`): GraphQL with REST fallback, call budget → `stats.github`
- Shared text heuristics (typos, profanity, tone, sanitizeQuote) in `src/analytics/text/`; every quoted
  snippet goes through `sanitizeQuote`/`redactSecrets`. Cross-source shame lives in `stats.shame`.
- Design docs: `docs/plans/` (shared-contract.md wins over the per-source specs).

**Web App:**
- Fetches `/stats.json` from local server via `useStats` hook
- Renders animated visualizations with `motion/react` (Framer Motion)
- Styled with Tailwind CSS
- Never use `dangerouslySetInnerHTML`; render `**bold**` via `components/text/RichText`
- `packages/web/src/api/types.ts` mirrors `packages/cli/src/analytics/models.ts` — keep in sync
- Dev overrides on the Vite dev server: `?drop=shell|claude|github|shame`, `?quotes=0`, `?gh=partial`, `?score=N`

**Build Pipeline:**
The CLI build script (`pnpm build:cli`) runs TypeScript compilation then executes `scripts/copy-web-build.mjs` to copy `packages/web/dist` → `packages/cli/assets/web-build`.

## Key Types

`CommandEvent` - Normalized shell history entry with command, argv, timestamp, shell type
`Stats` - Analytics output including topCommands, activityByDay/Hour, categories, streaks, highlights, plus optional `claude`, `github`, `shame`
`ShameItem` / `Receipt` - Source-agnostic embarrassing finding and its evidence (rendered as text only)
