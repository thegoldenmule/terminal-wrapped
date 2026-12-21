/** Commit-message classification (gh spec 2.4 commit-crimes, ai-coauthor). No dependencies. */
import { hasProfanity } from './profanity';
import { ACRONYMS } from './tone';

export type CommitCrime = 'lazy' | 'desperate' | 'oops' | 'profane' | 'shouting' | 'stutter';

const LAZY_RE =
  /^(wip|fix(es|ed)?|update[sd]?|changes?|stuff|asdf+|test(ing)?|tmp|temp|minor|misc|cleanup|lint|commit|\.+|-+|[a-z]{1,2})$/i;
const DESPERATE_RE =
  /\b(please work|plz|pls|why+|finally|hopefully|try again|attempt \d+|one more|again|i hate)\b/i;
const OOPS_RE = /\b(oops|whoops|my bad|forgot|derp|ugh)\b/i;
const STUTTER_RE = /\b([a-z]+)\s+\1\b/i;
const STUTTER_OK = new Set(['that', 'had']);

function isShoutingSubject(subject: string): boolean {
  let letters = 0;
  let upper = 0;
  for (const ch of subject) {
    if (ch >= 'a' && ch <= 'z') letters++;
    else if (ch >= 'A' && ch <= 'Z') { letters++; upper++; }
  }
  if (letters < 8 || upper / letters < 0.8) return false;
  // at least one all-caps non-acronym word of 3+ letters
  const words = subject.match(/\b[A-Z]{3,}\b/g) ?? [];
  return words.some((w) => !ACRONYMS.has(w));
}

/** Classify a commit subject (first line). Returns all matching categories (may be empty). */
export function classifyCommitMessage(subject: string): CommitCrime[] {
  if (!subject) return [];
  const first = subject.split(/\r?\n/)[0].trim();
  if (!first) return [];
  const crimes: CommitCrime[] = [];

  // "fix." / "wip!!" still count as lazy; a subject of only dots/dashes is kept as-is
  const core = /^[.\-]+$/.test(first) ? first : first.replace(/[.!\s]+$/, '');
  if (LAZY_RE.test(core)) crimes.push('lazy');
  if (DESPERATE_RE.test(first)) crimes.push('desperate');
  if (OOPS_RE.test(first)) crimes.push('oops');
  if (hasProfanity(first)) crimes.push('profane');
  if (isShoutingSubject(first)) crimes.push('shouting');
  const st = first.match(STUTTER_RE);
  if (st && !STUTTER_OK.has(st[1].toLowerCase())) crimes.push('stutter');
  return crimes;
}

const TRAILER_RE =
  /^\s*(Co-authored-by|Signed-off-by|Reviewed-by|Acked-by|Tested-by|Reported-by|Suggested-by|Helped-by|Cc|Change-Id|Claude-Session|Generated-by|Assisted-by)\s*:.*$/i;
const AI_FOOTER_RE = /(🤖\s*)?Generated with \[?(Claude Code|Claude|Copilot|Cursor|Codex|Aider)\]?/i;
const SESSION_URL_RE = /^\s*https?:\/\/claude\.ai\/code\/\S*\s*$/i;

/** Remove Co-authored-by/Signed-off-by etc trailers and "🤖 Generated with" footers. */
export function stripTrailers(message: string): string {
  if (!message) return '';
  const lines = message.replace(/\r\n?/g, '\n').split('\n');
  const kept = lines.filter(
    (l) => !TRAILER_RE.test(l) && !AI_FOOTER_RE.test(l) && !SESSION_URL_RE.test(l),
  );
  return kept.join('\n').replace(/\s+$/, '');
}

const COAUTHOR_RE = /^\s*Co-authored-by:\s*(.+?)\s*(?:<([^>]*)>)?\s*$/gim;

export function parseCoAuthors(message: string): { name: string; email: string }[] {
  if (!message) return [];
  const out: { name: string; email: string }[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(COAUTHOR_RE.source, COAUTHOR_RE.flags);
  while ((m = re.exec(message)) !== null) {
    const name = m[1].trim();
    if (name) out.push({ name, email: (m[2] ?? '').trim() });
  }
  return out;
}

export const AI_COAUTHOR_RE = /claude|anthropic|copilot|cursor|codex|openai|gemini|devin|aider|windsurf/i;

/** Claude and Devin are also people's names, so those need the product's name or its email. */
const AI_NAME_RE =
  /^(claude|devin)$|^claude[ -](code|opus|sonnet|haiku|fable|instant|ai\b|v?\d)|^devin[ -]?ai|anthropic|copilot|cursor|codex|openai|gemini|aider|windsurf/i;
const AI_EMAIL_RE = /anthropic\.com$|openai\.com$|devin-ai|copilot|cursor|codex|gemini|aider|windsurf/i;

export function isAiCoauthor(c: { name: string; email: string }): boolean {
  return AI_NAME_RE.test(c.name) || AI_EMAIL_RE.test(c.email);
}

/** True when the message carries an AI "Generated with" footer (e.g. "🤖 Generated with [Claude Code]"). */
export function isAiGeneratedMessage(message: string): boolean {
  if (!message) return false;
  return /🤖\s*Generated with/i.test(message) || /Generated with \[(Claude Code|Copilot|Cursor|Codex|Aider)\]/i.test(message);
}

/** Canonical display name for an AI co-author ("Claude", "Copilot", ...), or the raw name. */
export function aiCoauthorName(c: { name: string; email: string }): string {
  const m = `${c.name} ${c.email}`.match(AI_COAUTHOR_RE);
  if (!m) return c.name;
  const k = m[0].toLowerCase();
  const map: Record<string, string> = {
    claude: 'Claude', anthropic: 'Claude', copilot: 'Copilot', cursor: 'Cursor', codex: 'Codex',
    openai: 'OpenAI', gemini: 'Gemini', devin: 'Devin', aider: 'Aider', windsurf: 'Windsurf',
  };
  return map[k] ?? c.name;
}
