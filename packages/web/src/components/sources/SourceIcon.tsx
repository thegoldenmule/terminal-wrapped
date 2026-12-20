/**
 * 16×16 generic source glyphs (no brand logos). Decorative: always aria-hidden.
 */

import type { SourceId } from '../../api/types';

export interface SourceIconProps {
  source: SourceId;
  className?: string;
}

export function SourceIcon({ source, className = 'w-4 h-4' }: SourceIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`inline-block shrink-0 ${className}`}
    >
      {source === 'shell' && (
        <>
          <path d="M3 4l4 4-4 4" />
          <path d="M9 12h4" />
        </>
      )}
      {source === 'claude' && (
        <>
          <path d="M8 1.5v13" />
          <path d="M1.5 8h13" />
          <path d="M3.4 3.4l9.2 9.2" />
          <path d="M12.6 3.4l-9.2 9.2" />
        </>
      )}
      {source === 'github' && (
        <>
          <circle cx="4" cy="3" r="1.6" />
          <circle cx="4" cy="13" r="1.6" />
          <circle cx="12" cy="8" r="1.6" />
          <path d="M4 4.6v6.8" />
          <path d="M4 4.6c0 2.4 2.5 3.4 6.4 3.4" />
        </>
      )}
    </svg>
  );
}
