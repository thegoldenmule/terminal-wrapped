/** Helpers for building detector results. */
import type { Basis, GitHubShameId, LoopStep, Receipt } from '../../analytics/models';
import type { GitHubDataset, ShameDraft } from '../types';
import { coverageNote, fmt } from '../util';

export const MAX_RECEIPTS = 5;

export interface ItemInput {
  id: GitHubShameId;
  title: string;
  stat: string;
  summary: string;
  count: number;
  severity: number;
  receipts: Receipt[];
  metric?: { label: string; value: number; unit?: string };
  loop?: LoopStep[];
  facts?: Record<string, string | number>;
  /** default 'sample': a detector has to claim exactness itself */
  basis?: Basis;
  /** required when basis is 'sample' */
  footnote?: string;
}

export function makeItem(i: ItemInput): ShameDraft {
  const sev = Math.max(1, Math.min(3, Math.round(i.severity))) as 1 | 2 | 3;
  const out: ShameDraft = {
    id: i.id,
    title: i.title,
    stat: i.stat,
    summary: i.summary,
    count: i.count,
    severity: sev,
    receipts: i.receipts.slice(0, MAX_RECEIPTS),
    basis: i.basis ?? 'sample',
  };
  if (i.loop) out.loop = i.loop;
  if (i.metric) out.metric = i.metric;
  if (i.footnote) out.footnote = i.footnote;
  if (i.facts) out.facts = i.facts;
  return out;
}

/** severity from thresholds: [t2, t3] -> 1 | 2 | 3 */
export function tier(value: number, t2: number, t3: number): 1 | 2 | 3 {
  return value >= t3 ? 3 : value >= t2 ? 2 : 1;
}

/** The sampled lists a detector can read; each has a Coverage in `ds.coverage`. */
export type CoverageList = 'prs' | 'commits' | 'reviews' | 'comments';

const NOUN: Record<CoverageList, string> = { prs: 'pull requests', commits: 'commits', reviews: 'reviews', comments: 'comments' };

/**
 * exact when every list read is complete; otherwise sample, with the coverage note of each
 * incomplete list as the footnote. Detectors over open PRs, repos and shell pass no lists.
 */
export function basisOf(ds: GitHubDataset, lists: CoverageList[]): { basis: Basis; footnote?: string } {
  const notes: string[] = [];
  let complete = true;
  for (const l of [...new Set(lists)]) {
    const cov = ds.coverage?.[l];
    if (cov?.complete) continue;
    complete = false;
    const note = cov ? coverageNote(cov, NOUN[l]) : undefined;
    if (note) notes.push(note);
  }
  if (complete) return { basis: 'exact' };
  return notes.length ? { basis: 'sample', footnote: notes.join(' ') } : { basis: 'sample' };
}

/** Basis for offenses over a list of open pull requests: exact when GitHub reported no more than were read. */
export function openBasis(ds: GitHubDataset, list: 'openAuthoredPrs' | 'pendingReviewRequests', noun: string): { basis: Basis; footnote?: string } {
  const read = ds[list]?.length ?? 0;
  const total = ds.totalsReported?.[list];
  if (total === undefined || total <= read) return { basis: 'exact' };
  return { basis: 'sample', footnote: `From the oldest ${fmt(read)} of ${fmt(total)} open ${noun}.` };
}

/** A metric, or undefined when its value is zero (zero-valued metrics are omitted). */
export function metricIf(label: string, value: number, unit?: string): ItemInput['metric'] {
  if (!Number.isFinite(value) || value === 0) return undefined;
  return unit ? { label, value, unit } : { label, value };
}

/** " on file" for a sample, so a superlative only claims what was read ("Record on file:"). */
export const onFile = (b: { basis: Basis }): string => (b.basis === 'sample' ? ' on file' : '');
