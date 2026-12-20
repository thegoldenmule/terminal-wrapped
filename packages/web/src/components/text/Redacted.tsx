/**
 * Placeholder for a quote withheld under --no-quotes.
 */

export interface RedactedProps {
  bars?: 2 | 3;
  /** default true */
  caption?: boolean;
  tone?: 'dark' | 'light';
}

const WIDTHS = ['w-24', 'w-16', 'w-32'];

export function Redacted({ bars = 3, caption = true, tone = 'dark' }: RedactedProps) {
  const barColor = tone === 'light' ? 'bg-slate-900/80' : 'bg-slate-700';
  const captionColor = tone === 'light' ? 'text-slate-700' : 'text-slate-400';
  return (
    <span role="img" aria-label="Quote withheld (--no-quotes)" className="inline-flex flex-col gap-1 align-middle">
      <span className="inline-flex flex-wrap gap-1.5" aria-hidden="true">
        {Array.from({ length: bars }, (_, i) => (
          <span key={i} className={`inline-block h-[0.9em] rounded-sm ${barColor} ${WIDTHS[i % WIDTHS.length]}`} />
        ))}
      </span>
      {caption && (
        <span aria-hidden="true" className={`text-[10px] uppercase tracking-[0.25em] ${captionColor}`}>
          REDACTED · --no-quotes
        </span>
      )}
    </span>
  );
}
