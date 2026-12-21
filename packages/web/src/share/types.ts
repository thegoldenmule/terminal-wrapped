import type { GitHubShameId } from '../api/types';

/** One of the drawn cards (layout.ts): the highlights, or one offense. */
export type ShareSelection = { card: 'summary' } | { card: 'offense'; chargeId: GitHubShameId };

/** What the share section shows: a slide of the deck as an image, or a drawn card. */
export type ShareChoice = ShareSelection | { card: 'slide'; key: string };
