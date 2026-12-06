'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { FeaturedMatchesPayload } from '@/lib/queries/matches';
import { MatchTelemetryCard } from '@/components/matches/MatchTelemetryCard';

export interface FeaturedMatchSectionProps {
  payload: FeaturedMatchesPayload;
}

export const FeaturedMatchSection: React.FC<FeaturedMatchSectionProps> = ({ payload }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const { featured, matchday, season } = payload;

  const activeMatch = featured[activeIndex] ?? featured[0] ?? null;

  return (
    <section
      aria-labelledby="weekly-stats-heading"
      className="mt-12 rounded-2xl border border-slate-300/80 bg-white/95 p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-7 dark:border-slate-800/90 dark:bg-brand-stadium/80 dark:shadow-none"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-cyan-day dark:text-brand-cyan">
            Matchweek {matchday} Digest • {season}
          </p>
          <h2
            id="weekly-stats-heading"
            className="mt-0.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl dark:text-white"
          >
            Interesting Stats of the Week
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm dark:text-slate-400">
            Featured match telemetry spotlight from the latest active gameweek—toggle standout
            fixtures below or explore all 38 matchweeks.
          </p>
        </div>

        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-green-day/35 bg-brand-green-day/10 px-3.5 py-2 text-xs font-bold text-brand-green-day transition-colors hover:bg-brand-green-day/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-brand-green/35 dark:bg-brand-green/15 dark:text-brand-green dark:hover:bg-brand-green/25"
        >
          <span>Browse All Matchweeks</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {featured.length === 0 || !activeMatch ? (
        <div className="rounded-xl border border-dashed border-slate-300/90 bg-slate-50/70 p-8 text-center text-sm text-slate-600 dark:border-slate-700/80 dark:bg-brand-black/55 dark:text-slate-400">
          No matchweek fixtures are available yet for the active season. Check back after the
          next schedule sync or visit the{' '}
          <Link
            href="/matches"
            className="font-semibold text-brand-green-day underline underline-offset-4 dark:text-brand-green"
          >
            Matches Explorer
          </Link>
          .
        </div>
      ) : (
        <div className="space-y-4">
          {featured.length > 1 && (
            <div
              role="group"
              aria-label="Featured match selector"
              className="flex flex-wrap items-center gap-2"
            >
              {featured.map((m, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-pressed={isSelected}
                    className={`cursor-pointer inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                      isSelected
                        ? 'border-brand-green-day bg-brand-green-day text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-500 dark:text-neutral-950'
                        : 'border-slate-300/80 bg-slate-50 text-slate-700 hover:bg-white hover:text-slate-950 dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300 dark:hover:bg-brand-black dark:hover:text-white'
                    }`}
                  >
                    {m.spotlightTag && (
                      <span
                        className={`text-[10px] uppercase tracking-wider ${
                          isSelected
                            ? 'text-white/90 dark:text-neutral-900/80'
                            : 'text-brand-cyan-day dark:text-brand-cyan'
                        }`}
                      >
                        {m.spotlightTag}:
                      </span>
                    )}
                    <span>
                      {m.home.team.tla} vs {m.away.team.tla}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <MatchTelemetryCard match={activeMatch} compactHeader />
        </div>
      )}
    </section>
  );
};

export default FeaturedMatchSection;
