/** Error classes for the gh runner. */

export type GhUnavailableReason = 'not-installed' | 'not-authenticated';

export class GhUnavailableError extends Error {
  constructor(public readonly reason: GhUnavailableReason, detail?: string) {
    super(detail ? `gh unavailable (${reason}): ${detail}` : `gh unavailable (${reason})`);
    this.name = 'GhUnavailableError';
  }
}

export class GhRateLimitError extends Error {
  constructor(detail?: string) {
    super(detail ? `GitHub rate limit: ${detail}` : 'GitHub rate limit');
    this.name = 'GhRateLimitError';
  }
}

export type GhCallErrorKind = 'timeout' | 'http' | 'graphql' | 'parse' | 'forbidden' | 'not-found' | 'unknown';

export class GhCallError extends Error {
  constructor(
    public readonly kind: GhCallErrorKind,
    message: string,
    public readonly status?: number,
    /** true when a single retry is worthwhile (timeouts, 502/503, GraphQL "Something went wrong") */
    public readonly retryable = false,
  ) {
    super(message);
    this.name = 'GhCallError';
  }
}

export class GhBudgetExhausted extends Error {
  constructor() {
    super('GitHub API call budget exhausted');
    this.name = 'GhBudgetExhausted';
  }
}
