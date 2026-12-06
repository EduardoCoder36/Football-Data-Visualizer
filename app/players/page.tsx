import React from 'react';
import Link from 'next/link';
import { getPlayersList } from '@/lib/queries/players';
import { PlayerDirectoryClient } from '@/components/player/PlayerDirectoryClient';

export const dynamic = 'force-dynamic';

interface PlayersPageProps {
  searchParams?: Promise<{
    search?: string;
    position?: string;
    teamId?: string;
  }>;
}

export default async function PlayersDirectoryPage({ searchParams }: PlayersPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const initialSearch = typeof resolvedParams?.search === 'string' ? resolvedParams.search : '';
  const initialPosition =
    typeof resolvedParams?.position === 'string' ? resolvedParams.position : 'ALL';
  const initialTeamId =
    typeof resolvedParams?.teamId === 'string' && resolvedParams.teamId !== 'ALL'
      ? Number(resolvedParams.teamId)
      : null;

  // Fetch complete active Premier League player pool so client filtering is instant
  const { players, teams } = await getPlayersList({
    limit: 1000,
  });

  return (
    <div className="min-h-screen text-slate-900 dark:text-neutral-100">
      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Navigation Bar */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-300/80 pb-4 dark:border-zinc-800/80">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/80 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:text-slate-950 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:shadow-none dark:hover:border-zinc-700 dark:hover:text-white"
            >
              <span>←</span>
              <span>Home</span>
            </Link>
            <span className="text-slate-300 dark:text-zinc-700">/</span>
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-brand-green-day dark:text-emerald-400">
              Player Stats &amp; Squad Scouting
            </span>
          </div>

          <nav aria-label="Quick navigation" className="flex items-center gap-2 text-xs">
            <Link
              href="/v2"
              className="rounded-lg border border-slate-300/80 bg-white/95 px-3 py-1.5 font-semibold text-slate-700 shadow-sm hover:border-brand-green-day/50 hover:text-brand-green-day transition-colors dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:shadow-none dark:hover:border-emerald-500/40 dark:hover:text-emerald-300"
            >
              Predictions
            </Link>
            <Link
              href="/visualizer"
              className="rounded-lg border border-slate-300/80 bg-white/95 px-3 py-1.5 font-semibold text-slate-700 shadow-sm hover:border-slate-400 hover:text-slate-950 transition-colors dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:shadow-none dark:hover:border-zinc-700 dark:hover:text-white"
            >
              Visualisations
            </Link>
          </nav>
        </header>

        {/* Hero Section */}
        <main>
          <div className="mb-8">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-brand-green-day/30 bg-brand-green-day/10 px-3 py-1 text-xs font-semibold text-brand-green-day dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
              <span>🎮</span>
              <span>FM 1–100 ATTRIBUTE ENGINE • 2026/2027 SEASON</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl lg:text-5xl dark:text-white">
              Premier League Player Stats
            </h1>
            <p className="mt-2.5 max-w-3xl text-sm sm:text-base text-slate-600 leading-relaxed dark:text-zinc-400">
              Positional percentile scouting across {players.length} active Premier League players.
              Filter by role cohort or club to inspect 6-axis tactical polygons, 16 calibrated FM
              attributes, and procedural retro avatars.
            </p>
          </div>

          <PlayerDirectoryClient
            initialPlayers={players}
            teams={teams}
            initialSearch={initialSearch}
            initialPosition={initialPosition}
            initialTeamId={initialTeamId}
          />
        </main>
      </div>
    </div>
  );
}
