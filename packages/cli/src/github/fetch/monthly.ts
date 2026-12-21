/**
 * MonthlyContributions and MonthlyPrCounts: one call each, one alias per story month.
 * Windows are day-granular, so a same-day rerun is served from the cache, and never share a day,
 * so the months add up to the period.
 */
import { normMonthlyPrsGql, normMonthsGql } from '../normalize';
import { monthlyContributionsQuery, monthlyPrCountsQuery } from '../queries';
import { contributionWindow, qRange, type PeriodMonth } from '../range';
import { addWarnings, makeSingleFetcher, type Fetcher, type FetchCtx } from './core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function monthlyContributionVars(login: string, months: PeriodMonth[]): Record<string, string> {
  const vars: Record<string, string> = { login };
  months.forEach((m, i) => {
    const w = contributionWindow(m);
    vars[`f${i}`] = w.from;
    vars[`t${i}`] = w.to;
  });
  return vars;
}

export function monthlyPrVars(login: string, months: PeriodMonth[]): Record<string, string> {
  const vars: Record<string, string> = {};
  months.forEach((m, i) => {
    const r = qRange(m);
    vars[`o${i}`] = `is:pr author:${login} created:${r}`;
    vars[`g${i}`] = `is:pr author:${login} is:merged merged:${r}`;
  });
  return vars;
}

export function createMonthsFetcher(ctx: FetchCtx, months: PeriodMonth[]): Fetcher {
  return makeSingleFetcher({
    id: 'months',
    label: 'months',
    priority: 2,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<any>(
        'MonthlyContributions',
        monthlyContributionsQuery(months.length),
        monthlyContributionVars(ctx.login, months),
      );
      addWarnings(ctx, warnings);
      ctx.ds.months = normMonthsGql(data?.user, months);
      if (!ctx.ds.months) addWarnings(ctx, ['months: GitHub returned incomplete monthly contributions']);
    },
  });
}

export function createMonthlyPrsFetcher(ctx: FetchCtx, months: PeriodMonth[]): Fetcher {
  return makeSingleFetcher({
    id: 'monthlyPrs',
    label: 'monthly PRs',
    priority: 2,
    async run() {
      const { data, warnings } = await ctx.runner.graphql<any>('MonthlyPrCounts', monthlyPrCountsQuery(months.length), monthlyPrVars(ctx.login, months));
      addWarnings(ctx, warnings);
      ctx.ds.monthlyPrs = normMonthlyPrsGql(data, months.length);
      if (!ctx.ds.monthlyPrs) addWarnings(ctx, ['monthlyPrs: GitHub returned incomplete monthly PR counts']);
    },
  });
}
