import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getPlayerProfile } from '@/lib/queries/players';
import { PlayerHeroHeader } from '@/components/player/PlayerHeroHeader';
import { RadarChart } from '@/components/player/RadarChart';
import { SeasonTelemetryCard } from '@/components/player/SeasonTelemetryCard';
import { AttributeGrid } from '@/components/player/AttributeGrid';
import { GenericTeamCrest } from '@/components/analytics/GenericTeamCrest';

export const dynamic = 'force-dynamic';

// Non-destructive launch toggle: flip to true to restore public Player Stats profiles.
const PLAYER_STATS_PUBLIC_ENABLED = false;

interface PlayerDetailPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function PlayerDetailPage({ params }: PlayerDetailPageProps) {
  if (!PLAYER_STATS_PUBLIC_ENABLED) {
    redirect('/');
  }

  const { id } = await params;
  const player = await getPlayerProfile(id);

  if (!player) {
    return (
      <div className="min-h-[calc(100vh-4rem)] text-slate-900 dark:text-neutral-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-300/80 bg-white/95 p-8 text-center shadow-lg dark:border-zinc-800 dark:bg-zinc-900/70">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Player Profile Not Found</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            Could not locate a Premier League player matching identifier{' '}
            <code className="font-mono text-brand-green-day dark:text-emerald-400">{id}</code>.
          </p>
          <Link
            href="/players"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-sm font-black text-white hover:bg-[#00943D] transition-colors dark:bg-emerald-500 dark:text-neutral-950 dark:hover:bg-emerald-400"
          >
            <span>←</span>
            <span>Back to Player Directory</span>
          </Link>
        </div>
      </div>
    );
  }

  const teamColor = player.team?.primary_color || '#10b981';

  return (
    <div className="min-h-screen text-slate-900 dark:text-neutral-100">
      {/* Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-10 dark:opacity-20"
        style={{
          backgroundImage: `radial-gradient(ellipse 75% 50% at 50% -15%, ${teamColor}, transparent)`,
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Breadcrumb Navigation */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-300/80 pb-4 dark:border-zinc-800/80">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/"
              className="rounded-lg border border-slate-300/80 bg-white/95 px-2.5 py-1.5 font-medium text-slate-600 shadow-sm hover:border-slate-400 hover:text-slate-950 transition-colors dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400 dark:shadow-none dark:hover:border-zinc-700 dark:hover:text-white"
            >
              Home
            </Link>
            <span className="text-slate-300 dark:text-zinc-700">/</span>
            <Link
              href="/players"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300/80 bg-white/95 px-3 py-1.5 font-semibold text-slate-800 shadow-sm hover:border-brand-green-day/50 hover:text-brand-green-day transition-colors dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-200 dark:shadow-none dark:hover:border-emerald-500/40 dark:hover:text-emerald-300"
            >
              <span>←</span>
              <span>Player Stats</span>
            </Link>
            {player.team && (
              <>
                <span className="text-slate-300 dark:text-zinc-700">/</span>
                <Link
                  href={`/players?teamId=${player.team.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/95 px-2.5 py-1.5 font-medium text-slate-700 shadow-sm hover:border-slate-400 hover:text-slate-950 transition-colors dark:border-zinc-800/70 dark:bg-zinc-900/50 dark:text-zinc-300 dark:shadow-none dark:hover:border-zinc-700 dark:hover:text-white"
                >
                  <GenericTeamCrest team={player.team} size={14} />
                  <span>{player.team.short_name}</span>
                </Link>
              </>
            )}
            <span className="text-slate-300 dark:text-zinc-700">/</span>
            <span className="font-mono font-bold text-brand-green-day dark:text-emerald-400">{player.web_name}</span>
          </nav>

          <div className="flex items-center gap-2 text-xs">
            <Link
              href={`/players?position=${player.primary_position}`}
              className="rounded-lg border border-slate-300/80 bg-white/95 px-3 py-1.5 font-mono font-semibold text-slate-700 shadow-sm hover:border-slate-400 hover:text-slate-950 transition-colors dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:shadow-none dark:hover:border-zinc-700 dark:hover:text-white"
            >
              Compare {player.primary_position} Cohort →
            </Link>
          </div>
        </header>

        {/* Main 3-Card Layout */}
        <main className="space-y-6">
          {/* Top Card: PlayerHeroHeader */}
          <PlayerHeroHeader player={player} />

          {/* Two-Column Body: Left (RadarChart + SeasonTelemetryCard), Right (AttributeGrid) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Column (5 cols on desktop) */}
            <div className="space-y-6 lg:col-span-5">
              <RadarChart ratings={player.ratings} playerName={player.full_name} />
              <SeasonTelemetryCard aggregates={player.aggregates} />
            </div>

            {/* Right Column (7 cols on desktop) */}
            <div className="lg:col-span-7">
              <AttributeGrid ratings={player.ratings} />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
