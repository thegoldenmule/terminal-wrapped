/**
 * Dev jargon that the shared word lists (COMMON_WORDS, DEV_WORDS) may miss.
 */
export const EXTRA_KNOWN_WORDS: ReadonlySet<string> = new Set(
  `stats stat repos todos enum enums infra deps devdeps prod args params envs configs impl impls perf
  regex regexes emoji emojis middleware onboarding monorepo monorepos webhook webhooks tooltip tooltips
  dropdown dropdowns navbar sidebar subagent subagents transcript transcripts frontend runtime runtimes
  linter linters lockfile lockfiles dotfiles symlink symlinks tsconfig vite pnpm yarn bun deno
  prisma drizzle supabase vercel netlify kubectl helm terraform nginx redis postgres sqlite mongo
  claude anthropic openai gpt llm llms codex copilot cursor jsonl yaml toml makefile dockerfile
  refactor refactors refactored refactoring todo noop nullable falsy truthy upsert upserts`
    .split(/\s+/)
    .filter(Boolean),
);
