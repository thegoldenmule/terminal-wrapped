/**
 * Main layout shell with dark gradient background
 */

import type { ReactNode } from 'react';
import { Nav, type NavItem } from './Nav';

export interface LayoutShellProps {
  navItems: NavItem[];
  version?: string;
  children: ReactNode;
}

export function LayoutShell({ navItems, version, children }: LayoutShellProps) {
  return (
    <div className="min-h-screen overflow-x-clip bg-gradient-to-br from-slate-950 via-slate-900 to-black text-slate-50">
      {navItems.length > 0 && <Nav items={navItems} />}
      <main className="max-w-5xl mx-auto px-4 pt-20 pb-16">{children}</main>
      <footer className="text-center py-8 px-4 text-slate-400 text-sm">
        Generated locally by Terminal Wrapped{version ? ` v${version}` : ''} · Your stats never left this machine.
      </footer>
    </div>
  );
}
