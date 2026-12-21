import React from 'react';
import type { Metadata } from 'next';
import { getFplRecommendationsData } from '@/lib/queries/fplRecommendations';
import { getFplModelTeamData } from '@/lib/queries/fplModelTeam';
import { FplRecommendationsClient } from '@/components/fpl/FplRecommendationsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'FPL Recommendations — SplitPitch',
  description:
    'Plain-English Fantasy Premier League buy, sell, and high-risk differential picks across Budget, Mid-Price, and Premium brackets.',
};

const HERO_LEGEND = [
  {
    label: 'On the Rise',
    action: 'Buy',
    note: 'Strong form & kind fixtures',
    dotClass: 'bg-brand-green-day dark:bg-brand-green',
    pillClass:
      'border-brand-green-day/25 bg-brand-green-day/10 text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green',
  },
  {
    label: 'In Decline',
    action: 'Sell',
    note: 'Cooling form, doubts, or tough run',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    pillClass:
      'border-rose-700/25 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200',
  },
  {
    label: 'Long Shots',
    action: 'High-Risk Punt',
    note: 'Low-owned upside with a catch',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    pillClass:
      'border-amber-700/25 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200',
  },
];

export default async function FplRecommendationsPage() {
  const [payload, modelTeam] = await Promise.all([
    getFplRecommendationsData(),
    getFplModelTeamData(),
  ]);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 text-slate-900 sm:px-6 lg:px-8 dark:text-neutral-100">
      {/* SplitPitch Hero Card */}
      <section
        aria-label="FPL Recommendations introduction"
        className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white/95 via-[#F4FBF8]/95 to-[#E5F6EC]/90 p-6 shadow-xl shadow-sky-950/[0.06] backdrop-blur-md sm:p-8 dark:border-slate-800/90 dark:from-brand-stadium/95 dark:via-[#121821]/95 dark:to-brand-black/95 dark:shadow-2xl dark:shadow-black/50"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-green/15 blur-3xl dark:bg-brand-green/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl dark:bg-brand-cyan/10"
        />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-3 py-1 text-xs font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/10 dark:text-brand-green">
                <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
                <span>{payload.season} SEASON</span>
              </span>

              {payload.asOfGw !== null ? (
                <span className="inline-flex items-center rounded-full border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-3 py-1 font-mono text-xs font-bold text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
                  Updated after GW {payload.asOfGw}
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-slate-300 bg-white/80 px-3 py-1 font-mono text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-300">
                  Awaiting live sync
                </span>
              )}
            </div>

            <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              FPL{' '}
              <span className="text-brand-green-day dark:text-brand-green">
                Recommendations
              </span>
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-slate-300">
              Think of your squad like a stock market. We&apos;ve sorted Premier League players
              into <strong>3 momentum categories</strong> — <em>On the Rise</em> to buy,{' '}
              <em>In Decline</em> to sell, and <em>Long Shots</em> for high-risk punts — across{' '}
              <strong>Budget</strong>, <strong>Mid-Price</strong>, and <strong>Premium</strong>{' '}
              price brackets.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Every pick is driven by last-5-game form, fitness and minutes, and upcoming fixture
              difficulty from our match predictions.
            </p>
          </div>

          {/* Editorial 3-Item Market Legend */}
          <div className="grid shrink-0 grid-cols-1 gap-2 rounded-2xl border border-slate-200/90 bg-white/85 p-3.5 shadow-sm sm:grid-cols-3 lg:w-80 xl:w-[22rem] lg:grid-cols-1 dark:border-slate-800 dark:bg-brand-black/70">
            {HERO_LEGEND.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-slate-50/80 sm:items-center dark:hover:bg-slate-900/60"
              >
                <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
                  <span
                    aria-hidden="true"
                    className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full sm:mt-0 ${item.dotClass}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      {item.note}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${item.pillClass}`}
                >
                  {item.action}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FplRecommendationsClient payload={payload} modelTeam={modelTeam} />

      <footer className="rounded-xl border border-slate-200/80 bg-white/75 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800/80 dark:bg-brand-stadium/60 dark:text-slate-400">
        <strong>Note:</strong> Picks refresh automatically after each gameweek using official
        Fantasy Premier League stats and SplitPitch match predictions. Use alongside your own
        judgement—late team news and press conferences can still swing lineups.
      </footer>
    </main>
  );
}
