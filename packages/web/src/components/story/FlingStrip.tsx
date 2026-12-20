/**
 * Your Favourites: which repo led each month, consecutive months merged. Segment width is
 * proportional to months. The repo that led most months is filled in the text colour; the rest are outlined.
 * Stacks into a list under 640px.
 */

import type { StoryMonth } from '../../api/types';
import { flingSegments, repoShortName } from '../../lib/flings';
import { pluralize } from '../../lib/format';

export function FlingStrip({ months }: { months: StoryMonth[] }) {
  const segments = flingSegments(months);
  if (segments.length === 0 || segments.every((s) => !s.repo)) return null;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-muted">
        Top repo, month by month
      </figcaption>
      <ol className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-1">
        {segments.map((s, i) => (
          <li
            key={i}
            className={`flex min-w-0 items-baseline justify-between gap-3 rounded-lg px-3 py-2 sm:min-w-[8rem] sm:flex-col sm:justify-start sm:gap-0.5 ${
              s.favourite ? 'bg-fg text-bg' : 'text-fg ring-1 ring-inset ring-line'
            }`}
            style={{ flexGrow: s.months, flexBasis: 0 }}
          >
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.15em] opacity-80">
              {s.span}
              <span className="sr-only">
                {' '}
                ({s.months} {pluralize(s.months, 'month')})
              </span>
            </span>
            <span
              className={`min-w-0 truncate font-mono text-sm font-bold sm:w-full ${s.repo ? '' : 'opacity-60'}`}
              title={s.repo}
            >
              {s.repo ? repoShortName(s.repo) : '—'}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
