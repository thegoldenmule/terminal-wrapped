/**
 * Tone heuristics shared by the Claude + GitHub sources. No dependencies.
 * Weights follow claude-spec §2 detector 1 (shared-contract §4).
 */
import { findSwears } from './profanity';

export interface TemperResult {
  score: number;
  reasons: string[];       // subset of ['profanity', 'insult', 'caps', 'punctuation', 'phrase']
  profanityHits: number;
  isCaps: boolean;
  swears: string[];
}

/** Uppercase tokens that are not shouting. */
export const ACRONYMS: Set<string> = new Set([
  'API', 'APIS', 'JSON', 'URL', 'URLS', 'URI', 'CSS', 'HTML', 'PR', 'PRS', 'CI', 'CD', 'SQL', 'AWS', 'GCP',
  'README', 'TODO', 'FIXME', 'ENV', 'HTTP', 'HTTPS', 'CLI', 'UI', 'UX', 'ID', 'IDS', 'NPM', 'PNPM', 'TS',
  'JS', 'JSX', 'TSX', 'YAML', 'YML', 'XML', 'SSH', 'DNS', 'JWT', 'OK', 'LGTM', 'WIP', 'FYI', 'ASAP',
  'IMO', 'IMHO', 'TBD', 'TLDR', 'BTW', 'IIRC', 'AFAIK', 'PDF', 'CSV', 'IDE', 'OS', 'CPU', 'GPU', 'RAM',
  'SDK', 'UUID', 'TLS', 'SSL', 'TCP', 'UDP', 'IP', 'REST', 'CRUD', 'ORM', 'MVP', 'QA', 'PRD', 'MCP',
  'LLM', 'AI', 'ML', 'GH', 'MR', 'DB', 'EOF', 'UTC', 'CORS', 'CSRF', 'XSS', 'SSO', 'SAML', 'ETA',
  'DOM', 'SVG', 'PNG', 'JPG', 'GIF', 'ASCII', 'UTF', 'NOTE', 'CHANGELOG', 'LICENSE',
  'MD', 'IO', 'K8S', 'EC2', 'S3', 'IAM', 'VPC', 'RDS', 'GCS', 'GKE', 'EKS', 'AKS', 'VM', 'VMS', 'TTL',
  'RPC', 'GRPC', 'SMTP', 'IMAP', 'FTP', 'SFTP', 'CDN', 'SEO', 'KPI', 'OKR', 'PM', 'AM', 'USA', 'UK', 'EU',
  'NPX', 'CJS', 'ESM', 'WASM', 'GPT', 'IOS', 'MACOS', 'API_KEY', 'DRY', 'KISS', 'YAGNI', 'SOLID', 'TDD',
]);

const PROFANITY_PER_HIT = 2;
const PROFANITY_MAX = 4;
const INSULT_RE = /\b(stupid|idiot\w*|dumb|useless|garbage|trash|moron\w*)\b/gi;
const PUNCT_RE = /!{2,}|\?{3,}|[?!]{3,}/;
const PHRASE_MAX = 2;

