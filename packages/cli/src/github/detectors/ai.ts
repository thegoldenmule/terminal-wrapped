/** AI co-author credits on a single commit message. */
import { aiCoauthorName, isAiCoauthor, parseCoAuthors } from '../../analytics/text';

/** The AIs a commit credits in Co-Authored-By trailers, by product name ("Claude"), each once. */
export function aiCredits(message: string): string[] {
  try {
    return [...new Set(parseCoAuthors(message).filter(isAiCoauthor).map(aiCoauthorName))];
  } catch {
    return [];
  }
}
