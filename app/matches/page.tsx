import React from 'react';
import { getMatchesExplorerData } from '@/lib/queries/matches';
import { MatchesExplorerClient } from '@/components/matches/MatchesExplorerClient';

export const dynamic = 'force-dynamic';

export default async function MatchesPage() {
  const payload = await getMatchesExplorerData();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 text-slate-900 sm:px-6 lg:px-8 dark:text-neutral-100">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-3 py-1 text-xs font-bold text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
          <span>MATCH TELEMETRY EXPLORER • {payload.season}</span>
        </div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Gameweek Match Explorer
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
          Inspect full-match telemetry cards across every Premier League fixture—combining
          season points trajectories, tactical pillar clashes, per-90 pressing rates, V2
          probabilities, and squad FM ratings.
        </p>
      </div>

      <MatchesExplorerClient initialData={payload} />
    </main>
  );
}
