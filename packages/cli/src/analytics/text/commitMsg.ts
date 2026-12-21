/**
 * Commit-message classification (gh spec 2.4 commit-crimes, ai-coauthor). No dependencies.
 *
 * A crime is a message that is bad itself: vague, desperate, sworn or shouted. An everyday word
 * ("again", "finally", "why") inside a message that says what changed is not one, so the tone rules
 * match the shape of the whole message, never a word anywhere in it.
 */
import { hasProfanity } from './profanity';
import { ACRONYMS } from './tone';

export type CommitCrime = 'lazy' | 'desperate' | 'oops' | 'profane' | 'shouting' | 'stutter';

const CONVENTIONAL_RE =
  /^(?:feat|fix|docs?|chore|refactor|tests?|ci|build|perf|style|revert)(?:\([^)]*\))?!?:\s*/i;

const VAGUE = 'fix(?:es|ed|ing)?|updat(?:e[sd]?|ing)|chang(?:es?|ed|ing)|tweaks?|improvements?|stuff|things?|work';
/** Says nothing, with or without a "chore:" in front. */
const LAZY_RE = new RegExp(
  `^(?:(?:(?:some|more|many|few|a few|minor|small|slight|little|quick|tiny|misc|various|other|another|random|lots of|a bunch of) )*(?:${VAGUE})` +
    `|wip(?: ?\\d+)?|work in progress|progress|more|moar|asdf+|tmp|temp|minor|misc|commit|blah(?: blah)*|[a-z]{1,2})$`,
  'i',
);
/** Vague on its own, but "chore: lint" says enough. */
const LAZY_BARE_RE = /^(?:test(?:ing)?|clean ?up|lint|chores?|experiment(?:ing|s)?)$/i;

