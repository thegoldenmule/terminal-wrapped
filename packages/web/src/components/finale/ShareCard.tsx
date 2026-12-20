/**
 * Screenshot-ready summary card (1200×630 ratio) + "Copy as text".
 * Carries no quotes, repo names, project names or login.
 */

import { useEffect, useRef, useState } from 'react';
import type { SourceId, Stats } from '../../api/types';
import type { Availability } from '../../lib/availability';
import { formatCompact, formatNumber } from '../../lib/format';
import { meterZone, SOURCE_STYLES } from '../../lib/styles';
import { Section } from '../layout/Section';
import { SourceIcon } from '../sources/SourceIcon';

export interface ShareCardProps {
  stats: Stats;
  av: Availability;
}

interface Column {
  source: SourceId;
  value: string;
  label: string;
  sub?: string;
}

function columnsFor(stats: Stats, av: Availability): Column[] {
  const cols: Column[] = [];
  if (av.shell) {
    const top = stats.topCommands[0];
    cols.push({
      source: 'shell',
      value: formatNumber(stats.meta.totalCommands),
      label: 'shell commands',
      sub: top ? `#1: ${top.name}` : undefined,
    });
  }
  if (av.claude && stats.claude) {
    cols.push({
      source: 'claude',
      value: formatCompact(stats.claude.tokens.total),
      label: 'Claude tokens',
      sub: `${formatNumber(stats.claude.totals.sessions)} sessions · ${formatNumber(stats.claude.totals.prompts)} prompts`,
    });
  }
  if (av.github && stats.github) {
    cols.push({
      source: 'github',
      value: formatNumber(stats.github.totals.contributions),
      label: 'GitHub contributions',
      sub: `${formatNumber(stats.github.totals.prsMerged)} PRs merged`,
    });
  }
  return cols;
}

function oneDecimal(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Plain-text version (lines only for present data). */
function buildShareText(stats: Stats, av: Availability): string {
  const lines = [`My Terminal Wrapped ${av.year}`];
  if (av.shell) {
    const top = stats.topCommands[0];
    lines.push(`>_ ${formatNumber(stats.meta.totalCommands)} shell commands${top ? ` (#1: ${top.name})` : ''}`);
  }
  if (av.claude && stats.claude) {
    const wp = stats.claude.tokens.warAndPeace;
    lines.push(
      `✳ ${formatCompact(stats.claude.tokens.total)} Claude tokens${wp > 0 ? ` (${oneDecimal(wp)} War and Peaces)` : ''}`,
    );
  }
  if (av.github && stats.github) {
    lines.push(`⑂ ${formatNumber(stats.github.totals.contributions)} GitHub contributions`);
  }
  const combined = av.combined;
  if (combined) {
    lines.push(`Shame score ${combined.score}/100: ${combined.scoreLabel}`);
    const parts: string[] = [];
    if (combined.wrongTally.total > 0) parts.push(`Wrong ${formatNumber(combined.wrongTally.total)} times.`);
    const top = combined.items[0];
    if (top) parts.push(`Top offense: ${top.title}.`);
    if (parts.length) lines.push(parts.join(' '));
  }
  return lines.join('\n');
}

const COPIED_MS = 2000;

export function ShareCard({ stats, av }: ShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const columns = columnsFor(stats, av);
  const combined = av.combined;
  const topOffense = combined?.items[0];

  const onCopy = async () => {
    const text = buildShareText(stats, av);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setFallback(null);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setFallback(text);
    }
  };

  const chip = 'rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-1 sm:px-3';

  return (
    <Section id="share" title="Your Year, Wrapped" subtitle="Screenshot it. Or don't. We won't tell.">
      <div className="mx-auto flex aspect-[1200/630] w-full max-w-3xl flex-col justify-between overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 via-slate-950 to-black p-4 sm:p-8">
        <p
          className={`text-sm font-black uppercase tracking-[0.3em] sm:text-lg ${SOURCE_STYLES.shell.gradientText}`}
        >
          Terminal Wrapped {av.year}
        </p>

        <div className={`grid gap-3 sm:gap-6 ${columns.length === 3 ? 'grid-cols-3' : columns.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {columns.map((c) => (
            <div key={c.source} className="min-w-0">
              <SourceIcon source={c.source} className={`h-4 w-4 sm:h-5 sm:w-5 ${SOURCE_STYLES[c.source].text}`} />
              <p className={`mt-1 truncate text-2xl font-black tabular-nums sm:mt-2 sm:text-4xl md:text-5xl ${SOURCE_STYLES[c.source].accentText}`}>
                {c.value}
              </p>
              <p className="text-[10px] uppercase leading-tight tracking-wider text-slate-300 sm:text-sm">{c.label}</p>
              {c.sub && <p className="hidden truncate text-xs text-slate-400 sm:block">{c.sub}</p>}
            </div>
          ))}
        </div>

        {combined ? (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-200 sm:gap-2 sm:text-sm">
            <span className={chip}>
              Shame <span className={`font-bold ${meterZone(combined.score).text}`}>{combined.score}/100</span> ·{' '}
              {combined.scoreLabel}
            </span>
            {combined.wrongTally.total > 0 && (
              <span className={chip}>Wrong {formatNumber(combined.wrongTally.total)}×</span>
            )}
            {topOffense && (
              <span className={`${chip} max-w-full truncate`}>Top offense: {topOffense.title}</span>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-400 sm:text-sm">terminal-wrapped</p>
        )}
      </div>

      <div className="mt-6 flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={onCopy}
          className="rounded-full border border-primary/40 bg-primary/15 px-5 py-2 text-sm font-semibold text-shell-300 hover:bg-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          {copied ? 'Copied!' : 'Copy as text'}
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {copied ? 'Copied to clipboard' : ''}
        </span>
        {fallback != null && (
          <label className="w-full max-w-xl text-sm text-slate-400">
            Clipboard unavailable. Copy it yourself:
            <textarea
              readOnly
              autoFocus
              rows={fallback.split('\n').length}
              value={fallback}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 block w-full resize-none rounded-lg border border-slate-700 bg-slate-900 p-3 font-mono text-sm text-slate-200"
            />
          </label>
        )}
      </div>
    </Section>
  );
}
