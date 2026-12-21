import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SplitPitchLogo } from '@/components/brand/SplitPitchLogo';

export const metadata: Metadata = {
  title: 'SplitPitch Manager — Coming Soon | SplitPitch',
  description:
    'Preview SplitPitch Manager: an upcoming online multiplayer football management game with fictional squads, live weekend 2D matchday simulation, an open transfer market, and smart Assistant Manager rules.',
};

const PREVIEW_PILLARS = [
  {
    badge: 'Balanced Leagues',
    accent: 'green',
    title: 'Fictional Squads, Pure Strategy',
    description:
      'Every manager starts on equal footing with a generated squad of fictional players, unique strengths, and club budgets — no legacy advantage, just smart squad building and tactics.',
    bullets: [
      'Balanced league entry across 12–20 human managers',
      'Clear player attributes, form arcs, and squad roles',
      'Zero real-world licensing clutter or off-field distractions',
    ],
  },
  {
    badge: 'Matchday Live',
    accent: 'cyan',
    title: 'Live Weekend 2D Matchday Simulation',
    description:
      'Watch your game plan play out in real time on a crisp 2D pitch every weekend. Shape, tempo, pressing lines, and substitutions matter from kickoff to the final whistle.',
    bullets: [
      'Clean top-down 2D tactical view across mobile and desktop',
      'Momentum shifts driven by your tactical choices',
      'Post-match stats powered by the SplitPitch analytics style',
    ],
  },
  {
    badge: 'Dynamic Economy',
    accent: 'amber',
    title: 'Open Transfer Market',
    description:
      'Scout hidden bargains, negotiate direct deals with rival managers, and balance wages against long-term promotion goals across a living transfer window.',
    bullets: [
      'Head-to-head bidding and club-to-club offers',
      'Transparent player valuations and wage caps',
      'Rewarding recruitment for managers who plan ahead',
    ],
  },
  {
    badge: 'Smart Automation',
    accent: 'green',
    title: 'Smart Assistant Manager Rules',
    description:
      'Life gets busy on matchday. Set clear fallback rules for injuries, suspensions, substitutions, and stamina so your club always competes exactly the way you intended.',
    bullets: [
      'Conditional lineups when key starters are unavailable',
      'Minute-based and scoreline-based substitution triggers',
      'Full control whenever you want to take the touchline live',
    ],
  },
] as const;