const WORKS = "(?:works?|working|fixed|done|pass(?:es|ing)?|builds?|building|compiles?|green|deploy(?:s|ed)?|runs?|running)";
/** Each one is the whole message (prefix, quoted text and end punctuation removed). */
const DESPERATE_RES: RegExp[] = [
  // "please work", "pls", "please just build"
  new RegExp(`^(?:oh |god |ok |now )*(?:please|plz|pls)(?: (?:god|just|please|pls|plz))*(?: (?:work|build|pass|compile|deploy|run|start|stop|help|be (?:green|done|it|the fix)|let (?:this|it|me)\\b.*))?(?: (?:now|this time|already))?$`, 'i'),
  // "try again", "one more time", "last attempt", "attempt 7", "fix ci, take 3"
  /^(?:(?:ok|and|let'?s|let me) )?(?:try(?:ing)?(?: (?:it|this|that))? (?:again|(?:some|any)thing else)|(?:yet )?(?:one more|another|(?:one )?last|final) (?:try|time|shot|attempt|go)|again|once more|and again|(?:attempt|try|take) #?\d+)$/i,
  /^[^,]{1,40}[,:(] ?(?:attempt|try|take) #?\d+\)?$/i,
  // "fix again", "fix the login again", "linter fixes, again"
  /^(?:(?:re)?fix(?:es|ed|ing)?|broken?|broke|revert(?:ing|ed)?)(?: (?:it|this|that|the|my))?(?: (?!(?:to|so|and|when|after|before)\b)(?!\S*ing\b)[\w'-]+){0,2}(?<! (?:works?|runs?|loads?|starts?|builds?|pass|passes)) again$/i,
  /^(?:\S+ ){0,4}\S+, (?:yet )?again$/i,
  // "finally", "finally works", "FINALLY it's fixed", "dark mode finally works"
  new RegExp(`^(?:\\S+ ){0,3}finally(?: (?:it'?s|it|this|that|everything|got (?:it|this|that)))?(?: (?:all|is))?(?: ${WORKS})?(?: now)?$`, 'i'),
  // "hopefully fixed", "hopefully this works", "fix ci (hopefully)"
  new RegExp(`^hopefully(?: (?:it'?s|it|this|that|everything|last|the last))*(?: (?:is|really|actually|one|time|fix|fixes))*(?: (?:it|this|that|${WORKS}))*(?: now)?$`, 'i'),
  /^(?:\S+ ){1,4}\(?hopefully\)?$/i,
  // "why", "why is this broken"
  /^(?:but |oh |god )*why+(?: (?:god|me|oh why|tho|though|(?:is|are|does|do|did|won'?t|isn'?t|doesn'?t|didn'?t|can'?t) (?:it|this|that|you|everything|nothing)\b.*))?$/i,
  // "still broken", "argh", "nothing works"
  /^(?:it'?s |it )?(?:still (?:broken|failing|not working|doesn'?t work)|nothing works|a+r+gh+|sigh|help(?: me)?|kill me|send help)$/i,
];
const HATE_RE = /\bi hate\b/i;

const OOPS = "(?:oo+ps|wh?oops(?:ie)?|my bad|derp|ugh+|d'oh)";
const OOPS_RES: RegExp[] = [
  // "oops, wrong file", but not the "oops page"
  new RegExp(`^${OOPS}\\b(?!-|[:]| (?:pages?|screens?|errors?|messages?|handlers?|dialogs?|toasts?|banners?)\\b)`, 'i'),
  new RegExp(`(?:[,;.(] ?| [–—-]+ )${OOPS}\\)?$`, 'i'),
  // "forgot a file", but not "forgot password link"
  /^(?:i )?forgot\b(?!-| (?:my |your )?(?:password|pass|pw|username|email|pin)\b)/i,
];

const STUTTER_RE = /(?<![\w\-/.@+'])([a-z]{2,}) \1(?![\w\-/@+'(]|\.\w)/gi;
const STUTTER_OK = new Set(['that', 'had', 'blah', 'bye', 'no', 'so', 'very', 'ha', 'yo']);

function hasStutter(text: string): boolean {
  for (const m of text.matchAll(STUTTER_RE)) {
    if (STUTTER_OK.has(m[1].toLowerCase())) continue;
    // "Claude claude" is a name and a command; "Fix fix" and "the the" are stutters.
    const second = m[0].slice(m[1].length + 1);
    if (m[1] === second || m.index === 0) return true;
  }
  return false;
}

/** File names written in capitals by convention. */
const CAPS_FILES = new Set(['CODEOWNERS', 'CONTRIBUTING', 'SECURITY', 'AUTHORS', 'NOTICE', 'VERSION', 'CLAUDE', 'AGENTS', 'CNAME']);

function isShoutingSubject(subject: string): boolean {
  let letters = 0;
  let upper = 0;
  for (const ch of subject) {
    if (ch >= 'a' && ch <= 'z') letters++;
    else if (ch >= 'A' && ch <= 'Z') { letters++; upper++; }
  }
  if (letters < 8 || upper / letters < 0.8) return false;
  // One capitalised name ("Fix INDETERMINATE") is not shouting: it takes two caps words, or nothing but caps.
  const caps = subject.replace(/\b[A-Z][A-Z0-9]*-\d+\b/g, ' ').match(/\b[A-Z]{3,}\b/g) ?? [];
  if (caps.length < 2 && upper < letters) return false;
  return caps.some((w) => !ACRONYMS.has(w) && !CAPS_FILES.has(w));
}

/** Classify a commit subject (first line). Returns all matching categories (may be empty). */
export function classifyCommitMessage(subject: string): CommitCrime[] {
  const first = subject.split(/\r?\n/)[0].trim();
  // nothing, or nothing but punctuation
  if (!/[\p{L}\p{N}]/u.test(first)) return ['lazy'];
  const crimes: CommitCrime[] = [];

  // "fix: wip" is still "wip"; a squash merge's "(#12)" says nothing
  const said = first.replace(/\s*\(#\d+\)$/, '').replace(CONVENTIONAL_RE, '');
  const bare = said === first.replace(/\s*\(#\d+\)$/, '');
  const core = said.replace(/[.!?,\s]+$/, '').replace(/\s+/g, ' ');
  // Quoted words are what the change is about, not how it was said.
  const spoken = (s: string) => s.replace(/`[^`]*`|"[^"]*"|“[^”]*”/g, ' … ').trim();
  const tone = spoken(core).replace(/’/g, "'");

  if (!core || LAZY_RE.test(core) || (bare && LAZY_BARE_RE.test(core))) crimes.push('lazy');
  if (DESPERATE_RES.some((re) => re.test(tone)) || HATE_RE.test(tone)) crimes.push('desperate');
  if (OOPS_RES.some((re) => re.test(tone))) crimes.push('oops');
  if (hasProfanity(spoken(first))) crimes.push('profane');
  if (isShoutingSubject(said)) crimes.push('shouting');
  if (hasStutter(tone)) crimes.push('stutter');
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
