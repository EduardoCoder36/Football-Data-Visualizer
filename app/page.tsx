import React from 'react';
import Link from 'next/link';
import { SplitPitchHeroCard } from '@/components/brand/SplitPitchHeroCard';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';
import { HomeBigGameCard } from '@/components/home/HomeBigGameCard';
import { HomePredictionsTrackerCard } from '@/components/home/HomePredictionsTrackerCard';
import { HomeFplSpotlightSection } from '@/components/home/HomeFplSpotlightSection';
import { HomeSplitPitchXiPreview } from '@/components/home/HomeSplitPitchXiPreview';
import { getLeagueShotQualitySnapshot } from '@/lib/queries/leagueShotQuality';
import { getHomeOverviewData } from '@/lib/queries/homeOverview';

export const dynamic = 'force-dynamic';

const DISCOVERY_LINKS = [
  {
    href: '/visualizer',
    title: 'Visualisations & Comparisons',
    subtitle: 'Compare club pace across points, goals, and last season',
    badge: null as string | null,
    accentClass:
      'hover:border-brand-green-day/60 dark:hover:border-brand-green/60 text-brand-green-day dark:text-brand-green',
  },
  {
    href: '/matches',
    title: 'Matches',
    subtitle: 'Browse all 38 matchweeks with pre- and post-match insights',
    badge: null as string | null,
    accentClass:
      'hover:border-brand-cyan-day/60 dark:hover:border-brand-cyan/60 text-brand-cyan-day dark:text-brand-cyan',
  },
  {
    href: '/manager',
    title: 'SplitPitch Manager',
    subtitle: 'Online multiplayer management game with fictional squads',
    badge: 'Coming Soon',
    accentClass:
      'hover:border-amber-500/60 dark:hover:border-amber-400/60 text-amber-800 dark:text-amber-300',
  },
] as const;

export default async function HomePage() {
  const [shotQuality, overview] = await Promise.all([
    getLeagueShotQualitySnapshot(),
    getHomeOverviewData(),
  ]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
      {/* 1. SplitPitch Hero Card with Live Average Chance xG vs. Last Season Graph */}
      <SplitPitchHeroCard shotQuality={shotQuality} latestGw={shotQuality.latestGw} />

      {/* 2. Featured GW Big Game + Live Match Predictions Accuracy Tracker */}
      <section
        aria-label="Featured big game and predictions tracker"
        className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12"
      >
        <div className="lg:col-span-8">
          <HomeBigGameCard bigGame={overview.bigGame} upcomingGw={overview.upcomingGw} />
        </div>
        <div className="lg:col-span-4">
          <HomePredictionsTrackerCard
            accuracy={overview.predictionsAccuracy}
            upcomingGw={overview.upcomingGw}
          />
        </div>
      </section>

      {/* 3. FPL Recommendations Spotlight (1 On the Rise, 1 In Decline, 1 Long Shot) */}
      <HomeFplSpotlightSection picks={overview.fplSpotlight} asOfGw={overview.fplAsOfGw} />

      {/* 4. SplitPitch XI Preview */}
      <HomeSplitPitchXiPreview modelTeam={overview.modelTeam} />

      {/* 5. Compact Footer Discovery Strip */}
      <section aria-label="More on SplitPitch" className="mt-8">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {DISCOVERY_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center justify-between gap-3 rounded-2xl border border-slate-300/80 bg-white/90 px-4 py-3.5 shadow-sm shadow-slate-900/[0.03] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-slate-800/90 dark:bg-brand-stadium/80 dark:shadow-none dark:hover:bg-brand-stadium ${item.accentClass}`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {item.title}
                  </span>
                  {item.badge && (
                    <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {item.subtitle}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="shrink-0 text-sm font-bold transition-transform group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. Welcome & Feedback Banner */}
      <section
        aria-label="Welcome and feedback"
        className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-300/80 bg-white/95 px-5 py-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:flex-row sm:items-center dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-cyan-day/12 text-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </span>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-white">Welcome to SplitPitch.</span>{' '}
            The site is actively evolving with fresh matchday data and features. Have feedback,
            ideas, or suggestions? We&apos;d love to hear from you.
          </p>
        </div>

        <a
          href="mailto:hello@splitpitch.co.uk"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-3.5 py-2 text-xs font-bold text-brand-cyan-day transition-colors hover:bg-brand-cyan-day/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/10 dark:text-brand-cyan dark:hover:bg-brand-cyan/20"
        >
          <span>hello@splitpitch.co.uk</span>
          <span aria-hidden="true">↗</span>
        </a>
      </section>

      {/* 7. SplitPitch Footer */}
      <footer className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-300/80 pt-6 text-xs text-slate-600 sm:flex-row dark:border-slate-800/80 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <SplitPitchLogo size={26} showWordmark />
          <span className="hidden text-slate-300 sm:inline dark:text-slate-700">•</span>
          <span className="hidden sm:inline">Every matchday, measured against history</span>
        </div>
        <div className="flex items-center gap-4">
          <a
            href="mailto:hello@splitpitch.co.uk"
            className="font-semibold text-slate-700 underline-offset-4 hover:text-brand-green-day hover:underline dark:text-slate-300 dark:hover:text-brand-green"
          >
            hello@splitpitch.co.uk
          </a>
        </div>
      </footer>
    </main>
  );
}
