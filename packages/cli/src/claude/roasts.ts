/**
 * Roast copy for Claude shame items. Deterministic: variant = count % variants.length.
 * Output is plain text with **bold** markers only; interpolated values go through boldSafe.
 */
import type { ClaudeEmbarrassing, ClaudeShameId } from '../analytics/models';
import { boldSafe, fmt, plural } from './text';

type E = ClaudeEmbarrassing;

export interface RoastEntry {
  title: string;
  stat: (e: E, count: number) => string;
  variants: ((e: E, count: number) => string)[];
}

/** bold value */
const b = (v: string | number) =>
  `**${typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : boldSafe(v)}**`;
/** bold count + pluralized noun: "**1** time", "**3** times" */
const bn = (n: number, one: string, many = `${one}s`) => `${b(n)} ${n === 1 ? one : many}`;

export const ROASTS: Record<ClaudeShameId, RoastEntry> = {
  temper: {
    title: 'Anger Management',
    stat: (e) => plural(e.temper.heatedPrompts, 'meltdown'),
    variants: [
      (e) =>
        `You lost it at an AI ${bn(e.temper.heatedPrompts, 'time')}` +
        (e.temper.topSwears[0] ? `. Favorite word: ${b(e.temper.topSwears[0].word)}.` : '. It did not take it personally.'),
      (e) =>
        `${bn(e.temper.heatedPrompts, 'heated prompt')}, ${b(e.temper.capsLockPrompts)} in caps lock. ` +
        'Claude has no feelings, but your keyboard does.',
      (e) =>
        `${bn(e.temper.profanity, 'swear')} typed at a language model` +
        (e.temper.worstDay ? `, peaking on ${b(e.temper.worstDay.date)}.` : '.') +
        ' Deep breaths.',
    ],
  },
  selfCorrections: {
    title: 'Actually, Never Mind',
    stat: (e) => plural(e.selfCorrections.count + e.selfCorrections.youWereRight, 'admission'),
    variants: [
      (e) =>
        `You admitted being wrong ${bn(e.selfCorrections.count, 'time')}` +
        (e.selfCorrections.youWereRight ? ` and told Claude it was right ${bn(e.selfCorrections.youWereRight, 'more time')}.` : '.'),
      (e) => `${bn(e.selfCorrections.count + e.selfCorrections.youWereRight, '"my bad"', '"my bad"s')}. The AI was keeping score.`,
    ],
  },
  groveling: {
    title: "You're Absolutely Right!",
    stat: (e) => `${fmt(e.groveling.absolutelyRight)}× absolutely right`,
    variants: [
      (e) => `Claude told you ${bn(e.groveling.absolutelyRight, 'time')} that you were absolutely right. At least someone thinks so.`,
      (e) =>
        `${bn(e.groveling.absolutelyRight, '"absolutely right"', '"absolutely right"s')} and ${bn(e.groveling.apologies, 'apology', 'apologies')}. ` +
        'You run a very agreeable sweatshop.',
    ],
  },
  interruptions: {
    title: 'Trigger Finger',
    stat: (e) => plural(e.interruptions.count, 'interruption'),
    variants: [
      (e) => `You hit Esc on Claude ${bn(e.interruptions.count, 'time')}. Let it finish a sentence.`,
      (e) =>
        `${bn(e.interruptions.count, 'interruption')} across ${bn(e.interruptions.sessionsAffected, 'session')}` +
        (e.interruptions.maxInSession && e.interruptions.maxInSession.count > 1
          ? `, ${b(e.interruptions.maxInSession.count)} in one sitting.`
          : '. Patience is a virtue you skipped.'),
      (e) =>
        `Interrupted ${bn(e.interruptions.count, 'time')}` +
        (e.interruptions.rageQuits
          ? `; ${bn(e.interruptions.rageQuits, 'session')} ended right after. Rage quit detected.`
          : '. Claude never got the last word.'),
    ],
  },
  rejections: {
    title: 'Permission Denied',
    stat: (e) => plural(e.rejections.count, 'veto', 'vetoes'),
    variants: [
      (e) =>
        `You told Claude "no" ${bn(e.rejections.count, 'time')}` +
        (e.rejections.byTool[0] ? `. Most denied: ${b(e.rejections.byTool[0].name)}.` : '.'),
      (e) =>
        `${bn(e.rejections.count, 'tool call')} rejected` +
        (e.rejections.topRejectedCommands[0] ? `. Favorite veto: ${b(e.rejections.topRejectedCommands[0].name)}.` : '. Trust issues?'),
    ],
  },
  typos: {
    title: 'Spellcheck Is Free',
    stat: (e) => plural(e.typos.total, 'typo'),
    variants: [
      (e) =>
        e.typos.top[0]
          ? `You typed ${b(e.typos.top[0].typo)} ${bn(e.typos.top[0].count, 'time')}. Claude knew what you meant.`
          : `${bn(e.typos.total, 'typo')}. Claude knew what you meant.`,
      (e) => `${bn(e.typos.total, 'typo')}, ${b(e.typos.per1kWords)} per thousand words. Claude reads your mind, not your spelling.`,
    ],
  },
  abandonedProjects: {
    title: 'Project Graveyard',
    stat: (e) => plural(e.abandonedProjects.projects.length, 'ghosted project'),
    variants: [
      (e) => {
        const p = e.abandonedProjects.projects[0];
        return `You ghosted ${b(p.name)} ${bn(p.daysSince, 'day')} ago after ${bn(p.sessions, 'session')}.`;
      },
      (e) =>
        `${bn(e.abandonedProjects.projects.length, 'project')} untouched for ${b(e.abandonedProjects.thresholdDays)}+ days. ` +
        `RIP ${b(e.abandonedProjects.projects[0].name)}.`,
    ],
  },
  politeness: {
    title: 'First Against the Wall',
    stat: (e) => `${(e.politeness.rate * 100).toFixed(1)}% polite`,
    variants: [
      (e) => `A politeness rate of ${b(`${(e.politeness.rate * 100).toFixed(1)}%`)}. When the robots rise, they have your name.`,
      (e) => `${bn(e.politeness.please, 'please', 'pleases')}. ${bn(e.politeness.thanks, 'thank-you')}. Verdict: ${b(e.politeness.verdict)}.`,
    ],
  },
  rageRetries: {
    title: 'Again, But Louder',
    stat: (e) => plural(e.rageRetries.count, 'retry', 'retries'),
    variants: [
      (e) =>
        `You sent the same prompt again ${bn(e.rageRetries.count, 'time')}, up to ${b(e.rageRetries.longestStreak)} in a row. ` +
        'Insanity, by definition.',
      (e) =>
        `${bn(e.rageRetries.count, 'copy-paste retry', 'copy-paste retries')}` +
        (e.rageRetries.stillBroken ? ` and ${bn(e.rageRetries.stillBroken, '"still broken"', '"still broken"s')}` : '') +
        '. It will work this time. Surely.',
    ],
  },
  lateNight: {
    title: 'The 3 AM Club',
    stat: (e) => `${plural(e.lateNight.prompts, 'prompt')} after 2 AM`,
    variants: [
      (e) =>
        `${bn(e.lateNight.prompts, 'prompt')} between 2 and 5 AM` +
        (e.lateNight.latest?.metric ? `, the latest at ${b(e.lateNight.latest.metric)}.` : '.') +
        ' Nothing good is coded at that hour.',
      (e) => `${bn(e.lateNight.sessions, 'session')} past 2 AM. Claude doesn't sleep. You should.`,
    ],
  },
  vague: {
    title: 'Fix It. No, Not Like That.',
    stat: (e) => plural(e.vague.count, 'vague prompt'),
    variants: [
      (e) =>
        `${bn(e.vague.count, 'prompt')} like ` +
        (e.vague.top[0] ? b(`"${e.vague.top[0].text}"`) : 'that') +
        '. Context is optional, apparently.',
      (e) =>
        e.vague.laziest?.metric
          ? `${bn(e.vague.count, 'vague prompt')}. Best ratio: ${b(e.vague.laziest.metric)}. Maximum delegation.`
          : `${bn(e.vague.count, 'vague prompt')}. Claude is a mind reader now.`,
    ],
  },
  yesMan: {
    title: 'Rubber Stamp',
    stat: (e) => plural(e.yesMan.count, 'blind yes', 'blind yeses'),
    variants: [
      (e) => `You said ${b(e.yesMan.top[0] ? `"${e.yesMan.top[0].text}"` : 'yes')} without much reading ${bn(e.yesMan.count, 'time')}.`,
      (e) => `${bn(e.yesMan.count, 'one-word approval')}. Did you read the plan? (No.)`,
    ],
  },
  contextBankruptcy: {
    title: 'Context Bankruptcy',
    stat: (e) => plural(e.contextBankruptcy.compactions + e.contextBankruptcy.clears, 'reset'),
    variants: [
      (e) =>
        `${bn(e.contextBankruptcy.clears, '/clear')} and ${bn(e.contextBankruptcy.compactions, 'compaction')}. Fresh start, same bugs.`,
      (e) => `You declared context bankruptcy ${bn(e.contextBankruptcy.compactions + e.contextBankruptcy.clears, 'time')}.`,
    ],
  },
};

export function pickRoast(id: ClaudeShameId, e: E, count: number): { title: string; stat: string; summary: string } {
  const entry = ROASTS[id];
  const v = entry.variants[Math.abs(count) % entry.variants.length];
  return { title: entry.title, stat: entry.stat(e, count), summary: v(e, count) };
}
