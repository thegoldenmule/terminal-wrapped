import type { GitHubShameId } from '../api/types';

/** Which share card is shown: the highlights, or one offense after its "Brag about this". */
export type ShareSelection = { card: 'summary' } | { card: 'offense'; chargeId: GitHubShameId };
