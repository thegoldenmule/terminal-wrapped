/**
 * Severity label: chilis (decorative) + text. Never color alone.
 */

import { SEVERITY_STYLES } from '../../lib/styles';

export interface SeverityPillProps {
  severity: 1 | 2 | 3;
}

export function SeverityPill({ severity }: SeverityPillProps) {
  const sev = SEVERITY_STYLES[severity] ?? SEVERITY_STYLES[1];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${sev.pill}`}
    >
      <span aria-hidden="true">{'🌶'.repeat(sev.chilis)}</span>
      <span className="sr-only">Severity: </span>
      <span>{sev.label}</span>
    </span>
  );
}
