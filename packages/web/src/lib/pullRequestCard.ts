/**
 * The pull request card on the blink-merge slide: what it says, read out of the beat's first
 * receipt, and its colours. Nothing is made up: the receipt has no approvals, checks or line
 * counts, so neither has the card. Pure; type imports only (runs under node --test).
 */

import type { Receipt, StoryBeat } from '../api/types';

/** GitHub's light theme. The card looks the same on every slide colour. Text ≥ 4.5:1. */
export const PR_COLOURS = {
  bg: '#ffffff',
  fg: '#1f2328',
  muted: '#59636e',
  line: '#d1d9e0',
  /** the grey disc behind the "opened" icon */
  disc: '#eff2f5',
  link: '#0969da',
  merged: '#8250df',
  onMerged: '#ffffff',
} as const;

export interface PullRequestCardData {
  title: string;
  /** "octocat/tool", or the alias of a redacted private repo */
  repo: string;
  /** "#12"; absent when the label has none */
  number?: string;
  /** https only */
  url?: string;
  private: boolean;
  /** what happened, in order */
  timeline: { opened: string; merged: string };
}

/** "octocat/tool#12" → repo and "#12". A label without a number is all repo. */
export function splitPullRequestLabel(label: string): { repo: string; number?: string } {
  const m = /^(.*\S)\s*(#\d+)$/.exec(label.trim());
  return m ? { repo: m[1], number: m[2] } : { repo: label.trim() };
}

/**
 * "Merged 5 seconds later", from the receipt's metric ("merged 5s after opening") or else the
 * beat's headline ("Merged 5 seconds after opening."). Just "Merged" when neither gives a time.
 */
export function mergedLater(metric: string | undefined, headline: string): string {
  const m = /\bmerged (\d+)s after opening\b/i.exec(metric ?? '') ?? /\bmerged (\d+) seconds? after opening\b/i.exec(headline);
  if (m ? Number(m[1]) === 0 : /\bin under a second\b/i.test(headline)) return 'Merged less than a second later';
  if (!m) return 'Merged';
  const n = Number(m[1]);
  return `Merged ${n} ${n === 1 ? 'second' : 'seconds'} later`;
}

/** The card for a beat, or null when its first receipt has no title to show. */
export function pullRequestCard(beat: Pick<StoryBeat, 'headline' | 'receipts'>): PullRequestCardData | null {
  const receipt: Receipt | undefined = beat.receipts[0];
  const title = receipt?.title?.trim();
  if (!receipt || !title) return null;
  return {
    title,
    ...splitPullRequestLabel(receipt.label),
    ...(receipt.url?.startsWith('https://') ? { url: receipt.url } : {}),
    private: receipt.private === true,
    timeline: { opened: 'Opened this pull request', merged: mergedLater(receipt.metric, beat.headline) },
  };
}
