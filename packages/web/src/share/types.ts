import type { GitHubShameId, GitHubStats, SightingType, Testimony } from '../api/types';

/** Which share card is picked. `summary` is the default. */
export type ShareSelection = { card: 'summary' | 'story' } | { card: 'offense'; chargeId: GitHubShameId };
export interface ShareSectionProps {
  github: GitHubStats;
  testimony?: Testimony;
  hiddenSightings: ReadonlySet<SightingType>;
  selection: ShareSelection;
  onSelect(next: ShareSelection): void;
}
