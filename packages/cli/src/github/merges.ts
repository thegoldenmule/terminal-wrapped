/** Merges in the period, who reviewed them, and which repos have anyone else in them. */
import { isBotLogin } from './normalize';
import { inRange } from './range';
import type { GhPullRequest, GitHubDataset } from './types';

/** Whose activity, and when. */
export interface Who {
  login: string;
  from: Date;
  to: Date;
}

export const sameLogin = (a: string | undefined, b: string): boolean => !!a && a.toLowerCase() === b.toLowerCase();

/** Another person: not you, not a bot. */
const isHuman = (login: string | undefined, me: string, isBot = false): boolean => !!login && !isBot && !sameLogin(login, me) && !isBotLogin(login);

/** Your pull requests merged in the period, whenever they were opened. */
export function mergedInRange(ds: GitHubDataset, who: Who): GhPullRequest[] {
  const seen = new Set<string>();
  return [...(ds.authoredPrs ?? []), ...ds.carriedPrs].filter((p) => {
    if (p.state !== 'MERGED' || !inRange(p.mergedAt ?? p.createdAt, who) || seen.has(p.url)) return false;
    seen.add(p.url);
    return true;
  });
}

/** Merged by you, and nobody else reviewed: not even with a comment. Bot reviews and your own don't count. */
export function unreviewedSelfMerges(ds: GitHubDataset, who: Who): GhPullRequest[] {
  return mergedInRange(ds, who).filter(
    (pr) =>
      sameLogin(pr.mergedBy, who.login) &&
      !pr.reviews.some((r) => isHuman(r.author, who.login, r.byBot)) &&
      // more reviews than were read: one of them may be a person's
      pr.reviewCount <= pr.reviews.length,
  );
}

/**
 * Repos (lowercased names) where someone else took part: a reviewer, a pull request author, a
 * commenter or a committer who is neither you nor a bot. Ownership alone proves nothing.
 */
export function sharedRepos(ds: GitHubDataset, who: Pick<Who, 'login'>): Set<string> {
  const out = new Set<string>();
  const mark = (repo: string) => out.add(repo.toLowerCase());
  const prs = [...(ds.authoredPrs ?? []), ...ds.carriedPrs, ...(ds.openAuthoredPrs ?? []), ...(ds.reviewedPrs ?? []), ...(ds.pendingReviewRequests ?? [])];
  for (const pr of prs) {
    if (isHuman(pr.author, who.login, pr.authorIsBot)) mark(pr.repo.name);
    if (pr.reviews.some((r) => isHuman(r.author, who.login, r.byBot))) mark(pr.repo.name);
  }
  for (const i of ds.issues ?? []) {
    if (i.comments.some((c) => isHuman(c.author, who.login, c.byBot))) mark(i.repo.name);
  }
  for (const [repo, people] of Object.entries(ds.repoPeople ?? {})) if (people) mark(repo);
  return out;
}
