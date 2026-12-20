/**
 * Claude highlights. `**bold**` markers only; never quotes from prompts.
 */
import type { ClaudeStats, Highlight } from '../analytics/models';
import { boldSafe, compact, fmt } from './text';

const b = (v: string | number) =>
  `**${typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : boldSafe(v)}**`;

export function temperTier(heated: number): string | null {
  if (heated >= 30) return 'Anger Management Candidate';
  if (heated >= 10) return 'Keyboard Warrior';
  if (heated >= 3) return 'Mild Irritation';
  return null;
}

export function generateClaudeHighlights(c: Omit<ClaudeStats, 'highlights'>): Highlight[] {
  const e = c.embarrassing;
  const out: Highlight[] = [];

  if (c.totals.sessions > 0) {
    out.push({
      id: 'claude-tokens',
      title: 'Token Furnace',
      description:
        `You burned through ${b(`${compact(c.tokens.total)} tokens`)} with Claude` +
        (c.tokens.warAndPeace >= 0.1 ? `, about ${b(`${c.tokens.warAndPeace} War and Peaces`)}.` : '.'),
      iconKey: 'robot',
    });
  }
  if (e.groveling.absolutelyRight >= 5) {
    out.push({
      id: 'claude-absolutely-right',
      title: "You're Absolutely Right!",
      description: `Claude told you ${b("You're absolutely right")} ${fmt(e.groveling.absolutelyRight)} times. At least someone thinks so.`,
      iconKey: 'grovel',
    });
  }
  const tier = temperTier(e.temper.heatedPrompts);
  if (tier) {
    out.push({
      id: 'claude-temper',
      title: tier,
      description:
        `${b(e.temper.heatedPrompts)} meltdowns.` +
        (e.temper.topSwears[0] ? ` Your favorite word: ${b(e.temper.topSwears[0].word)}.` : ''),
      iconKey: 'rage',
    });
  }
  if (e.interruptions.count >= 10) {
    out.push({
      id: 'claude-trigger-finger',
      title: 'Trigger Finger',
      description: `Interrupted Claude ${b(e.interruptions.count)} times. Let it finish a sentence.`,
      iconKey: 'interrupt',
    });
  }
  if (e.typos.total >= 10 && e.typos.top[0]) {
    const t = e.typos.top[0];
    out.push({
      id: 'claude-typos',
      title: 'Spellcheck Is Free',
      description: `You typed ${b(t.typo)} ${fmt(t.count)} ${t.count === 1 ? 'time' : 'times'}. Claude knew what you meant.`,
      iconKey: 'typo',
    });
  }
  if (e.abandonedProjects.projects.length >= 1) {
    out.push({
      id: 'claude-graveyard',
      title: 'Project Graveyard',
      description: `${b(e.abandonedProjects.projects.length)} ${e.abandonedProjects.projects.length === 1 ? 'project' : 'projects'} ghosted, RIP ${b(e.abandonedProjects.projects[0].name)}.`,
      iconKey: 'ghost',
    });
  }
  if (e.politeness.rate >= 0.2 || (e.politeness.rate < 0.02 && c.totals.prompts >= 50)) {
    out.push({
      id: 'claude-politeness',
      title: e.politeness.verdict,
      description:
        e.politeness.rate >= 0.2
          ? `${b(`${Math.round(e.politeness.rate * 100)}%`)} of your prompts said please or thanks. The robots will remember.`
          : `Only ${b(e.politeness.politePrompts)} polite prompts out of ${fmt(c.totals.prompts)}. The robots will remember.`,
      iconKey: 'prayer',
    });
  }
  if (e.lateNight.prompts >= 5) {
    out.push({
      id: 'claude-3am',
      title: 'The 3 AM Club',
      description: `${b(e.lateNight.prompts)} prompts between 2 and 5 AM.`,
      iconKey: 'moon',
    });
  }
  if (e.rageRetries.count >= 3) {
    out.push({
      id: 'claude-rage-retry',
      title: 'Again, But Louder',
      description: `Same prompt, again, louder: ${b(e.rageRetries.count)} times.`,
      iconKey: 'rage',
    });
  }
  if (e.vague.laziest?.metric) {
    const m = /^(\d+ words?) -> ([\d,]+ tokens)/.exec(e.vague.laziest.metric);
    if (m) {
      out.push({
        id: 'claude-delegation',
        title: 'Maximum Delegation',
        description: `${b(m[1])} → ${b(m[2])}. Maximum delegation.`,
        iconKey: 'robot',
      });
    }
  }
  if (e.yesMan.count >= 50) {
    out.push({
      id: 'claude-rubber-stamp',
      title: 'Rubber Stamp',
      description: `You said "yes" without reading ${b(e.yesMan.count)} times.`,
      iconKey: 'grovel',
    });
  }
  return out;
}
