/** Which kind of defendant the charges describe. */
import type { GitHubShameId, Persona, PersonaId, ShameItem } from './models';

type Axis = Exclude<PersonaId, 'clean'>;

/** Every charge belongs to exactly one axis. */
export const CHARGE_AXIS: Record<GitHubShameId, Axis> = {
  'cowboy-merge': 'outlaw',
  'force-pushes': 'outlaw',
  'admin-merges': 'outlaw',
  'friday-merges': 'outlaw',
  'ghost-towns': 'undertaker',
  'stale-prs': 'undertaker',
  'draft-forever': 'undertaker',
  'left-to-die': 'undertaker',
  'abandoned-new-repos': 'undertaker',
  'rubber-stamp': 'rubber-stamp',
  'lgtm-huge': 'rubber-stamp',
  'approved-then-reverted': 'rubber-stamp',
  'bot-babysitter': 'rubber-stamp',
  'terminal-approvals': 'rubber-stamp',
  'ignored-reviews': 'ghost',
  'ghosted-issues': 'ghost',
  'merged-red': 'arsonist',
  reverted: 'arsonist',
  'red-pr-rate': 'arsonist',
  'fix-spiral': 'arsonist',
  'ci-babysitter': 'arsonist',
  'self-revert': 'retraction',
  concessions: 'retraction',
  'changes-requested': 'retraction',
  'rejected-issues': 'retraction',
  'ai-coauthor': 'robot-manager',
  'commit-crimes': 'commit-poet',
  typos: 'commit-poet',
  temper: 'commit-poet',
  'late-night': 'vampire',
};

/** In table order: ties between axes go to the earlier one. `{year}` in a line is the wrapped year. */
export const PERSONAS: Record<PersonaId, Omit<Persona, 'id' | 'sideOf'>> = {
  outlaw: { name: 'The Outlaw', line: 'Follows the best practices {year} has to offer.', sentence: 'Go 90 days without --force. Supervised.' },
  undertaker: { name: 'The Undertaker', line: 'Starts things. Buries them. Starts more things.', sentence: 'Archive one repo a day until the grief passes.' },
  'rubber-stamp': { name: 'The Human Rubber Stamp', line: 'Trusts everyone. Reads nothing.', sentence: 'Read one diff to the end. Any diff.' },
  ghost: { name: 'The Ghost', line: 'Was requested. Did not appear.', sentence: 'Reply to everyone. Start with "sorry for the delay".' },
  arsonist: { name: 'The Arsonist Firefighter', line: 'First on the scene. Every time.', sentence: 'Wait for green once. See how it feels.' },
  retraction: { name: 'The Walking Retraction', line: 'Confident, then corrected.', sentence: 'Be right the first time. Once. Pick a day.' },
  'robot-manager': { name: 'The Middle Manager of Robots', line: 'Delegates upward, downward and to a language model.', sentence: 'Write one function by hand. Tell nobody.' },
  'commit-poet': { name: 'The Commit Poet', line: 'Says very little. Says it badly.', sentence: 'Write one commit message with a verb and an object.' },
  vampire: { name: 'The Vampire', line: 'Ships in the dark.', sentence: 'Commit once in daylight. Supervised.' },
  clean: { name: 'Suspiciously Clean', line: 'Nobody is this tidy.', sentence: 'Make one mistake publicly. For morale.' },
};

const AXIS_ORDER = Object.keys(PERSONAS).filter((k) => k !== 'clean') as Axis[];

/** Axis score = best contribution + half the second best. */
export function axisScores(items: Pick<ShameItem, 'id' | 'contribution'>[]): Record<Axis, number> {
  const out = Object.fromEntries(AXIS_ORDER.map((a) => [a, 0])) as Record<Axis, number>;
  for (const axis of AXIS_ORDER) {
    const cs = items
      .filter((i) => CHARGE_AXIS[i.id] === axis)
      .map((i) => i.contribution)
      .sort((a, b) => b - a);
    out[axis] = (cs[0] ?? 0) + (cs[1] ?? 0) / 2;
  }
  return out;
}

const clean = (): Persona => ({ id: 'clean', ...PERSONAS.clean });

/**
 * `items` are ranked (rankShame output); `score` is the 0-100 shame score. Highest axis wins, ties
 * by table order; the runner-up becomes `sideOf` when it scores at least 30% of the winner. `year` is
 * the wrapped year (`period.label`), as the page shows it.
 */
export function buildPersona(items: ShameItem[], score: number, year: string): Persona {
  if (!items.length || score < 15) return clean();
  const scores = axisScores(items);
  // stable sort keeps table order for ties
  const ranked = [...AXIS_ORDER].sort((a, b) => scores[b] - scores[a]);
  const [first, second] = ranked;
  if (!(scores[first] > 0)) return clean();
  const persona: Persona = { id: first, ...PERSONAS[first], line: PERSONAS[first].line.replace('{year}', year) };
  if (second && scores[second] > 0 && scores[second] >= 0.3 * scores[first]) persona.sideOf = PERSONAS[second].name;
  return persona;
}
