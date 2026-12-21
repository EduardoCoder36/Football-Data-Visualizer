import React from 'react';
import type { Metadata } from 'next';
import { getFplRecommendationsData } from '@/lib/queries/fplRecommendations';
import { FplRecommendationsClient } from '@/components/fpl/FplRecommendationsClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'FPL Recommendations — SplitPitch',
  description:
    '2026/27 Fantasy Premier League buy, sell, and differential recommendations powered by per-match DefCon hit-rates and SplitPitch Dixon-Coles match forecasts.',
};

export default async function FplRecommendationsPage() {
  const payload = await getFplRecommendationsData();

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 text-slate-900 sm:px-6 lg:px-8 dark:text-neutral-100">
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

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-3 py-1 text-xs font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/10 dark:text-brand-green">
                <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
                <span>FPL RECOMMENDATIONS • {payload.season}</span>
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
              Data-led Fantasy Premier League picks grouped into position-relative{' '}
              <strong>Cheap</strong>, <strong>Mid</strong>, and <strong>Expensive</strong>{' '}
              tiers — built with 2026/27 scoring rules, per-match Defensive Contributions
              (DefCon +2), and SplitPitch&apos;s Dixon-Coles match xG forecasts.
            </p>
          </div>

          {/* Methodology Summary Box */}
          <div className="grid shrink-0 grid-cols-3 gap-2 rounded-2xl border border-slate-200/90 bg-white/85 p-3 text-center shadow-sm dark:border-slate-800 dark:bg-brand-black/75">
            <div>
              <div className="font-mono text-xs font-black text-brand-green-day dark:text-brand-green">
                10 / 12
              </div>
              <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                DefCon CBIT(R)
              </div>
            </div>
            <div>
              <div className="font-mono text-xs font-black text-rose-700 dark:text-rose-400">
                &gt; 8.0%
              </div>
              <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                Decline Floor
              </div>
            </div>
            <div>
              <div className="font-mono text-xs font-black text-amber-700 dark:text-amber-300">
                ≤ 8.0%
              </div>
              <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                Long Shots
              </div>
            </div>
          </div>
        </div>
      </section>

      <FplRecommendationsClient payload={payload} />

      <footer className="rounded-xl border border-slate-200/80 bg-white/75 px-4 py-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800/80 dark:bg-brand-stadium/60 dark:text-slate-400">
        <strong>Data &amp; Scoring Note:</strong> Powered exclusively by official FPL API
        telemetry (including provisional weekend fixtures) and SplitPitch{' '}
        <span className="font-mono">match_predictions_v2</span> forecasts. Projections reflect
        2026/27 scoring rules including capped +2 DefCon bonuses modelled via shrunk per-match
        threshold hit-rates. Not financial or guaranteed FPL advice.
      </footer>
    </main>
  );
}
