/**
 * Highlight iconKey → emoji.
 */

export const ICON_MAP: Record<string, string> = {
  star: '⭐',
  moon: '🌙',
  sun: '☀️',
  flame: '🔥',
  'git-branch': '🌿',
  box: '📦',
  shield: '🛡️',
  'check-circle': '✅',
  layers: '📚',
  zap: '⚡',
  alert: '⚠️',
  robot: '🤖',
  rage: '😤',
  typo: '✍️',
  ghost: '👻',
  interrupt: '✋',
  grovel: '🙇',
  prayer: '🙏',
  stamp: '👍',
  inbox: '📥',
  revert: '↩️',
  skull: '💀',
  merge: '🔀',
  clock: '⏰',
  bot: '🤖',
};

export function iconFor(key?: string): string {
  return (key && ICON_MAP[key]) || '✨';
}
