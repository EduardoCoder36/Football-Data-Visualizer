import React from 'react';
import Link from 'next/link';
import { SplitPitchLogo } from './SplitPitchLogo';

export interface SplitPitchHeroCardProps {
  latestGw?: number;
}

export function SplitPitchHeroCard({ latestGw }: SplitPitchHeroCardProps) {
  return (
    <section
      aria-label="SplitPitch introduction"
      className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white/95 via-[#F4FBF8]/95 to-[#E5F6EC]/90 p-6 shadow-xl shadow-sky-950/[0.06] backdrop-blur-md sm:p-8 lg:p-10 dark:border-slate-800/90 dark:from-brand-stadium/95 dark:via-[#121821]/95 dark:to-brand-black/95 dark:shadow-2xl dark:shadow-black/50"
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

      <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Column: Brand Lockup, Tagline & Primary Actions */}
        <div className="lg:col-span-7">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-3 py-1 text-xs font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/10 dark:text-brand-green">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-green opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
            </span>
            <span>PREMIER LEAGUE ANALYTICS • 2026/2027</span>
          </div>

          <div className="flex items-center gap-4">
            <SplitPitchLogo size={56} />
            <div>
              <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
                SPLIT{' '}
                <span className="text-brand-green-day dark:text-brand-green">PITCH</span>
              </h1>
              <p className="mt-1 text-sm font-semibold text-brand-cyan-day sm:text-base dark:text-brand-cyan">
                Every matchday, measured against history
              </p>
            </div>
          </div>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            Track Premier League club trajectories against last season, preview match predictions,
            review post-match insights, and plan your FPL moves — all built for clarity from
            kickoff to full-time.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/visualizer"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand-green-day/25 transition-colors hover:bg-[#00943D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666]"
            >
              <span>Visualisations &amp; Comparisons</span>
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/fpl-recommendations"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300/90 bg-white/85 px-4 py-2.5 text-sm font-bold text-slate-800 transition-colors hover:border-brand-cyan-day/60 hover:bg-white hover:text-brand-cyan-day focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-100 dark:hover:border-brand-cyan/60 dark:hover:bg-brand-black/85 dark:hover:text-brand-cyan"
            >
              <span>FPL Hub &amp; SplitPitch XI</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {/* Right Column: Split-Pitch Brand Emblem */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-md shadow-sky-950/[0.05] dark:border-slate-800 dark:bg-brand-black/85 dark:shadow-black/40">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2026/2027 Season
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-green-day/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green">
                {latestGw && latestGw > 0 ? `Through MW ${latestGw}` : 'Live Season Tracker'}
              </span>
            </div>

            {/* Lightweight SVG Split-Pitch + Analytics Curve Motif */}
            <svg
              viewBox="0 0 360 170"
              className="h-auto w-full rounded-xl"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              role="img"
              aria-label="SplitPitch visual showing a horizontal football pitch transitioning into cumulative points versus historical baseline curves"
            >
              <defs>
                <linearGradient id="hero-light-bg" x1="0" y1="0" x2="360" y2="170" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#E6F8EE" />
                  <stop offset="55%" stopColor="#F4FAFF" />
                  <stop offset="100%" stopColor="#E8F5FE" />
                </linearGradient>
                <linearGradient id="hero-dark-bg" x1="0" y1="0" x2="360" y2="170" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0F241A" />
                  <stop offset="55%" stopColor="#121822" />
                  <stop offset="100%" stopColor="#0D1117" />
                </linearGradient>
                <linearGradient id="hero-green-fill" x1="180" y1="26" x2="180" y2="155" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#00C853" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#00C853" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="hero-cyan-fill" x1="180" y1="60" x2="180" y2="155" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#00D2FC" stopOpacity="0.20" />
                  <stop offset="100%" stopColor="#00D2FC" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Light & Dark Canvas Backgrounds */}
              <rect width="360" height="170" rx="12" fill="url(#hero-light-bg)" className="dark:hidden" />
              <rect width="360" height="170" rx="12" fill="url(#hero-dark-bg)" className="hidden dark:block" />

              {/* Left Horizontal Pitch Geometry */}
              <g className="stroke-[#00A846]/25 dark:stroke-[#00C853]/25" strokeWidth="1.4">
                <rect x="14" y="18" width="165" height="134" rx="4" />
                <rect x="14" y="50" width="32" height="70" />
                <rect x="14" y="68" width="14" height="34" />
                <path d="M46 72 A15 15 0 0 1 46 98" />
                <line x1="118" y1="18" x2="118" y2="152" />
                <circle cx="118" cy="85" r="24" />
              </g>

              {/* Right Analytics Grid */}
              <g className="stroke-sky-600/15 dark:stroke-[#00D2FC]/15" strokeWidth="1">
                <line x1="140" y1="36" x2="346" y2="36" />
                <line x1="140" y1="68" x2="346" y2="68" />
                <line x1="140" y1="100" x2="346" y2="100" />
                <line x1="140" y1="132" x2="346" y2="132" />
                <line x1="190" y1="20" x2="190" y2="150" />
                <line x1="242" y1="20" x2="242" y2="150" />
                <line x1="294" y1="20" x2="294" y2="150" />
              </g>

              {/* Area Fills */}
              <path
                d="M72 142 L118 128 L164 118 L210 106 L256 95 L302 82 L342 74 L342 152 L72 152 Z"
                fill="url(#hero-cyan-fill)"
              />
              <path
                d="M72 142 L118 122 L164 106 L210 86 L256 64 L302 48 L342 30 L342 152 L72 152 Z"
                fill="url(#hero-green-fill)"
              />

              {/* Historical Baseline Curve (Cyan) */}
              <path
                d="M72 142 L118 128 L164 118 L210 106 L256 95 L302 82 L342 74"
                className="stroke-brand-cyan-day dark:stroke-brand-cyan"
                strokeWidth="2.4"
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Current Season Curve (Analytics Green) */}
              <path
                d="M72 142 L118 122 L164 106 L210 86 L256 64 L302 48 L342 30"
                className="stroke-brand-green-day dark:stroke-brand-green"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Endpoint Nodes */}
              <circle cx="342" cy="74" r="4" className="fill-brand-cyan-day dark:fill-brand-cyan" />
              <circle cx="342" cy="30" r="5" className="fill-brand-green-day dark:fill-brand-green" />
              <circle
                cx="342"
                cy="30"
                r="9"
                className="fill-brand-green-day/20 dark:fill-brand-green/25"
              />
            </svg>

            <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
                Current Season Pace
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand-cyan-day dark:bg-brand-cyan" />
                Historical Baseline
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
