import React from 'react';
import Link from 'next/link';
import { SplitPitchHeroCard } from '@/components/brand/SplitPitchHeroCard';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';
import { LeagueGoalsChartSection } from '@/components/home/LeagueGoalsChartSection';
import { FeaturedMatchSection } from '@/components/home/FeaturedMatchSection';
import { getFeaturedMatchesData } from '@/lib/queries/matches';
import { getLeagueGoalsSnapshot } from '@/lib/queries/leagueGoals';

export const dynamic = 'force-dynamic';

interface ShowcaseFeature {
  title: string;
  href: string;
  badge: string;
  description: string;
  cta: string;
  accent: 'green' | 'cyan' | 'amber';
  isComingSoon?: boolean;
  spanClass: string;
  highlights: readonly string[];
}

const SHOWCASE_FEATURES: readonly ShowcaseFeature[] = [
  {
    title: 'Visualisations & Comparisons',
    href: '/visualizer',
    badge: 'Interactive Charts',
    description:
      'Compare club progress across all 38 matchweeks against last season and matching fixtures side-by-side.',
    cta: 'Open Visualisations',
    accent: 'green',
    spanClass: 'lg:col-span-2',
    highlights: [
      'Cumulative points, goals scored, and goals conceded',
      'Side-by-side or combined two-club comparisons',
      'Full matchweek-by-matchweek fixture history table',
    ],
  },
  {
    title: 'Match Predictions',
    href: '/v2',
    badge: 'Matchday Forecasts',
    description:
      'Plain-English win, draw, and loss probabilities built from recent club form, squad fitness, and fixture matchups.',
    cta: 'View Predictions',
    accent: 'cyan',
    spanClass: 'lg:col-span-2',
    highlights: [
      'Home, Draw, and Away probability bars every matchweek',
      'Recent attacking and defensive form context',
      'Full season forecast history and accuracy log',
    ],
  },
  {
    title: 'FPL Hub & SplitPitch XI',
    href: '/fpl-recommendations',
    badge: 'Fantasy Premier League',
    description:
      'Weekly transfer watchlists sorted by budget tier alongside our autonomous 15-man SplitPitch XI squad.',
    cta: 'Open FPL Hub',
    accent: 'green',
    spanClass: 'lg:col-span-2',
    highlights: [
      'On the Rise, In Decline, and Long Shots watchlists',
      'Weekly legal £100m SplitPitch XI squad and captaincy',
      'Transparent tracking against the weekly FPL average',
    ],
  },
  {
    title: 'Matches & Post-Match Insights',
    href: '/matches',
    badge: 'Every Fixture',
    description:
      'Dive into pre-match previews and full-time breakdowns covering shot quality, momentum swings, and venue splits.',
    cta: 'Explore Matches',
    accent: 'cyan',
    spanClass: 'lg:col-span-3',
    highlights: [
      'Browse all 38 matchweeks with instant fixture switching',
      'Pre-match form previews and post-match takeaways',
      'Home and away performance comparisons for every club',
    ],
  },
  {
    title: 'SplitPitch Manager — Coming Soon',
    href: '/manager',
    badge: 'Coming Soon',
    description:
      'An online multiplayer football management game with fictional squads, live weekend 2D matches, an open transfer market, and smart Assistant Manager rules.',
    cta: 'Preview SplitPitch Manager',
    accent: 'amber',
    isComingSoon: true,
    spanClass: 'lg:col-span-3',
    highlights: [
      'Fictional squads built for fair head-to-head strategy',
      'Live weekend 2D matchday simulation and transfer bidding',
      'Early visitors get first access when inaugural leagues open',
    ],
  },
];

export default async function HomePage() {
  const [leagueGoals, featuredPayload] = await Promise.all([
    getLeagueGoalsSnapshot(),
    getFeaturedMatchesData(),
  ]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* 1. SplitPitch Hero Card */}
      <SplitPitchHeroCard latestGw={leagueGoals.latestGw} />

      {/* 2. Live Premier League Cumulative Goals & xG Chart */}
      <LeagueGoalsChartSection data={leagueGoals} />

      {/* 3. Explore SplitPitch Product Showcase (5 Cards) */}
      <section aria-labelledby="explore-heading" className="mt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-green-day dark:text-brand-green">
              Product Lineup
            </p>
            <h2
              id="explore-heading"
              className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Explore SplitPitch
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Four live Premier League tools plus what&apos;s coming next.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {SHOWCASE_FEATURES.map((feature) => {
            const isCyan = feature.accent === 'cyan';
            const isAmber = feature.accent === 'amber';

            const badgeClass = isAmber
              ? 'border border-amber-500/35 bg-amber-500/12 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300'
              : isCyan
              ? 'bg-brand-cyan-day/12 text-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan'
              : 'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green';

            const dotClass = isAmber
              ? 'bg-amber-600 dark:bg-amber-400'
              : isCyan
              ? 'bg-brand-cyan-day dark:bg-brand-cyan'
              : 'bg-brand-green-day dark:bg-brand-green';

            const ctaClass = isAmber
              ? 'text-amber-800 dark:text-amber-300'
              : isCyan
              ? 'text-brand-cyan-day dark:text-brand-cyan'
              : 'text-brand-green-day dark:text-brand-green';

            const cardBorderHover = isAmber
              ? 'hover:border-amber-500/60 dark:hover:border-amber-400/60'
              : 'hover:border-brand-green-day/60 dark:hover:border-brand-green/60';

            return (
              <Link
                key={feature.href}
                href={feature.href}
                className={`group flex flex-col justify-between rounded-2xl border p-6 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-lg hover:shadow-slate-900/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:shadow-none dark:hover:bg-brand-stadium dark:hover:shadow-black/40 ${
                  feature.spanClass
                } ${cardBorderHover} ${
                  feature.isComingSoon
                    ? 'border-amber-400/50 bg-gradient-to-br from-white/95 via-amber-50/40 to-white/95 dark:border-amber-500/30 dark:from-brand-stadium/90 dark:via-amber-950/20 dark:to-brand-stadium/90'
                    : 'border-slate-300/80 bg-white/95 dark:border-slate-800/90 dark:bg-brand-stadium/85'
                }`}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
                    >
                      {feature.badge}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-sm font-bold text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-green-day dark:text-slate-500 dark:group-hover:text-brand-green"
                    >
                      →
                    </span>
                  </div>

                  <h3 className="text-xl font-bold tracking-tight text-slate-900 transition-colors group-hover:text-brand-green-day dark:text-white dark:group-hover:text-brand-green">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {feature.description}
                  </p>

                  <ul className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                    {feature.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
                  <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${ctaClass}`}>
                    <span>{feature.cta}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Weekly Featured Match Telemetry Card Section */}
      <FeaturedMatchSection payload={featuredPayload} />

      {/* 5. Welcome & Feedback Banner */}
      <section
        aria-label="Welcome and feedback"
        className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-300/80 bg-white/95 px-5 py-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:flex-row sm:items-center dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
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

      {/* 6. SplitPitch Footer */}
      <footer className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-300/80 pt-7 text-xs text-slate-600 sm:flex-row dark:border-slate-800/80 dark:text-slate-400">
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
