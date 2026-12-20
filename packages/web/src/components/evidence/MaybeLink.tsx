/**
 * Renders an external link only for https:// URLs (from Receipt.url); anything else is plain text.
 * Links open in a new tab with rel="noreferrer" and a visible ↗.
 */

import type { ReactNode } from 'react';

export interface MaybeLinkProps {
  href?: string;
  children: ReactNode;
  className?: string;
}

export function MaybeLink({ href, children, className = '' }: MaybeLinkProps) {
  if (!href || !href.startsWith('https://')) {
    return <span className={className}>{children}</span>;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`${className} focus-ring rounded-sm underline decoration-1 underline-offset-2 hover:decoration-2`}
    >
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (opens in new tab)</span>
    </a>
  );
}
