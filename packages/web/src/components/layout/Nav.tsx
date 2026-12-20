/**
 * Fixed navigation with section anchors.
 * Active item = first item (in items order) whose target currently intersects the focus band;
 * if none does, the previous active item stays. Items whose target is not in the DOM are hidden.
 */

import { useEffect, useState } from 'react';
import type { NavItem } from '../../lib/nav';
import { SOURCE_STYLES } from '../../lib/styles';

export type { NavItem };

export interface NavProps {
  items: NavItem[];
}

export function Nav({ items }: NavProps) {
  const [activeSection, setActiveSection] = useState<string>(items[0]?.id || '');
  const [present, setPresent] = useState<Set<string> | null>(null);

  useEffect(() => {
    const intersecting = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) intersecting.add(entry.target.id);
          else intersecting.delete(entry.target.id);
        }
        const first = items.find((item) => intersecting.has(item.id));
        if (first) setActiveSection(first.id);
      },
      {
        rootMargin: '-20% 0px -60% 0px',
        threshold: 0,
      },
    );

    const found = new Set<string>();
    for (const item of items) {
      const element = document.getElementById(item.id);
      if (element) {
        observer.observe(element);
        found.add(item.id);
      }
    }
    const raf = requestAnimationFrame(() => setPresent(found));

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [items]);

  const handleClick = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      setActiveSection(id);
    }
  };

  const visibleItems = present ? items.filter((item) => present.has(item.id)) : items;

  return (
    <nav
      aria-label="Sections"
      className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-md border-b border-slate-800"
    >
      <div className="max-w-5xl mx-auto px-4">
        <div className="flex items-center justify-between gap-4 h-14">
          <span className="hidden sm:inline text-sm font-semibold text-slate-200 whitespace-nowrap">
            Terminal Wrapped
          </span>
          <div className="flex min-w-0 gap-1 overflow-x-auto">
            {visibleItems.map((item) => {
              const active = activeSection === item.id;
              const activeClass = item.source ? SOURCE_STYLES[item.source].navActive : 'text-primary bg-primary/10';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleClick(item.id)}
                  aria-current={active ? 'true' : undefined}
                  className={`px-3 py-1.5 text-sm rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active ? activeClass : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
}
