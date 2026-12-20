/**
 * One line pointing ahead to an offense: no number, no receipts. Links to #charge-{id}
 * ("See #9 →"). No link if the offense is absent.
 */

import type { ShameItem, StoryBeat } from '../../api/types';
import { chargeAnchorId, rankLabel } from '../../lib/charges';

export function BeatTeaser({ beat, charge }: { beat: StoryBeat; charge?: ShameItem }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-l-4 border-accent pl-4 text-lg font-semibold text-fg">
      <span>{beat.headline}</span>
      {charge && (
        <a
          href={`#${chargeAnchorId(charge.id)}`}
          aria-label={`See offense ${rankLabel(charge.rank)}, ${charge.title}`}
          className="focus-ring rounded-sm text-sm font-bold text-muted underline underline-offset-4 hover:text-fg"
        >
          See {rankLabel(charge.rank)}
          <span aria-hidden="true"> →</span>
        </a>
      )}
    </p>
  );
}
