/**
 * Cross-source callouts for the finale (§6.4). Only computed when av.multi; at most 3.
 */

import type { SourceId, Stats } from '../api/types';
import type { Availability } from './availability';
import { formatNumber, formatPercent } from './format';
import { findItem } from './shame';

export interface Callout {
  id: string;
  title: string;
  /** **bold** allowed */
  body: string;
  sources: SourceId[];
}

const n = (v: number) => formatNumber(v);

export function getCrossSourceCallouts(stats: Stats, av: Availability): Callout[] {
  if (!av.multi) return [];
  const out: Callout[] = [];
  const claude = av.claude ? stats.claude! : null;
  const github = av.github ? stats.github! : null;
  const ghItems = github?.shame.items ?? [];
  const emb = claude?.embarrassing;

  // 1. yes-to-everything
  if (emb && github && emb.yesMan.count >= 10) {
    const stamp = findItem(ghItems, 'rubber-stamp') ?? findItem(ghItems, 'lgtm-huge');
    if (stamp) {
      out.push({
        id: 'yes-to-everything',
        title: 'Consistent, At Least',
        body: `You said **yes** to Claude without reading **${n(emb.yesMan.count)}** times and approved **${n(stamp.count)}** PRs at superhuman speed. Same energy.`,
        sources: ['claude', 'github'],
      });
    }
  }

  // 2. angry-everywhere
  if (emb && github && emb.temper.heatedPrompts >= 3) {
    const temper = findItem(ghItems, 'temper');
    if (temper) {
      out.push({
        id: 'angry-everywhere',
        title: 'Angry Everywhere',
        body: `**${n(emb.temper.heatedPrompts)}** meltdowns at Claude, **${n(temper.count)}** heated comments on GitHub. The common factor is you.`,
        sources: ['claude', 'github'],
      });
    }
  }

  // 3. serial-abandoner
  if (emb && github) {
    const ghost = findItem(ghItems, 'ghost-towns');
    const a = emb.abandonedProjects.projects.length;
    const b = ghost?.count ?? 0;
    if (ghost && a > 0 && b > 0 && a + b >= 3) {
      let body = `**${n(a)}** projects ghosted in Claude, **${n(b)}** repos left to rot on GitHub.`;
      const repoTails = new Set(ghost.receipts.map((r) => r.label.split('/').pop()?.toLowerCase() ?? ''));
      const twice = emb.abandonedProjects.projects.find((p) => repoTails.has(p.name.toLowerCase()));
      if (twice) body += ` **${twice.name}** died twice.`;
      out.push({ id: 'serial-abandoner', title: 'Serial Abandoner', body, sources: ['claude', 'github'] });
    }
  }

  // 4. night-shift
  {
    const s = av.shell ? stats.activityByHour.filter((h) => h.hour >= 0 && h.hour <= 4).reduce((sum, h) => sum + h.count, 0) : 0;
    const c = emb ? emb.lateNight.prompts : 0;
    const g = findItem(ghItems, 'late-night')?.count ?? 0;
    const positives = [s, c, g].filter((v) => v > 0).length;
    if (positives >= 2 && s + c + g >= 20) {
      const midnight: string[] = [];
      if (s > 0) midnight.push(`**${n(s)}** commands`);
      if (g > 0) midnight.push(`**${n(g)}** commits`);
      const sentences: string[] = [];
      if (midnight.length) sentences.push(`After midnight: ${midnight.join(', ')}.`);
      if (c > 0) sentences.push(`After 2 AM: **${n(c)}** Claude prompts.`);
      const sources: SourceId[] = [];
      if (s > 0) sources.push('shell');
      if (c > 0) sources.push('claude');
      if (g > 0) sources.push('github');
      out.push({ id: 'night-shift', title: 'The Night Shift', body: sentences.join(' '), sources });
    }
  }

  // 5. who-wrote-this
  if (claude && github && github.commits.aiCoauthored > 0) {
    const denom = github.commits.analyzed || github.commits.total || 1;
    out.push({
      id: 'who-wrote-this',
      title: 'Who Wrote This?',
      body: `**${formatPercent(github.commits.aiCoauthored / denom)}** of your commits were co-authored by AI, and you spent **${n(claude.totals.activeHours)}** hours prompting Claude.`,
      sources: ['claude', 'github'],
    });
  }

  return out.slice(0, 3);
}
