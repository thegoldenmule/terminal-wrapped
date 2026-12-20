/**
 * Secrets detection in shell history
 */

import type { CommandEvent } from '../../history/models';
import type { SecretsStats, SecretMatch } from '../models';

export interface SecretPattern {
  pattern: RegExp;
  type: string;
}

export const SECRET_PATTERNS: SecretPattern[] = [
  // Environment variables with sensitive names
  {
    pattern: /export\s+(\w*(KEY|SECRET|TOKEN|PASSWORD|PASS|PWD|CREDENTIAL|AUTH)\w*)\s*=\s*['"]?([^\s'"]+)/i,
    type: 'Environment Variable',
  },

  // Authorization headers
  {
    pattern: /Authorization:\s*(Bearer|Basic)\s+([A-Za-z0-9+/=._-]{10,})/i,
    type: 'Auth Header',
  },

  // curl with -u credentials
  {
    pattern: /curl\s+.*-u\s+(\w+):([^\s]+)/i,
    type: 'curl Credentials',
  },

  // Database connection strings with passwords
  {
    pattern: /(mysql|psql|postgres|mongo|redis|mongodb):\/\/([^:]+):([^@]+)@/i,
    type: 'Database URL',
  },

  // AWS Access Key ID
  {
    pattern: /AWS_ACCESS_KEY_ID\s*=\s*(AK[A-Z0-9]{18,})/i,
    type: 'AWS Access Key',
  },

  // AWS Secret Access Key
  {
    pattern: /AWS_SECRET_ACCESS_KEY\s*=\s*([A-Za-z0-9+/]{38,})/i,
    type: 'AWS Secret Key',
  },

  // Generic API keys (long alphanumeric after common key names)
  {
    pattern: /[_-]?(api[_-]?key|apikey|api_secret|secret_key)\s*[=:]\s*['"]?([A-Za-z0-9_-]{20,})/i,
    type: 'API Key',
  },

  // GitHub personal access tokens
  {
    pattern: /(ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})/i,
    type: 'GitHub Token',
  },

  // GitLab tokens
  {
    pattern: /(glpat-[A-Za-z0-9\-]{20,})/i,
    type: 'GitLab Token',
  },

  // Slack tokens
  {
    pattern: /(xox[baprs]-[A-Za-z0-9-]+)/i,
    type: 'Slack Token',
  },

  // Private key content
  {
    pattern: /-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----/i,
    type: 'Private Key',
  },

  // Heroku API key
  {
    pattern: /HEROKU_API_KEY\s*=\s*([A-Za-z0-9-]{36,})/i,
    type: 'Heroku API Key',
  },

  // Stripe keys
  {
    pattern: /(sk_live_[A-Za-z0-9]{24,}|rk_live_[A-Za-z0-9]{24,})/i,
    type: 'Stripe Key',
  },

  // SendGrid API key
  {
    pattern: /SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/i,
    type: 'SendGrid API Key',
  },

  // JWT tokens (very long base64-ish strings)
  {
    pattern: /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/i,
    type: 'JWT Token',
  },

  // npm tokens
  {
    pattern: /npm_[A-Za-z0-9]{36}/i,
    type: 'npm Token',
  },
];

/**
 * Per-type redaction patterns (global). Shared by redactCommand and redactSecrets.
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

/** Fallback: redact any long alphanumeric strings after = or : (used by aggregateSecrets). */
const LONG_STRING_FALLBACK = /([=:\s])(['"]?)([A-Za-z0-9+/=._-]{20,})\2/g;

/**
 * Redact the secret value from a command
 */
function redactCommand(command: string, type: string): string {
  const pattern = REDACTION_PATTERNS[type];
  if (pattern) {
    return command.replace(pattern, '[REDACTED]');
  }

  // Fallback: redact any long alphanumeric strings after = or :
  return command.replace(LONG_STRING_FALLBACK, '$1$2[REDACTED]$2');
}

/**
 * Aggregate secrets found in command history
 */
export function aggregateSecrets(events: CommandEvent[]): SecretsStats {
  const secretMatches: SecretMatch[] = [];
  const seenCommands = new Set<string>(); // Avoid duplicate entries
  const typeCounts = new Map<string, number>();

  for (const event of events) {
    const command = event.command;

    // Skip if we've already processed this exact command
    if (seenCommands.has(command)) {
      continue;
    }

    for (const { pattern, type } of SECRET_PATTERNS) {
      if (pattern.test(command)) {
        seenCommands.add(command);

        // Increment type count
        typeCounts.set(type, (typeCounts.get(type) || 0) + 1);

        // Add to matches (limit to avoid huge output)
        if (secretMatches.length < 50) {
          secretMatches.push({
            type,
            redactedCommand: redactCommand(command, type),
            originalCommand: command,
          });
        }

        // Only count first match per command
        break;
      }
    }
  }

  // Format type counts
  const secretTypes = [...typeCounts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  return {
    potentialSecrets: secretMatches,
    totalSecretsFound: secretMatches.length,
    secretTypes,
  };
}

/** Extra free-text patterns not part of aggregateSecrets' detection set. */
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
 * Applies all aggregateSecrets redaction patterns globally, extra token formats,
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
