/**
 * 0-3 closing lines, each recalling a joke the page already made (so it needs the finished story).
 * In order: the opening's unexplained days, the cowboy charge, the accomplice, the stargazers.
 */
import type { GitHubStory, ShameReport } from '../../analytics/models';
import type { DetectorContext, GitHubDataset } from '../types';
import { fmt } from '../util';
import { calendarFacts, usesHalfOpening } from './facts';

export function buildCallbacks(ds: GitHubDataset, ctx: DetectorContext, story: GitHubStory, report: ShameReport): string[] {
  const out: string[] = [];
  const half = usesHalfOpening(calendarFacts(ds, ctx));
  if (half && story.opening.body.startsWith("We'd like to ask about the other")) {
    const rest = half.periodDays - half.halfDays;
    out.push(rest === 1 ? 'The other day remains unexplained.' : `The other ${fmt(rest)} days remain unexplained.`);
  }
  const has = (id: string) => report.items.some((i) => i.id === id);
  if (has('cowboy-merge')) out.push('The cowboy rides alone.');
  if (has('ai-coauthor')) out.push('Your co-author has declined to comment.');
  const oldest = story.acts.flatMap((a) => a.beats).find((b) => b.id === 'oldest-repo');
  if (oldest && /\bstars?\.\s/.test(oldest.body ?? '')) out.push('The stargazers are still waiting.');
  return out.slice(0, 3);
}
