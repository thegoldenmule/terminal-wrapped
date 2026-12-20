/**
 * Offense labels and anchors. Pure; type imports only (runs under node --test).
 * Offenses are numbered by rank ("#3"); tiers are never shown.
 */

import type { GitHubShameId } from '../api/types';

/** "#3": how the page names an offense's rank. */
export function rankLabel(rank: number): string {
  return `#${rank}`;
}

/** DOM id of the element rendering a charge. */
export function chargeAnchorId(id: GitHubShameId): string {
  return `charge-${id}`;
}

const LEAD = /^([\d][\d,]*(?:\.\d+)?%?)\s*([\s\S]*)$/;

/**
 * Splits a stat into its leading number and the rest, for a big-number layout:
 * "71% mention Claude" → { lead: "71%", rest: "mention Claude" }. No leading number → lead "".
 */
export function splitStat(stat: string): { lead: string; rest: string } {
  const m = LEAD.exec(stat.trim());
  if (!m) return { lead: '', rest: stat.trim() };
  return { lead: m[1], rest: m[2] };
}

const HEADLINE_LEAD = /^(\d[\d,]*(?:\.\d+)?%?)\s+(\S[\s\S]*)$/;

/**
 * Like splitStat, for story headlines: the number must be followed by a space, so a date
 * ("2026-03-04: 6 contributions.") is not split. "16 days of silence." → { lead: "16", rest: "days of silence." }
 */
export function splitHeadline(text: string): { lead: string; rest: string } {
  const m = HEADLINE_LEAD.exec(text.trim());
  if (!m) return { lead: '', rest: text.trim() };
  return { lead: m[1], rest: m[2] };
}

export interface TallyLike {
  total: number;
  reverted: number;
  selfReverts: number;
  concessions: number;
  notPlanned: number;
  changesRequested: number;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/**
 * One line for the score when the tally is at least 10, else null. Zero parts are omitted.
 * "Proven wrong **60** times: 27 changes requested, 19 concessions, 8 self-reverts, 6 reverts."
 */
export function wrongTallyLine(t: TallyLike): string | null {
  if (!t || t.total < 10) return null;
  const parts = [
    t.changesRequested > 0 ? plural(t.changesRequested, 'change request', 'change requests') : '',
    t.concessions > 0 ? plural(t.concessions, 'concession', 'concessions') : '',
    t.selfReverts > 0 ? plural(t.selfReverts, 'self-revert', 'self-reverts') : '',
    t.reverted > 0 ? plural(t.reverted, 'revert', 'reverts') : '',
    t.notPlanned > 0 ? plural(t.notPlanned, 'issue closed as not planned', 'issues closed as not planned') : '',
  ].filter(Boolean);
  const head = `Proven wrong **${t.total.toLocaleString('en-US')}** times`;
  return parts.length > 0 ? `${head}: ${parts.join(', ')}.` : `${head}.`;
}
