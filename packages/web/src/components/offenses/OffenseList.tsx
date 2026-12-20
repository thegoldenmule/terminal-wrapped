/**
 * Every offense, worst first, for the "See everything" view. Ranks 1–3 as full-width cards with a
 * giant stat, 4–9 in a two-column grid, 10+ as one-line rows that expand. Each is anchored at
 * #charge-{id}: opening that hash expands it, scrolls to it, focuses it and flashes it.
 */

import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';
import type { GitHubShameId, ShameItem } from '../../api/types';
import { chargeAnchorId, rankLabel } from '../../lib/charges';
import { useAnchorTarget } from '../evidence/useAnchorTarget';
import { OffenseBody } from './OffenseBody';
import { StatFigure } from './StatFigure';

const FLASH = 'outline outline-4 outline-offset-4 outline-accent';

function RankChip({ rank }: { rank: number }) {
  return (
    <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-fg px-2 text-sm font-black tabular-nums text-bg">
      {rankLabel(rank)}
    </span>
  );
}

function TopOffense({ item, onShare }: { item: ShameItem; onShare(): void }) {
  const [expanded, setExpanded] = useState(false);
  const anchor = chargeAnchorId(item.id);
  const { ref, flash } = useAnchorTarget<HTMLElement>(anchor, () => setExpanded(true));
  return (
    <article
      id={anchor}
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${anchor}-title`}
      className={`grid scroll-mt-20 gap-6 rounded-3xl bg-panel p-6 transition-[outline] focus:outline-none md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10 md:p-8 ${flash ? FLASH : ''}`}
    >
      <div className="min-w-0">
        <RankChip rank={item.rank} />
        <div className="mt-5">
          <StatFigure stat={item.stat} sampled={item.basis === 'sample'} size="xl" />
        </div>
        <h3 id={`${anchor}-title`} className="mt-5 text-2xl font-black tracking-tight text-fg md:text-3xl">
          {item.title}
        </h3>
      </div>
      <div className="min-w-0">
        <OffenseBody item={item} expanded={expanded} onToggle={() => setExpanded((v) => !v)} onShare={onShare} />
      </div>
    </article>
  );
}

function OffenseCard({ item, onShare }: { item: ShameItem; onShare(): void }) {
  const [expanded, setExpanded] = useState(false);
  const anchor = chargeAnchorId(item.id);
  const { ref, flash } = useAnchorTarget<HTMLElement>(anchor, () => setExpanded(true));
  return (
    <article
      id={anchor}
      ref={ref}
      tabIndex={-1}
      aria-labelledby={`${anchor}-title`}
      className={`flex min-w-0 scroll-mt-20 flex-col rounded-2xl border border-line p-5 focus:outline-none md:p-6 ${flash ? FLASH : ''}`}
    >
      <div className="flex items-center gap-3">
        <RankChip rank={item.rank} />
        <h3 id={`${anchor}-title`} className="text-xl font-black tracking-tight text-fg">
          {item.title}
        </h3>
      </div>
      <div className="mt-4">
        <StatFigure stat={item.stat} sampled={item.basis === 'sample'} size="lg" />
      </div>
      <div className="mt-4">
        <OffenseBody item={item} expanded={expanded} onToggle={() => setExpanded((v) => !v)} onShare={onShare} />
      </div>
    </article>
  );
}

function OffenseRow({ item, onShare }: { item: ShameItem; onShare(): void }) {
  const [open, setOpen] = useState(false);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const bodyId = `${useId()}-body`;
  const anchor = chargeAnchorId(item.id);
  const { ref, flash } = useAnchorTarget<HTMLLIElement>(anchor, () => {
    setOpen(true);
    setReceiptsOpen(true);
  });
  return (
    <li id={anchor} ref={ref} tabIndex={-1} className={`scroll-mt-20 rounded-lg focus:outline-none ${flash ? FLASH : ''}`}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((v) => !v)}
          className="focus-ring group flex w-full items-baseline gap-3 rounded-lg px-2 py-3 text-left hover:bg-panel"
        >
          <span className="w-10 shrink-0 font-mono text-sm font-bold text-muted">{rankLabel(item.rank)}</span>
          <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-6">
            <span className="min-w-0 truncate font-black tabular-nums text-fg sm:w-[45%] sm:shrink-0">
              {item.stat}
              {item.basis === 'sample' && item.footnote && (
                <span aria-hidden="true" className="text-muted">
                  *
                </span>
              )}
            </span>
            <span className="min-w-0 truncate text-sm text-muted sm:text-base">{item.title}</span>
          </span>
          <span aria-hidden="true" className={`shrink-0 text-muted transition-transform group-hover:text-fg ${open ? 'rotate-90' : ''}`}>
            ▸
          </span>
        </button>
      </h3>
      <div id={bodyId}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="pb-6 pl-2 pr-2 pt-1 sm:pl-[3.75rem]">
                <OffenseBody item={item} expanded={receiptsOpen} onToggle={() => setReceiptsOpen((v) => !v)} onShare={onShare} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}

function GroupHeading({ children }: { children: string }) {
  return (
    <h3 className="mb-5 flex items-center gap-4 text-xs font-bold uppercase tracking-[0.3em] text-muted">
      {children}
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </h3>
  );
}

export function OffenseList({ items, onShare }: { items: ShameItem[]; onShare(id: GitHubShameId): void }) {
  const top = items.filter((i) => i.rank <= 3);
  const mid = items.filter((i) => i.rank > 3 && i.rank <= 9);
  const tail = items.filter((i) => i.rank > 9);
  return (
    <div className="space-y-14">
      {top.length > 0 && (
        <div className="space-y-5">
          {top.map((item) => (
            <TopOffense key={item.id} item={item} onShare={() => onShare(item.id)} />
          ))}
        </div>
      )}
      {mid.length > 0 && (
        <div>
          <GroupHeading>Also notable, regrettably</GroupHeading>
          <div className="grid gap-5 md:grid-cols-2">
            {mid.map((item) => (
              <OffenseCard key={item.id} item={item} onShare={() => onShare(item.id)} />
            ))}
          </div>
        </div>
      )}
      {tail.length > 0 && (
        <div>
          <GroupHeading>The B-sides</GroupHeading>
          <ul className="divide-y divide-line border-y border-line">
            {tail.map((item) => (
              <OffenseRow key={item.id} item={item} onShare={() => onShare(item.id)} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
