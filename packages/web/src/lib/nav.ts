/**
 * Nav items for the current availability (§1.3).
 * Single-chapter items are candidates; Nav hides ids that are not in the DOM.
 */

import type { SourceId, Stats } from '../api/types';
import type { Availability } from './availability';
import { SOURCE_STYLES } from './styles';

export interface NavItem {
  id: string;
  label: string;
  source?: SourceId;
}

const SINGLE_SECTIONS: Record<SourceId, { id: string; label: string }[]> = {
  shell: [
    { id: 'commands', label: 'Commands' },
    { id: 'activity', label: 'Activity' },
    { id: 'categories', label: 'Categories' },
    { id: 'secrets', label: 'Secrets' },
    { id: 'highlights', label: 'Highlights' },
  ],
  claude: [
    { id: 'claude-overview', label: 'Overview' },
    { id: 'claude-rhythm', label: 'Rhythm' },
    { id: 'claude-relationship', label: 'Relationship' },
    { id: 'claude-typos', label: 'Typos' },
    { id: 'claude-graveyard', label: 'Graveyard' },
  ],
  github: [
    { id: 'gh-overview', label: 'Overview' },
    { id: 'gh-prs', label: 'PRs' },
    { id: 'gh-commits', label: 'Commits' },
    { id: 'gh-graveyard', label: 'Graveyard' },
  ],
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function buildNavItems(av: Availability, _stats: Stats): NavItem[] {
  if (av.chapters.length === 0) return [];
  const items: NavItem[] = [];
  if (av.multi) {
    items.push({ id: 'hero', label: 'Intro' });
    for (const ch of av.chapters) {
      items.push({ id: `chapter-${ch}`, label: SOURCE_STYLES[ch].navLabel, source: ch });
    }
  } else {
    const ch = av.chapters[0];
    items.push({ id: 'hero', label: 'Summary' });
    for (const s of SINGLE_SECTIONS[ch]) items.push({ ...s, source: ch });
  }
  if (av.combined) items.push({ id: 'shame', label: 'Shame' });
  items.push({ id: 'share', label: 'Share' });
  return items;
}
