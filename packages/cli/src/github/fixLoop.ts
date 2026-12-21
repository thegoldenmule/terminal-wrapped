/**
 * Fixing the fix: the longest chain of your fixes in one repo where each fix changed lines the fix
 * before it had written. Subjects alone cannot show that (a batch of work split into twenty "fix:"
 * commits reads the same), so subjects and timing only choose which commits to read, and the diffs
 * decide.
 *
 *   fix        the subject says so; merges and reverts are not fixes, and one change that landed
 *              twice (cherry-picked, rebased) is one fix
 *   batch      fixes written within a minute of each other are one piece of work: one step at most
 *   gap        at most two hours between steps, by authored time. Long enough for a slow pipeline,
 *              a deploy or lunch; past that it is a new sitting, not another go at the same thing
 *   evidence   a line the previous step added is gone after this one. Lockfiles, changelogs,
 *              generated files, version bumps, imports, and lines that only moved do not count
 */
import type { CommitEdits, GhCommit } from './types';
import { bump, subjectOf } from './util';

export const BATCH_MS = 60_000;
export const GAP_MS = 2 * 3_600_000;
/** Fewer steps than this is a fix and a follow-up, not a loop. */
export const MIN_LOOP = 3;

// ----------------------------------------------------------------------------
// Which commits are fixes
// ----------------------------------------------------------------------------

const FIX_START = /^\W*(fix(es|ed|ing)?|hotfix|bugfix|typos?|oops|try again)\b/i;
const FIX_ANYWHERE = /\b(fix(es|ing)?|hotfix|bugfix|typos?|oops|again)\b/i;
const FIX_TYPE = /^(hot|bug)?fix(es)?$/i;
const CONVENTIONAL = /^(\w+)(?:\(([^)]*)\))?!?:\s*(.*)$/;

interface Subject {
  isFix: boolean;
  scope?: string;
  words: Set<string>;
}

export function readSubject(subject: string): Subject {
  const m = CONVENTIONAL.exec(subject);
  const rest = m ? m[3] : subject;
  const undo = /^\W*(merge|revert)\b/i.test(subject) || /^\W*revert\b/i.test(rest) || /^revert$/i.test(m?.[1] ?? '');
  // "test: wait instead of a fixed sleep" is not a fix; "ci: fix the build" is.
  const isFix = !undo && (m ? FIX_TYPE.test(m[1]) || FIX_START.test(rest) : FIX_START.test(rest) || FIX_ANYWHERE.test(rest));
  return { isFix, scope: m?.[2]?.toLowerCase(), words: wordsOf(rest) };
}

const FILLER = new Set(
  ('fix fixes fixed fixing hotfix bugfix typo typos oops try again the and for with from are was were not when its that this into after ' +
    'before instead use only add adds make makes one all any each every never per out than then their them they until while without over ' +
    'under down also but can cannot does did has have had').split(' '),
);

function wordsOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of text.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z0-9]{2,}/g) ?? []) {
    if (!FILLER.has(w)) out.add(w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
  }
  return out;
}

// ----------------------------------------------------------------------------
// What a commit changed
// ----------------------------------------------------------------------------

