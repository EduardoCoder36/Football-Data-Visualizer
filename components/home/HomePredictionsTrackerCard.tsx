import React from 'react';
import Link from 'next/link';
import { HomePredictionsAccuracy } from '@/lib/queries/homeOverview';

export interface HomePredictionsTrackerCardProps {
  accuracy: HomePredictionsAccuracy | null;
  upcomingGw: number;
}

export function HomePredictionsTrackerCard({
  accuracy,
  upcomingGw,
}: HomePredictionsTrackerCardProps) {
  return (
    <aside
      aria-labelledby="predictions-tracker-heading"
      className="flex h-full flex-col justify-between rounded-2xl border border-brand-green-day/30 bg-gradient-to-br from-white via-[#F3FBF6] to-[#E6F6EE] p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-6 dark:border-brand-green/30 dark:from-brand-stadium/95 dark:via-[#111E1A] dark:to-[#0D1117] dark:shadow-none"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green">
            Live Record
          </span>
          <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
            Next: GW {accuracy?.nextGw ?? upcomingGw}
          </span>
        </div>

        <h2
          id="predictions-tracker-heading"
          className="mt-3 text-xl font-black tracking-tight text-slate-900 dark:text-white"
        >
          Match Predictions
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          Every forecast dynamically factors in current form, injuries, and rest days, then locks
          automatically before kickoff.
        </p>

        {accuracy ? (
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-700/20 bg-white/90 p-3.5 text-center shadow-xs dark:border-emerald-400/25 dark:bg-brand-black/70">
              <dt className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Top Picks
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black leading-none text-emerald-800 sm:text-3xl dark:text-emerald-300">
                {accuracy.hitRate}%
              </dd>
              <p className="mt-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {accuracy.hits}/{accuracy.total} exact
              </p>
            </div>

            <div className="rounded-xl border border-amber-700/20 bg-white/90 p-3.5 text-center shadow-xs dark:border-amber-400/25 dark:bg-brand-black/70">
              <dt className="text-[10.5px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                Double Chance
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black leading-none text-amber-900 sm:text-3xl dark:text-amber-300">
                {accuracy.dcRate}%
              </dd>
              <p className="mt-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {accuracy.doubleChanceHits}/{accuracy.total} top-2
              </p>
            </div>
          </dl>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-white/75 p-4 text-center text-xs text-slate-600 dark:border-slate-700 dark:bg-brand-black/50 dark:text-slate-400">
            Accuracy tracking begins as soon as the first locked matchweek finishes.
          </div>
        )}
      </div>

      <div className="mt-6 space-y-2.5">
        {accuracy && (
          <p className="text-center font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Based on {accuracy.total} finished evaluated {accuracy.total === 1 ? 'match' : 'matches'}
          </p>
        )}
        <Link
          href="/v2"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-green-day px-4 py-3 text-sm font-bold text-white shadow-sm shadow-brand-green-day/20 transition-colors hover:bg-[#00692B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day focus-visible:ring-offset-2 dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666] dark:focus-visible:ring-brand-green dark:focus-visible:ring-offset-brand-black"
        >
          <span>Explore Match Predictions</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </aside>
  );
}

export default HomePredictionsTrackerCard;
