/**
 * Commit vocabulary: top subject words, average subject length, shortest/longest subjects.
 */

import type { GitHubStats, Receipt } from '../../api/types';
import { formatNumber } from '../../lib/format';
import { CommandPill } from '../cards/CommandPill';
import { Panel } from '../cards/Panel';
import { ReceiptItem } from '../shame/ReceiptItem';
import { RichText } from '../text/RichText';

export interface CommitWordsProps {
  commits: GitHubStats['commits'];
  referenceDate: string;
  quotesWithheld: boolean;
}

/** Drop a title that merely repeats the quote ("wip" / "wip"). */
function dedupe(r: Receipt): Receipt {
  return r.quote && r.title === r.quote ? { ...r, title: undefined } : r;
}

export function CommitWords({ commits, referenceDate, quotesWithheld }: CommitWordsProps) {
  const hasExtremes = commits.shortest != null || commits.longest != null;
  if (commits.topWords.length === 0 && !hasExtremes && !commits.avgSubjectLength) return null;

  return (
    <Panel title="Your commit vocabulary" subtitle="The words you reach for when git asks what you did." source="github">
      {commits.topWords.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Most common commit subject words">
          {commits.topWords.map((w) => (
            <li key={w.word}>
              <CommandPill command={w.word} count={w.count} />
            </li>
          ))}
        </ul>
      )}
      {commits.avgSubjectLength > 0 && (
        <RichText
          as="p"
          className="mt-4 text-sm text-slate-300"
          text={`Avg subject: **${formatNumber(Math.round(commits.avgSubjectLength * 10) / 10)}** chars.`}
        />
      )}
      {hasExtremes && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {commits.shortest && (
            <ReceiptItem
              receipt={dedupe(commits.shortest)}
              caption="Shortest"
              referenceDate={referenceDate}
              quotesWithheld={quotesWithheld}
            />
          )}
          {commits.longest && (
            <ReceiptItem
              receipt={dedupe(commits.longest)}
              caption="Longest"
              referenceDate={referenceDate}
              quotesWithheld={quotesWithheld}
            />
          )}
        </div>
      )}
    </Panel>
  );
}
