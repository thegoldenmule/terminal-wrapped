/**
 * Privacy helpers for the GitHub source.
 * - scrubTokens: private belt-and-braces token redaction on top of the shared redactSecrets
 * - RepoPrivacy: private repo aliasing for --gh-redact-private
 * - makeReceiptFactory: the single place receipts are built (sanitize + redact)
 */
import type { Receipt } from '../analytics/models';
import { redactSecrets } from '../analytics/aggregates/secrets';
import { sanitizeQuote } from '../analytics/text';
import type { GhRepoRef, GitHubDataset, ReceiptInput } from './types';

const TOKEN_PATTERNS: RegExp[] = [
  /\b(gh[pousr]_[A-Za-z0-9]{20,})\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9-]{20,}/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
  /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(Bearer|Basic)\s+[A-Za-z0-9+/=._-]{16,}/g,
];

/** Redact well-known token shapes. Idempotent. */
export function scrubTokens(text: string): string {
  let out = text;
  for (const re of TOKEN_PATTERNS) out = out.replace(re, '[REDACTED]');
  return out;
}

/** Shared redactSecrets + local token scrub. Use on any free text before storing it. */
export function cleanText(text: string): string {
  let out = text;
  try {
    out = redactSecrets(out);
  } catch {
    /* shared helper failed: fall through to local scrub */
  }
  return scrubTokens(out);
}

/** sanitizeQuote + local scrub (sanitizeQuote may still be a stub during development). */
export function safeQuote(text: string, max = 140): string {
  let out: string;
  try {
    out = sanitizeQuote(cleanText(text), { max });
  } catch {
    out = cleanText(text);
  }
  out = scrubTokens(out).replace(/\s+/g, ' ').trim();
  if (out.length > max) out = out.slice(0, max - 1).trimEnd() + '…';
  return out;
}

/** Recursively scrub every string in a JSON-able value. */
export function deepScrub<T>(value: T): T {
  if (typeof value === 'string') return scrubTokens(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => deepScrub(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = deepScrub(v);
    return out as T;
  }
  return value;
}

export interface RepoPrivacy {
  redact: boolean;
  isPrivate(repo: GhRepoRef | string): boolean;
  /** display name: alias under redaction for private repos */
  name(repo: GhRepoRef | string): string;
}

/** Collect privacy facts for every repo mentioned anywhere in the dataset. */
export function buildRepoPrivacy(ds: GitHubDataset, redact: boolean): RepoPrivacy {
  // Known visibility; "private" wins if any source says so.
  const known = new Map<string, boolean>();
  // Repos only ever seen with unknown visibility (REST search results) -> treated as private.
  const unknown = new Set<string>();
  const noteKnown = (name: string, isPrivate: boolean) => {
    const key = name.toLowerCase();
    known.set(key, (known.get(key) ?? false) || isPrivate);
  };
  for (const r of ds.repos ?? []) noteKnown(r.name, r.isPrivate);
  for (const m of ds.months ?? []) for (const r of m.topRepos) noteKnown(r.name, r.isPrivate);
  const refs: GhRepoRef[] = [];
  for (const list of [ds.authoredPrs, ds.reviewedPrs, ds.openAuthoredPrs, ds.pendingReviewRequests]) {
    for (const p of list ?? []) refs.push(p.repo);
  }
  for (const i of ds.issues ?? []) refs.push(i.repo);
  for (const c of ds.comments ?? []) refs.push(c.repo);
  for (const c of ds.commits ?? []) refs.push(c.repo);
  for (const r of refs) {
    if (r.privacyUnknown) unknown.add(r.name.toLowerCase());
    else noteKnown(r.name, r.isPrivate);
  }

  const nameOf = (repo: GhRepoRef | string) => (typeof repo === 'string' ? repo : repo.name);
  const isPrivate = (repo: GhRepoRef | string): boolean => {
    const key = nameOf(repo).toLowerCase();
    if (known.has(key)) return known.get(key)!;
    // Never seen with a known visibility: treat it as private.
    if (unknown.has(key) || typeof repo === 'string') return true;
    return repo.isPrivate || !!repo.privacyUnknown;
  };

  const allNames = new Set<string>([...known.keys(), ...unknown]);
  const privateNames = [...allNames].filter((n) => isPrivate(n)).sort();
  const alias = new Map<string, string>();
  privateNames.forEach((n, i) => alias.set(n, `private-repo-${i + 1}`));

  return {
    redact,
    isPrivate,
    name(repo) {
      const n = nameOf(repo);
      if (!redact || !isPrivate(repo)) return n;
      const key = n.toLowerCase();
      if (!alias.has(key)) alias.set(key, `private-repo-${alias.size + 1}`);
      return alias.get(key)!;
    },
  };
}

export interface ReceiptFactoryOptions {
  privacy: RepoPrivacy;
  quotes: boolean;
}

export function makeReceiptFactory(opts: ReceiptFactoryOptions): (input: ReceiptInput) => Receipt {
  return (input: ReceiptInput): Receipt => {
    const source = input.source ?? 'github';
    const isPrivate = !!input.repo && opts.privacy.isPrivate(input.repo);
    const hidden = isPrivate && opts.privacy.redact;
    const label = input.label ?? (input.repo ? `${opts.privacy.name(input.repo)}${input.suffix ?? ''}` : 'GitHub');
    const r: Receipt = { source, label };
    if (input.title && !hidden) r.title = safeQuote(input.title, 120);
    if (input.quote && opts.quotes && !hidden) {
      const q = safeQuote(input.quote, 140);
      if (q) r.quote = q;
    }
    if (input.metric) r.metric = input.metric;
    if (input.at) r.at = input.at;
    if (input.url && !hidden && source === 'github') r.url = input.url;
    if (isPrivate) r.private = true;
    return r;
  };
}
