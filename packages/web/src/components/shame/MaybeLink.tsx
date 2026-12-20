/**
 * Renders an external link only for https:// URLs; anything else is plain text.
 * Links open in a new tab with rel="noopener noreferrer" and a visible ↗.
 */

import type { ReactNode } from 'react';

export interface MaybeLinkProps {
  href?: string;
  children: ReactNode;
  className?: string;
  linkClassName?: string;
}

export function MaybeLink({ href, children, className = '', linkClassName = '' }: MaybeLinkProps) {
  if (!href || !href.startsWith('https://')) {
    return <span className={className}>{children}</span>;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className} underline decoration-slate-600 underline-offset-2 hover:text-slate-100 hover:decoration-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 rounded-sm ${linkClassName}`}
    >
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (opens in new tab)</span>
    </a>
  );
}
