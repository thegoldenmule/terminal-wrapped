/** Commit-message classification (gh spec 2.4 commit-crimes). STUB. */
export type CommitCrime = 'lazy' | 'desperate' | 'oops' | 'profane' | 'shouting' | 'stutter';
export function classifyCommitMessage(subject: string): CommitCrime[] { void subject; return []; }
/** Remove Co-authored-by/Signed-off-by etc trailers and "🤖 Generated with" footers. */
export function stripTrailers(message: string): string { return message; }
export function parseCoAuthors(message: string): { name: string; email: string }[] { void message; return []; }
export function isAiCoauthor(c: { name: string; email: string }): boolean { void c; return false; }
