/**
 * Chapter wrapper: anchor + lg left rail + optional title card header.
 */

import type { ReactNode } from 'react';
import type { SourceId } from '../../api/types';
import type { ChapterId } from '../../lib/availability';
import { SOURCE_STYLES } from '../../lib/styles';
import { ChapterHeader, type ChapterHeaderProps } from './ChapterHeader';

export interface ChapterProps {
  id: `chapter-${ChapterId}`;
  source: SourceId;
  /** omit in single-source mode */
  header?: ChapterHeaderProps;
  children: ReactNode;
}

export function Chapter({ id, source, header, children }: ChapterProps) {
  return (
    <div id={id} className="relative scroll-mt-20">
      {header && (
        <div
          aria-hidden="true"
          className={`hidden lg:block absolute -left-6 top-0 bottom-0 w-px bg-gradient-to-b ${SOURCE_STYLES[source].rail} to-transparent`}
        />
      )}
      {header && <ChapterHeader {...header} />}
      {children}
    </div>
  );
}