export default function ManagerPreviewPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* 1. Hero Card */}
      <section
        aria-label="SplitPitch Manager preview"
        className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white/95 via-[#F4FBF8]/95 to-[#FEF8EC]/90 p-6 shadow-xl shadow-sky-950/[0.06] backdrop-blur-md sm:p-8 lg:p-10 dark:border-slate-800/90 dark:from-brand-stadium/95 dark:via-[#121821]/95 dark:to-brand-black/95 dark:shadow-2xl dark:shadow-black/50"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-400/15 blur-3xl dark:bg-amber-500/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-brand-green/15 blur-3xl dark:bg-brand-green/10"
        />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1 text-xs font-bold tracking-wide text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-600 dark:bg-amber-400" />
              </span>
              <span>COMING SOON • MULTIPLAYER MANAGEMENT</span>
            </div>

            <div className="flex items-center gap-4">
              <SplitPitchLogo size={52} />
              <div>
                <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
                  SplitPitch{' '}
                  <span className="text-brand-green-day dark:text-brand-green">Manager</span>
                </h1>
                <p className="mt-1 text-sm font-semibold text-brand-cyan-day sm:text-base dark:text-brand-cyan">
                  Step into the dugout against real managers
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              We&apos;re building an online multiplayer football management game shaped by
              SplitPitch&apos;s clarity-first design: fictional squads, live weekend 2D matchday
              simulation, an open transfer market, and smart Assistant Manager rules so every
              decision counts.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand-green-day/25 transition-colors hover:bg-[#00943D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666]"
              >
                <span>Back to Live Analytics</span>
                <span aria-hidden="true">→</span>
              </Link>
              <a
                href="mailto:hello@splitpitch.co.uk?subject=SplitPitch%20Manager%20Early%20Access"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300/90 bg-white/85 px-4 py-2.5 text-sm font-bold text-slate-800 transition-colors hover:border-amber-500/60 hover:bg-white hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-100 dark:hover:border-amber-400/60 dark:hover:bg-brand-black/85 dark:hover:text-amber-300"
              >
                <span>Say Hello for Early Access</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>

          {/* Right Column: Custom 2D Tactical Pitch Preview SVG */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-md shadow-sky-950/[0.05] dark:border-slate-800 dark:bg-brand-black/85 dark:shadow-black/40">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2D Matchday Concept
                </span>
                <span className="inline-flex items-center rounded-full bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                  In Development
                </span>
              </div>

              <svg
                viewBox="0 0 360 210"
                className="h-auto w-full rounded-xl"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                aria-label="Illustrative 2D football pitch showing two fictional teams in tactical shape"
              >
                <defs>
                  <linearGradient id="mgr-pitch-bg" x1="0" y1="0" x2="360" y2="210" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#146c43" />
                    <stop offset="50%" stopColor="#0f5a38" />
                    <stop offset="100%" stopColor="#146c43" />
                  </linearGradient>
                </defs>
                <rect width="360" height="210" rx="12" fill="url(#mgr-pitch-bg)" />
                {/* Pitch stripes */}
                <rect x="45" y="0" width="45" height="210" fill="#ffffff" fillOpacity="0.04" />
                <rect x="135" y="0" width="45" height="210" fill="#ffffff" fillOpacity="0.04" />
                <rect x="225" y="0" width="45" height="210" fill="#ffffff" fillOpacity="0.04" />
                <rect x="315" y="0" width="45" height="210" fill="#ffffff" fillOpacity="0.04" />
                {/* Markings */}
                <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.4">
                  <rect x="14" y="14" width="332" height="182" rx="4" />
                  <line x1="180" y1="14" x2="180" y2="196" />
                  <circle cx="180" cy="105" r="28" />
                  <rect x="14" y="56" width="48" height="98" />
                  <rect x="298" y="56" width="48" height="98" />
                  <rect x="14" y="80" width="18" height="50" />
                  <rect x="328" y="80" width="18" height="50" />
                </g>
                {/* Passing lane arrows */}
                <path
                  d="M126 68 Q170 50 208 62"
                  stroke="#00D2FC"
                  strokeWidth="1.8"
                  strokeDasharray="4 4"
                  strokeOpacity="0.85"
                />
                <path
                  d="M150 132 Q196 118 228 106"
                  stroke="#00C853"
                  strokeWidth="1.8"
                  strokeDasharray="4 4"
                  strokeOpacity="0.9"
                />
                {/* Home fictional tokens (green/white) */}
                <g>
                  <circle cx="28" cy="105" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="88" cy="48" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="82" cy="88" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="82" cy="122" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="88" cy="162" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="128" cy="68" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="150" cy="132" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="144" cy="102" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="208" cy="62" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="212" cy="150" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                  <circle cx="232" cy="104" r="7" fill="#00C853" stroke="#ffffff" strokeWidth="1.8" />
                </g>
                {/* Away fictional tokens (slate/cyan) */}
                <g>
                  <circle cx="332" cy="105" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="276" cy="54" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="282" cy="92" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="282" cy="124" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="276" cy="160" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="222" cy="80" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="224" cy="128" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="192" cy="112" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="172" cy="58" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="176" cy="154" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                  <circle cx="122" cy="108" r="7" fill="#00D2FC" stroke="#0F172A" strokeWidth="1.8" />
                </g>
                {/* Ball */}
                <circle cx="194" cy="90" r="4.2" fill="#ffffff" stroke="#0F172A" strokeWidth="1.2" />
              </svg>

              <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <span>Fictional clubs • Live tactics</span>
                <span>Zero official crests</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Four Feature Preview Cards */}
      <section aria-labelledby="manager-pillars-heading" className="mt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              What&apos;s Coming
            </p>
            <h2
              id="manager-pillars-heading"
              className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              Core Features on the Drawing Board
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Designed to fit around real weekends — deep when you want it, reliable when you&apos;re away.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {PREVIEW_PILLARS.map((pillar) => {
            const isCyan = pillar.accent === 'cyan';
            const isAmber = pillar.accent === 'amber';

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

            return (
              <article
                key={pillar.title}
                className="flex flex-col justify-between rounded-2xl border border-slate-300/80 bg-white/95 p-6 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
              >
                <div>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
                  >
                    {pillar.badge}
                  </span>
                  <h3 className="mt-3 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {pillar.description}
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                    {pillar.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Founding Testers / Early Access Note */}
      <section
        aria-labelledby="early-access-heading"
        className="mt-10 rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-50/85 via-white/95 to-emerald-50/60 p-6 shadow-sm backdrop-blur-md sm:p-7 dark:border-amber-400/25 dark:from-amber-950/25 dark:via-brand-stadium/90 dark:to-brand-black/90 dark:shadow-none"
      >
        <div className="flex flex-col items-start justify-between gap-5 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300">
              Founding Testers
            </span>
            <h2
              id="early-access-heading"
              className="mt-2 text-xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              First Access When Inaugural Leagues Open
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              No sign-up wall yet — we&apos;re keeping things simple while the match engine and
              transfer market are shaped. Early SplitPitch visitors and founding testers will be
              the first invited when inaugural leagues kick off.
            </p>
          </div>

          <a
            href="mailto:hello@splitpitch.co.uk?subject=SplitPitch%20Manager%20Founding%20Tester"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-green-day/35 bg-brand-green-day/10 px-4 py-2.5 text-xs font-bold text-brand-green-day transition-colors hover:bg-brand-green-day/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-brand-green/35 dark:bg-brand-green/15 dark:text-brand-green dark:hover:bg-brand-green/25"
          >
            <span>hello@splitpitch.co.uk</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-4 text-xs dark:border-slate-800">
          <span className="font-semibold text-slate-600 dark:text-slate-400">
            Meanwhile, explore live SplitPitch tools:
          </span>
          <Link
            href="/visualizer"
            className="rounded-full border border-slate-300/80 bg-white/90 px-3 py-1 font-semibold text-slate-700 transition-colors hover:border-brand-green-day/50 hover:text-brand-green-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300 dark:hover:border-brand-green/50 dark:hover:text-brand-green"
          >
            Visualisations
          </Link>
          <Link
            href="/v2"
            className="rounded-full border border-slate-300/80 bg-white/90 px-3 py-1 font-semibold text-slate-700 transition-colors hover:border-brand-cyan-day/50 hover:text-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300 dark:hover:border-brand-cyan/50 dark:hover:text-brand-cyan"
          >
            Predictions
          </Link>
          <Link
            href="/fpl-recommendations"
            className="rounded-full border border-slate-300/80 bg-white/90 px-3 py-1 font-semibold text-slate-700 transition-colors hover:border-brand-green-day/50 hover:text-brand-green-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300 dark:hover:border-brand-green/50 dark:hover:text-brand-green"
          >
            FPL Hub
          </Link>
          <Link
            href="/matches"
            className="rounded-full border border-slate-300/80 bg-white/90 px-3 py-1 font-semibold text-slate-700 transition-colors hover:border-brand-cyan-day/50 hover:text-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300 dark:hover:border-brand-cyan/50 dark:hover:text-brand-cyan"
          >
            Matches
          </Link>
        </div>
      </section>
    </main>
  );
}
