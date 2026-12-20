/**
 * 0-3 closing lines, each recalling a joke the page already made (so it needs the finished story).
 * In order: the cowboy charge, the accomplice, the stargazers. None of them comments on quiet days.
 */
import type { GitHubStory, ShameReport } from '../../analytics/models';
import type { DetectorContext, GitHubDataset } from '../types';

export function buildCallbacks(_ds: GitHubDataset, _ctx: DetectorContext, story: GitHubStory, report: ShameReport): string[] {
  const out: string[] = [];
  const has = (id: string) => report.items.some((i) => i.id === id);
  if (has('cowboy-merge')) out.push('The cowboy still rides alone.');
  if (has('ai-coauthor')) out.push('Your co-author has declined to comment.');
  const oldest = story.acts.flatMap((a) => a.beats).find((b) => b.id === 'oldest-repo');
  if (oldest && /\bstars?\.\s/.test(oldest.body ?? '')) out.push('The stargazers are still waiting. Bless them.');
  return out.slice(0, 3);
}
