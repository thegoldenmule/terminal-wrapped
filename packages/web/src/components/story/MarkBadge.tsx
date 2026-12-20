/** The small numbered disc tying a beat to its outline on the calendar. */
export function MarkBadge({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-fg px-1 text-[11px] font-bold tabular-nums leading-none text-bg ${className}`}
    >
      {n}
    </span>
  );
}
