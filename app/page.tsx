import React from 'react';
import Link from 'next/link';
import { SplitPitchHeroCard } from '@/components/brand/SplitPitchHeroCard';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';

const ACTIVE_FEATURES = [
  {
    title: 'Visualisations & Comparisons',
    href: '/visualizer',
    badge: 'Interactive Charts',
    description:
      'Compare club trajectories across the 38-match season against prior-season and same-opponent baselines.',
    cta: 'Open Visualisations',
    accent: 'green',
    highlights: [
      'Cumulative points & goal-difference pace vs history',
      'Head-to-head multi-club trajectory overlays',
      'Matchday-by-matchday fixture breakdown table',
    ],
  },
  {
    title: 'Predictions',
    href: '/v2',
    badge: 'Tactical Engine V2',
    description:
      'Matchday forecasts powered by 4-pillar tactical clash deltas, recency-weighted form, and calibrated probabilities.',
    cta: 'View Predictions',
    accent: 'cyan',
    highlights: [
      'Home, Draw & Away Softmax matchday probabilities',
      'Central, Aerial, Transition & Perimeter clash deltas',
      'Full Matchday 1–38 history and accuracy tracking',
    ],
  },
  {
    title: 'Player Stats',
    href: '/players',
    badge: 'FM 1–100 Scouting',
    description:
      'Explore Football Manager-style 1–100 attribute ratings, 6-axis tactical radars, and per-90 season telemetry.',
    cta: 'Browse Player Stats',
    accent: 'emerald',
    highlights: [
      'Positional percentile ratings across GKP, DEF, MID & FWD',
      '6-vertex tactical radar & passing risk profiles',
      'Instant filtering by club, position & availability',
    ],
  },
] as const;

const WEEKLY_STAT_PLACEHOLDERS = [
  {
    kicker: 'Pace vs History',
    title: 'Biggest Points Swing',
    teaser: 'Club outperforming or trailing its equivalent fixture baseline by the widest margin this matchweek.',
  },
  {
    kicker: 'Matchweek Form',
    title: 'Standout Performer',
    teaser: 'Highlighted player telemetry, per-90 surge, or FM rating jump from the latest round of fixtures.',
  },
  {
    kicker: 'Tactical Spotlight',
    title: 'Clash of the Week',
    teaser: 'The sharpest tactical pillar mismatch or upset probability spotted by the prediction engine.',
  },
] as const;

const ROADMAP_FEATURES = [
  {
    title: 'FPL Recommendations',
    description:
      'Fixture-adjusted transfer picks, captaincy projections, and differential radar tailored for each Gameweek.',
  },
  {
    title: 'Blog',
    description:
      'Deep-dive tactical stories, seasonal trend breakdowns, and model methodology notes from the SplitPitch pitchside.',
  },
  {
    title: 'Create Your Own Model',
    description:
      'Tune pillar weights, decay half-lives, and home-advantage priors to build and backtest your own prediction model.',
  },
  {
    title: 'Manage Your Club',
    description:
      'Step into the dugout with squad planning, tactical matchups, and season-long scenario simulations.',
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* 1. SplitPitch Hero Card (Light & Dark variants) */}
      <SplitPitchHeroCard />

      {/* 2. Welcome & Feedback Banner */}
      <section
        aria-label="Welcome and feedback"
        className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-300/80 bg-white/95 px-5 py-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:flex-row sm:items-center dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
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
            The site is actively evolving and constantly being updated with new matchday data and
            features. Have feedback, ideas, or suggestions? We&apos;d love to hear from you.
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

      {/* 3. Active Feature Grid (3 Primary Cards) */}
      <section aria-labelledby="explore-heading" className="mt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-green-day dark:text-brand-green">
              Live Tools
            </p>
            <h2
              id="explore-heading"
              className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Explore SplitPitch
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Three core analytics workspaces, ready for matchday.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {ACTIVE_FEATURES.map((feature) => {
            const isCyan = feature.accent === 'cyan';

            return (
              <Link
                key={feature.href}
                href={feature.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-300/80 bg-white/95 p-6 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-brand-green-day/60 hover:bg-white hover:shadow-lg hover:shadow-slate-900/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none dark:hover:border-brand-green/60 dark:hover:bg-brand-stadium dark:hover:shadow-black/40"
              >
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isCyan
                          ? 'bg-brand-cyan-day/12 text-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan'
                          : 'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green'
                      }`}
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
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            isCyan
                              ? 'bg-brand-cyan-day dark:bg-brand-cyan'
                              : 'bg-brand-green-day dark:bg-brand-green'
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-green-day dark:text-brand-green">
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

      {/* 4. Weekly Interesting Stats Placeholder Section */}
      <section
        aria-labelledby="weekly-stats-heading"
        className="mt-12 rounded-2xl border border-slate-300/80 bg-white/95 p-6 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-7 dark:border-slate-800/90 dark:bg-brand-stadium/80 dark:shadow-none"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-cyan-day dark:text-brand-cyan">
              Matchweek Digest
            </p>
            <h2
              id="weekly-stats-heading"
              className="mt-0.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl dark:text-white"
            >
              Interesting Stats of the Week
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm dark:text-slate-400">
              Curated weekly stat spotlights highlighting standout swings, trends, and anomalies
              from each matchweek.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300">
            Weekly Cards • Coming Soon
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {WEEKLY_STAT_PLACEHOLDERS.map((stat) => (
            <div
              key={stat.title}
              aria-disabled="true"
              className="flex flex-col justify-between rounded-xl border border-dashed border-slate-300/90 bg-slate-50/70 p-5 dark:border-slate-700/80 dark:bg-brand-black/55"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {stat.kicker}
                  </span>
                  <span className="rounded-md bg-slate-200/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    GW —
                  </span>
                </div>

                {/* Placeholder metric slot */}
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-black tracking-tight text-slate-400 dark:text-slate-600">
                    —.—
                  </span>
                  <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                    stat card slot
                  </span>
                </div>

                <h3 className="mt-2 text-base font-bold text-slate-800 dark:text-slate-200">
                  {stat.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {stat.teaser}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. On the Pitch Next / Roadmap Grid (4 Coming Soon Placeholder Cards) */}
      <section aria-labelledby="roadmap-heading" className="mt-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              On the Pitch Next
            </p>
            <h2
              id="roadmap-heading"
              className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Roadmap &amp; Upcoming Features
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Planned modules currently in development.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROADMAP_FEATURES.map((item) => (
            <div
              key={item.title}
              aria-disabled="true"
              className="flex cursor-not-allowed flex-col justify-between rounded-2xl border border-slate-300/80 bg-white/85 p-5 opacity-90 shadow-sm shadow-slate-900/[0.03] backdrop-blur-sm dark:border-slate-800/80 dark:bg-brand-stadium/75 dark:opacity-90 dark:shadow-none"
            >
              <div>
                <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-brand-black/80 dark:text-slate-400">
                  Coming Soon
                </span>
                <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-slate-200">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. SplitPitch Footer */}
      <footer className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-slate-300/80 pt-7 text-xs text-slate-600 sm:flex-row dark:border-slate-800/80 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <SplitPitchLogo size={26} showWordmark />
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">•</span>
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