/** Each regex counts +1 (max +2). Union of claude-spec phrases and the gh-spec phrase list. */
const PHRASES: RegExp[] = [
  /\bno,? no\b/i,
  /\bwhy would (you|anyone)\b/i,
  /\bwhy did you\b/i,
  /\bwhat are you doing\b/i,
  /\bi (already )?told you\b/i,
  /\bi said\b/i,
  /\bfor the (last|second|third|\w+th|love of god|love of)\b/i,
  /\bhow many times\b/i,
  /\bare you (kidding|serious)\b/i,
  /\bseriously\?/i,
  /\bcome on\b/i,
  /\byou (broke|deleted|ruined|ignored|forgot)\b/i,
  /\b(that'?s )?not what i (asked|said|wanted)\b/i,
  /\bdid you even\b/i,
  /\bread the (error|code|file|docs)\b/i,
  /\bthis is (wrong|broken|garbage)\b/i,
  /\bagain\?/i,
  /\bwho wrote this\b/i,
  /\bsmh\b/i,
  /^\s*stop\b/i,
  /\bSTOP\b/, // caps STOP anywhere (case-sensitive)
];

function letterStats(text: string): { letters: number; upper: number } {
  let letters = 0;
  let upper = 0;
  for (const ch of text) {
    if (ch >= 'a' && ch <= 'z') letters++;
    else if (ch >= 'A' && ch <= 'Z') { letters++; upper++; }
  }
  return { letters, upper };
}

/** All-caps words of >= 3 letters that are not in the acronym allowlist. */
function shoutyWords(text: string): string[] {
  const words = text.match(/\b[A-Z][A-Z']{2,}\b/g) ?? [];
  return words.filter((w) => !ACRONYMS.has(w.replace(/'/g, '')));
}

/**
 * ALL-CAPS shouting check honoring the ACRONYMS allowlist.
 * Letters/uppercase ratio are computed with acronyms removed, so "FIX THE API" counts
 * like "FIX THE". Requires >= 2 non-acronym caps words of 3+ letters, or one of 8+ letters.
 */
export function isShouting(text: string, minLetters = 12, ratio = 0.7): boolean {
  if (!text) return false;
  const stripped = text.replace(/\b[A-Z0-9_]+\b/g, (w) => (ACRONYMS.has(w) ? ' ' : w));
  const { letters, upper } = letterStats(stripped);
  if (letters < minLetters || upper / letters < ratio) return false;
  const shouty = shoutyWords(stripped);
  return shouty.length >= 2 || shouty.some((w) => w.length >= 8);
}

/** Claude-spec temper weights (§2 detector 1). "Heated" when score >= 2 for Claude; gh uses >= 3. */
export function temperScore(text: string): TemperResult {
  const result: TemperResult = { score: 0, reasons: [], profanityHits: 0, isCaps: false, swears: [] };
  if (!text || !text.trim()) return result;

  const swears = findSwears(text);
  if (swears.length > 0) {
    result.swears = swears;
    result.profanityHits = swears.length;
    result.score += Math.min(PROFANITY_MAX, swears.length * PROFANITY_PER_HIT);
    result.reasons.push('profanity');
  }

  const insults = text.match(INSULT_RE);
  if (insults && insults.length > 0) {
    result.score += insults.length;
    result.reasons.push('insult');
  }

  if (isShouting(text)) {
    result.isCaps = true;
    result.score += 2;
    result.reasons.push('caps');
  }

  if (PUNCT_RE.test(text)) {
    result.score += 1;
    result.reasons.push('punctuation');
  }

  let phraseHits = 0;
  for (const re of PHRASES) {
    if (re.test(text)) phraseHits++;
    if (phraseHits >= PHRASE_MAX) break;
  }
  if (phraseHits > 0) {
    result.score += phraseHits;
    result.reasons.push('phrase');
  }

  return result;
}

export const LGTM_RE = /^\s*(lgtm|looks good( to me)?|ship ?it|👍|:shipit:|:\+1:|approved?|nice|✅|🚀)[\s.!]*$/i;

const CONCESSION_RE =
  /\b(you'?re (absolutely |totally )?right|you’re (absolutely |totally )?right|good (catch|call|point)|nice catch|my (bad|mistake)|i was wrong|fair point|you are correct|d'?oh|brain ?fart|silly me|oops)\b/i;

/** "you're right", "good catch", "my bad", ... (gh concessions) */
export function isConcession(text: string): boolean {
  if (!text) return false;
  return CONCESSION_RE.test(text);
}

const SELF_CORRECTION_START_RE =
  /^\s*(sorry|oops|whoops|my bad|my mistake|nvm|never ?mind|scratch that|disregard|ignore (that|my last|what i said)|wait,? (no|actually)|actually,? (i meant|no|ignore|scratch|wait)|i meant\b|correction:|typo\b)/i;
const SELF_CORRECTION_ANY_RE = /\b(my bad|my fault|i was wrong|turns out i|i forgot to|that was me)\b/i;

/** User self-correction at start of prompt or anywhere (Claude spec detector 2). */
export function isSelfCorrection(text: string): boolean {
  if (!text) return false;
  return SELF_CORRECTION_START_RE.test(text) || SELF_CORRECTION_ANY_RE.test(text);
}

const YOU_WERE_RIGHT_RE = /\byou('|’)?re right\b|\byou were right\b|\byou are right\b/i;

/** User telling the other party they were right. */
export function isYouWereRight(text: string): boolean {
  if (!text) return false;
  return YOU_WERE_RIGHT_RE.test(text);
}
