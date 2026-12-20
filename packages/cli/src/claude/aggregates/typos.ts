/**
 * Typos: curated map + own-vocabulary near misses + doubled words.
 */
import type { ClaudeEmbarrassing } from '../../analytics/models';
import { TYPOS, findDoubledWords, findNearMissTypos, findTypos } from '../../analytics/text';
import type { ClaudeAnalysisContext } from '../context';
import type { HumanPrompt } from '../models';
import { bump, round } from '../text';

/**
 * Dev jargon that the shared word lists may miss; never reported as near-miss typos.
 * (Curated-map hits are unaffected.)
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

/**
 * Candidate tokens for the own-vocabulary pass: lowercase ^[a-z]{4,}$ words,
 * skipping camelCase, snake/kebab_case, ALLCAPS and capitalized words
 * mid-sentence (likely proper nouns).
 */
export function vocabTokens(prose: string): string[] {
  const out: string[] = [];
  const re = /[A-Za-z][A-Za-z0-9_'’-]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prose))) {
    const tok = m[0];
    if (/[0-9_-]/.test(tok)) continue;
    if (/[a-z][A-Z]/.test(tok)) continue;
    if (tok.length >= 2 && tok === tok.toUpperCase()) continue;
    if (/^[A-Z][a-z]/.test(tok)) {
      // capitalized: only allowed at the start of a sentence/line
      const before = prose.slice(0, m.index).replace(/[\s"'“(]+$/, '');
      if (before.length && !/[.!?:\n]$/.test(before)) continue;
    }
    const lower = tok.toLowerCase().replace(/['’].*$/, '');
    if (/^[a-z]{4,}$/.test(lower)) out.push(lower);
  }
  return out;
}

export function detectTypos(ctx: ClaudeAnalysisContext): ClaudeEmbarrassing['typos'] {
  const tokensByPrompt = new Map<HumanPrompt, string[]>();
  const freq = new Map<string, number>();
  for (const p of ctx.prompts) {
    const toks = vocabTokens(ctx.prose(p));
    tokensByPrompt.set(p, toks);
    for (const t of toks) bump(freq, t);
  }
  const nearMiss = findNearMissTypos(freq);

  const counts = new Map<string, { correction: string; count: number }>();
  let total = 0;
  let doubledWords = 0;
  let worst: { p: HumanPrompt; n: number } | null = null;
  const add = (typo: string, correction: string) => {
    const cur = counts.get(typo) ?? { correction, count: 0 };
    cur.count++;
    counts.set(typo, cur);
    total++;
  };

  for (const p of ctx.prompts) {
    const prose = ctx.prose(p);
    let n = 0;
    for (const hit of findTypos(prose)) {
      add(hit.typo.toLowerCase(), hit.fix);
      n++;
    }
    for (const t of tokensByPrompt.get(p) ?? []) {
      if (Object.prototype.hasOwnProperty.call(TYPOS, t)) continue; // already counted by the curated pass
      const fix = EXTRA_KNOWN_WORDS.has(t) ? undefined : nearMiss.get(t);
      if (fix) {
        add(t, fix);
        n++;
      }
    }
    doubledWords += findDoubledWords(prose).length;
    if (n > 0 && (!worst || n > worst.n)) worst = { p, n };
  }

  const words = ctx.prompts.reduce((s, p) => s + p.words, 0);
  const top = [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([typo, v]) => ({ typo, correction: v.correction, count: v.count }));
  return {
    total,
    unique: counts.size,
    per1kWords: words ? round((total / words) * 1000, 1) : 0,
    top,
    doubledWords,
    worstPrompt: worst
      ? ctx.receipt({ text: worst.p.text, at: worst.p.timestamp, label: worst.p.project, metric: `${worst.n} ${worst.n === 1 ? 'typo' : 'typos'}` })
      : null,
  };
}
