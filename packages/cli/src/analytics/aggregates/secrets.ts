/**
 * Secret redaction for free text
 */

/**
 * Per-type redaction patterns (global).
 */
const REDACTION_PATTERNS: Record<string, RegExp> = {
  'GitHub Token': /(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})/gi,
  'GitLab Token': /(glpat-[A-Za-z0-9\-]{20,})/gi,
  'Slack Token': /(xox[baprs]-[A-Za-z0-9-]+)/gi,
  'AWS Access Key': /(AK[A-Z0-9]{18,})/gi,
  'AWS Secret Key': /AWS_SECRET_ACCESS_KEY\s*=\s*([A-Za-z0-9+/]{38,})/gi,
  'Stripe Key': /(sk_live_[A-Za-z0-9]{24,}|rk_live_[A-Za-z0-9]{24,})/gi,
  'SendGrid API Key': /SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/gi,
  'JWT Token': /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/gi,
  'npm Token': /npm_[A-Za-z0-9]{36}/gi,
  'Heroku API Key': /HEROKU_API_KEY\s*=\s*([A-Za-z0-9-]{36,})/gi,
  'Auth Header': /(Bearer|Basic)\s+([A-Za-z0-9+/=._-]{10,})/gi,
  'curl Credentials': /-u\s+(\w+):([^\s]+)/gi,
  'Database URL': /:\/\/([^:]+):([^@]+)@/gi,
  'API Key': /[_-]?(api[_-]?key|apikey|api_secret|secret_key)\s*[=:]\s*['"]?([A-Za-z0-9_-]{20,})/gi,
  'Environment Variable': /export\s+(\w*(?:KEY|SECRET|TOKEN|PASSWORD|PASS|PWD|CREDENTIAL|AUTH)\w*)\s*=\s*['"]?([^\s'"]+)/gi,
  'Private Key': /-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----/gi,
};

/** Extra free-text patterns on top of REDACTION_PATTERNS. */
const EXTRA_REDACTIONS: RegExp[] = [
  // whole PEM private-key blocks (header through footer, or to end of text)
  /-----BEGIN[A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END[A-Z ]*PRIVATE KEY-----|$)/g,
  // other GitHub token prefixes (oauth, user-to-server, server-to-server, refresh)
  /\bgh[ousr]_[A-Za-z0-9]{30,}\b/g,
  // Anthropic / OpenAI style keys
  /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/g,
  // Google API keys
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  // Stripe test keys
  /\b[sr]k_test_[A-Za-z0-9]{24,}/g,
  // credentials embedded in any URL: scheme://user:pass@host
  /\b([a-z][a-z0-9+.-]*:\/\/)[^\s:@/]+:[^\s@/]+@/gi,
];

/**
 * Stricter variants of a few REDACTION_PATTERNS for free text, where the shell-oriented
 * originals over-match prose ("Basic authentication", "makeAuthenticatedRequest", or a
 * URL followed later by an email address).
 */
const FREE_TEXT_OVERRIDES: Record<string, RegExp> = {
  'AWS Access Key': /\bAK[A-Z0-9]{18,}\b/g,
  'Auth Header': /\b(?:Bearer|Basic)\s+(?=[A-Za-z0-9+/=._-]*[0-9+/=._-])[A-Za-z0-9+/=._-]{10,}/g,
  'Database URL': /:\/\/[^\s:@/]+:[^\s@/]+@/g,
};

/** Generic NAME=value where NAME contains KEY/SECRET/TOKEN/PASSWORD... (env-var style, uppercase). */
const GENERIC_ASSIGNMENT = /(\b[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|PWD)[A-Z0-9_]*\s*[=:]\s*)(?!\[REDACTED\])\S+/g;
/** Lowercase variant without spaces around '=' only (password=hunter2, api_token=abc). */
const GENERIC_ASSIGNMENT_LOWER = /(\b[a-z0-9_]*(?:key|secret|token|password|passwd|pwd)[a-z0-9_]*=)(?!\[REDACTED\])[^\s&]+/gi;

/**
 * Long token fallback for free text: a 20+ char run of token characters after
 * start/whitespace/=/: that contains both a digit and a letter (so long plain words
 * survive) and is not the "//" of a URL.
 */
const LONG_TOKEN_FREE_TEXT =
  /(^|[=:\s])(['"]?)(?!\/\/)(?=[A-Za-z0-9+/=._-]*\d)(?=[A-Za-z0-9+/=._-]*[A-Za-z])([A-Za-z0-9+/=_-][A-Za-z0-9+/=._-]{19,})\2/g;

/**
 * Redact every known secret pattern in free text (prompts, comments, commit messages).
 * Applies every redaction pattern globally, extra token formats,
 * a generic KEY/SECRET/TOKEN/PASSWORD=value rule, then a long-token fallback.
 */
export function redactSecrets(text: string): string {
  if (!text) return text;
  let s = text;
  for (const re of EXTRA_REDACTIONS) {
    s = s.replace(re, (m, scheme?: string) =>
      typeof scheme === 'string' && m.startsWith(scheme) ? `${scheme}[REDACTED]@` : '[REDACTED]',
    );
  }
  for (const [type, re] of Object.entries(REDACTION_PATTERNS)) {
    s = s.replace(FREE_TEXT_OVERRIDES[type] ?? re, '[REDACTED]');
  }
  s = s.replace(GENERIC_ASSIGNMENT, '$1[REDACTED]');
  s = s.replace(GENERIC_ASSIGNMENT_LOWER, '$1[REDACTED]');
  s = s.replace(LONG_TOKEN_FREE_TEXT, '$1$2[REDACTED]$2');
  return s;
}