/** Files whose changes say nothing about what a commit was for. */
const NOT_EVIDENCE = [
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|go\.sum|[^/]*\.lock(b|\.json)?)$/i,
  /(^|\/)(change(log|s)|history|releases?)(\.(md|mdx|txt|rst|json))?$/i,
  /(^|\/)(dist|gen|generated|__generated__|__snapshots__|\.changeset|vendor|node_modules)\//i,
  /(\.|_)(gen|generated|pb)\.[a-z]+$/i,
  /\.(snap|map|min\.js|min\.css)$/i,
  /(^|\/)llms[^/]*\.txt$/i,
];
const VERSION_LINE = /^["']?[\w@/.-]+["']?\s*[:=]\s*["']?[\^~<>=v\s]*\d+\.\d+(\.\d+)?[\w.+-]*["']?,?$/;
const IMPORT_LINE = /^(import\b|from\b|use\b|using\b|#include\b|\}\s*from\b|export\b.*\bfrom\b|(const|let|var)\b.*\brequire\()/;

/** A line that says enough to recognise again: not a bracket, an import or a version. */
const telling = (line: string) => (line.match(/\w/g)?.length ?? 0) >= 8 && !IMPORT_LINE.test(line) && !VERSION_LINE.test(line);

/* eslint-disable @typescript-eslint/no-explicit-any */

/** The lines a commit wrote and removed, per file, from a REST `repos/{owner}/{repo}/commits/{sha}` answer. */
export function editsOf(body: any): CommitEdits {
  const out: CommitEdits = { added: {}, removed: {} };
  if ((body?.parents?.length ?? 1) > 1) return out; // a merge wrote nothing itself
  for (const f of Array.isArray(body?.files) ? body.files : []) {
    if (typeof f?.filename !== 'string' || typeof f.patch !== 'string') continue; // binary, or too big to be shown
    if (NOT_EVIDENCE.some((re) => re.test(f.filename))) continue;
    const added = new Set<string>();
    const removed = new Set<string>();
    for (const line of f.patch.split('\n')) {
      const text = line.slice(1).trim();
      if (line[0] === '+') added.add(text);
      else if (line[0] === '-') removed.add(text);
    }
    const only = (a: Set<string>, b: Set<string>) => [...a].filter((l) => !b.has(l) && telling(l));
    const wrote = only(added, removed);
    const cut = only(removed, added);
    if (wrote.length) out.added[f.filename] = wrote;
    if (cut.length) out.removed[typeof f.previous_filename === 'string' ? f.previous_filename : f.filename] = cut;
  }
  return out;
}

/** True when `later` changed a line that `earlier` wrote. */
export function rewrites(later: CommitEdits, earlier: CommitEdits): boolean {
  return Object.entries(later.removed).some(([file, lines]) => {
    if (!Object.prototype.hasOwnProperty.call(earlier.added, file)) return false;
    const wrote = new Set(earlier.added[file]);
    return lines.some((l) => wrote.has(l));
  });
}

// ----------------------------------------------------------------------------
// Chains
// ----------------------------------------------------------------------------

interface Fix {
  commit: GhCommit;
  at: number;
  /** fixes of the same batch share a number */
  batch: number;
  subject: Subject;
}

/** Your fixes per repo, oldest first, each change once. */
function fixesByRepo(commits: GhCommit[]): Fix[][] {
  const byRepo = new Map<string, Fix[]>();
  const seen = new Set<string>();
  for (const commit of commits) {
    const line = subjectOf(commit.message);
    const subject = readSubject(line);
    const at = Date.parse(commit.authoredAt);
    if (!subject.isFix || !Number.isFinite(at)) continue;
    // Cherry-picks and rebases keep the subject and the authored time.
    const key = `${commit.repo.name}\n${at}\n${line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    byRepo.set(commit.repo.name, [...(byRepo.get(commit.repo.name) ?? []), { commit, at, batch: 0, subject }]);
  }
  const out = [...byRepo.values()];
  for (const fixes of out) {
    fixes.sort((a, b) => a.at - b.at || a.commit.sha.localeCompare(b.commit.sha));
    fixes.forEach((f, i) => {
      if (i) f.batch = fixes[i - 1].batch + (f.at - fixes[i - 1].at > BATCH_MS ? 1 : 0);
    });
  }
  return out;
}

const span = (chain: Fix[]) => chain[chain.length - 1].at - chain[0].at;

/** The longest chains over `follows`, longest first, sharing no commit. `fixes` is one repo, oldest first. */
function chains(fixes: Fix[], follows: (later: Fix, earlier: Fix) => boolean): Fix[][] {
  const length = fixes.map(() => 1);
  const previous = fixes.map(() => -1);
  fixes.forEach((f, i) => {
    for (let j = i - 1; j >= 0 && f.at - fixes[j].at <= GAP_MS; j--) {
      if (fixes[j].batch !== f.batch && length[j] >= length[i] && follows(f, fixes[j])) {
        length[i] = length[j] + 1;
        previous[i] = j;
      }
    }
  });
  const used = new Set<number>();
  const out: Fix[][] = [];
  for (const end of fixes.map((_, i) => i).sort((a, b) => length[b] - length[a] || a - b)) {
    const at: number[] = [];
    for (let i = end; i >= 0; i = previous[i]) at.unshift(i);
    if (at.length < 2 || at.some((i) => used.has(i))) continue;
    at.forEach((i) => used.add(i));
    out.push(at.map((i) => fixes[i]));
  }
  return out;
}

type Edits = Record<string, CommitEdits>;

function bestLoop(repos: Fix[][], edits: Edits): Fix[] {
  let best: Fix[] = [];
  for (const fixes of repos) {
    const read = fixes.filter((f) => edits[f.commit.sha]);
    for (const c of chains(read, (a, b) => rewrites(edits[a.commit.sha], edits[b.commit.sha]))) {
      if (c.length > best.length || (c.length === best.length && c.length > 0 && span(c) < span(best))) best = c;
    }
  }
  return best;
}

/** The longest loop the diffs in `edits` confirm, oldest first; empty under MIN_LOOP steps. */
export function longestLoop(commits: GhCommit[], edits: Edits): GhCommit[] {
  const best = bestLoop(fixesByRepo(commits), edits);
  return best.length < MIN_LOOP ? [] : best.map((f) => f.commit);
}

// ----------------------------------------------------------------------------
// Which commits to read
// ----------------------------------------------------------------------------

/** How alike two subjects must be to read both: about two words that are rare in the repo. */
const ALIKE = 4;
/** Share of the reads spent on finding a loop; the rest go to the commits around the best one. */
const FIND_SHARE = 0.6;
/** Commits read around the best loop before looking again. */
const EXTEND = 4;

/** Likeness of two subjects of one repo: shared words, rare ones counting more. */
function likeness(fixes: Fix[]): (a: Fix, b: Fix) => number {
  const uses = new Map<string, number>();
  for (const f of fixes) for (const w of f.subject.words) bump(uses, w);
  return (a, b) => {
    if (a.subject.scope && b.subject.scope && a.subject.scope !== b.subject.scope) return 0;
    // "fix again" says nothing about what: worth a look next to anything.
    if (!a.subject.words.size || !b.subject.words.size) return ALIKE;
    let score = 0;
    for (const w of a.subject.words) if (b.subject.words.has(w)) score += Math.log((fixes.length + 1) / uses.get(w)!);
    return score;
  };
}

/**
 * Chooses the commits to read, a few at a time: `next(edits)` gives the shas worth reading after
 * those in `edits`, [] when done. First the longest runs of fixes with alike subjects, then the
 * neighbours of the best loop confirmed so far, then any other busy sitting that still fits.
 * Never asks for more than `max` in all.
 */
export function planReads(commits: GhCommit[], max: number): (edits: Edits) => string[] {
  const repos = fixesByRepo(commits).filter((r) => r.length >= MIN_LOOP);
  const alike = new Map(repos.map((r) => [r, likeness(r)]));
  const byLength = (a: Fix[], b: Fix[]) => b.length - a.length || span(a) - span(b);
  const runs = repos
    .flatMap((r) => chains(r, (a, b) => alike.get(r)!(a, b) >= ALIKE))
    .filter((c) => c.length >= MIN_LOOP)
    .sort(byLength);
  const sittings = repos
    .flatMap((r) => {
      const out: Fix[][] = [];
      r.forEach((f, i) => (i && f.at - r[i - 1].at <= GAP_MS ? out[out.length - 1].push(f) : out.push([f])));
      return out;
    })
    .filter((s) => new Set(s.map((f) => f.batch)).size >= MIN_LOOP)
    .sort(byLength);

  return (edits) => {
    const used = Object.keys(edits).length;
    const best = bestLoop(repos, edits);
    const unread = (fixes: Fix[]) => fixes.filter((f) => !edits[f.commit.sha]).map((f) => f.commit.sha);
    /** the first group that could beat the best loop and fits */
    const pick = (groups: Fix[][], room: number) => {
      for (const g of groups) {
        const todo = unread(g);
        if (todo.length && todo.length <= room && new Set(g.map((f) => f.batch)).size > best.length) return todo;
      }
      return [];
    };
    const found = pick(runs, Math.floor(max * FIND_SHARE) - used);
    if (found.length) return found;
    const repo = best.length ? repos.find((r) => r.includes(best[0])) : undefined;
    if (repo) {
      const like = alike.get(repo)!;
      const scopes = new Set(best.map((f) => f.subject.scope).filter(Boolean));
      const near = repo
        .filter((f) => !edits[f.commit.sha] && f.at >= best[0].at - GAP_MS && f.at <= best[best.length - 1].at + GAP_MS)
        .map((f) => ({ f, score: Math.max(...best.map((b) => like(f, b))) + (scopes.has(f.subject.scope) ? ALIKE : 0) }))
        .filter((n) => n.score > 0)
        .sort((a, b) => b.score - a.score || a.f.at - b.f.at)
        .slice(0, Math.min(EXTEND, max - used));
      if (near.length) return near.map((n) => n.f.commit.sha);
    }
    return pick(sittings, max - used);
  };
}
