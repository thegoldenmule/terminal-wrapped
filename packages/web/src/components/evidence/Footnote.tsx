/**
 * Coverage or provenance note. Always visible, never only in a tooltip.
 * Sample-based numbers carry a * that points here.
 */

export function Footnote({ text, marker = false, className = '' }: { text?: string; marker?: boolean; className?: string }) {
  if (!text) return null;
  return (
    <p className={`text-xs leading-relaxed text-muted ${className}`}>
      {marker && (
        <span aria-hidden="true" className="mr-1">
          *
        </span>
      )}
      {text}
    </p>
  );
}
