import React from 'react';
import Link from 'next/link';
import { SplitPitchLogo } from './SplitPitchLogo';
import { HeroShotQualityChart } from '@/components/home/HeroShotQualityChart';
import { LeagueShotQualityPayload } from '@/lib/queries/leagueShotQuality';

export interface SplitPitchHeroCardProps {
  shotQuality: LeagueShotQualityPayload;
  latestGw?: number;
}

export function SplitPitchHeroCard({ shotQuality, latestGw }: SplitPitchHeroCardProps) {
  const displayGw = latestGw && latestGw > 0 ? latestGw : shotQuality.latestGw;

  return (
    <section
      aria-label="SplitPitch introduction"
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white/95 via-[#F4FBF8]/95 to-[#E5F6EC]/90 p-5 shadow-xl shadow-sky-950/[0.06] backdrop-blur-md sm:p-7 lg:p-9 dark:border-slate-800/90 dark:from-brand-stadium/95 dark:via-[#121821]/95 dark:to-brand-black/95 dark:shadow-2xl dark:shadow-black/50"
    >
      {/* Subtle decorative corner glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-green/15 blur-3xl dark:bg-brand-green/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl dark:bg-brand-cyan/10"
      />

      <div className="relative grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-8">
        {/* Left Column: Brand Lockup, Tagline & Primary Actions */}
        <div className="lg:col-span-6">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-3 py-1 text-xs font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/10 dark:text-brand-green">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-green opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
            </span>
            <span>
              PREMIER LEAGUE • {shotQuality.currentSeason}
              {displayGw > 0 ? ` · MW ${displayGw}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-3.5 sm:gap-4">
            <SplitPitchLogo size={54} />
            <div>
              <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
                SPLIT <span className="text-brand-green-day dark:text-brand-green">PITCH</span>
              </h1>
              <p className="mt-1 text-sm font-semibold text-brand-cyan-day sm:text-base dark:text-brand-cyan">
                Every matchday, measured against history
              </p>
            </div>
          </div>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-700 sm:text-base dark:text-slate-300">
            Track how Premier League shot quality, club pace, match forecasts, and Fantasy Premier
            League form compare against last season — built for clarity from kickoff to full-time.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/visualizer"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand-green-day/25 transition-colors hover:bg-[#00692B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day focus-visible:ring-offset-2 dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666] dark:focus-visible:ring-brand-green dark:focus-visible:ring-offset-brand-black"
            >
              <span>Visualisations &amp; Comparisons</span>
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/fpl-recommendations"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300/90 bg-white/90 px-4 py-2.5 text-sm font-bold text-slate-800 transition-colors hover:border-brand-cyan-day/60 hover:bg-white hover:text-brand-cyan-day focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-100 dark:hover:border-brand-cyan/60 dark:hover:bg-brand-black/85 dark:hover:text-brand-cyan"
            >
              <span>FPL Hub &amp; SplitPitch XI</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {/* Right Column: Live Average Chance xG vs. Last Season Graph */}
        <div className="lg:col-span-6">
          <HeroShotQualityChart data={shotQuality} />
        </div>
      </div>
    </section>
  );
}
