/**
 * Wraps a bespoke visual: a feature ShameCard when the shame item exists, a neutral Panel otherwise.
 */

import type { ReactNode } from 'react';
import type { ShameItem, SourceId } from '../../api/types';
import { Panel } from '../cards/Panel';
import { ShameCard } from './ShameCard';

export interface FeatureCardProps {
  item?: ShameItem;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  source: SourceId;
  referenceDate: string;
  quotesWithheld: boolean;
  children: ReactNode;
}

export function FeatureCard({
  item,
  fallbackTitle,
  fallbackSubtitle,
  source,
  referenceDate,
  quotesWithheld,
  children,
}: FeatureCardProps) {
  if (item) {
    return (
      <ShameCard item={item} variant="feature" referenceDate={referenceDate} quotesWithheld={quotesWithheld}>
        {children}
      </ShameCard>
    );
  }
  return (
    <Panel title={fallbackTitle} subtitle={fallbackSubtitle} source={source}>
      {children}
    </Panel>
  );
}
