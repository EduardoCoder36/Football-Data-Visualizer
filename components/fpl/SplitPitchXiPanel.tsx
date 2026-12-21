'use client';

import React from 'react';
import {
  FplModelTeamPayload,
  FplModelTeamPick,
} from '@/lib/queries/fplModelTeam';
import { safeFixed } from '@/lib/queries/fplRecommendations';
import { ClubKitSvg } from './ClubKitSvg';

export interface SplitPitchXiPanelProps {
  modelTeam: FplModelTeamPayload;
}

function PlayerPitchToken({
  pick,
  isScored,
}: {
  pick: FplModelTeamPick;
  isScored: boolean;
}) {
  const displayStat =
    isScored && pick.applied_points !== null
      ? `${pick.applied_points} pts`
      : `£${safeFixed(pick.current_price_m, 1)}m`;

  const fixtureText = `${pick.next_opponent_tla} (${pick.next_is_home ? 'H' : 'A'})`;

  return (
    <div className="relative flex w-[76px] flex-col items-center sm:w-[92px]">
      {/* Shirt + C/V/Auto-sub badge */}
      <div className="relative">
        <ClubKitSvg
          teamId={pick.team_id}
          isGk={pick.position === 'GK'}
          size={40}
          className="sm:h-[44px] sm:w-[44px]"
          title={`${pick.web_name} (${pick.team_name})`}
        />

        {(pick.is_captain || pick.is_vice_captain) && (
          <span
            aria-label={pick.is_captain ? 'Captain' : 'Vice-captain'}
            className={`absolute -right-1.5 -top-1 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-white text-[10px] font-black shadow-sm ${
              pick.is_captain
                ? 'bg-slate-950 text-amber-300'
                : 'bg-slate-700 text-white'
            }`}
          >
            {pick.is_captain ? 'C' : 'V'}
          </span>
        )}

        {pick.auto_subbed_out && (
          <span
            title="Auto-subbed off (0 minutes)"
            className="absolute -left-1.5 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white shadow-sm"
          >
            ↓
          </span>
        )}
      </div>

      {/* Nameplate */}
      <div className="-mt-1 w-full overflow-hidden rounded-lg border border-slate-900/20 bg-white/95 text-center shadow-sm dark:border-slate-700 dark:bg-slate-950/92">
        <div className="truncate bg-slate-900 px-1 py-0.5 text-[10px] font-extrabold leading-tight text-white dark:bg-slate-800">
          {pick.web_name}
        </div>
        <div className="flex items-center justify-center gap-1 px-1 py-0.5 font-mono text-[9.5px] font-bold leading-tight text-slate-900 sm:text-[10px] dark:text-slate-100">
          <span>{displayStat}</span>
        </div>
        <div className="border-t border-slate-200/80 bg-emerald-50/90 px-1 py-[1px] font-mono text-[9px] font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
          {fixtureText}
        </div>
      </div>
    </div>
  );
}

function BenchPlayerTile({
  pick,
  isScored,
}: {
  pick: FplModelTeamPick;
  isScored: boolean;
}) {
  const slotLabel = pick.position === 'GK' ? 'GK' : String(pick.bench_order ? pick.bench_order - 1 : '');
  const statLabel =
    isScored && pick.gw_points !== null
      ? `${pick.gw_points} pts`
      : `£${safeFixed(pick.current_price_m, 1)}m`;

  return (
    <div className="relative flex flex-col items-center rounded-xl border border-slate-200/90 bg-slate-50/90 px-1.5 py-2 text-center dark:border-slate-700/80 dark:bg-brand-black/65">
      <span className="mb-1 rounded bg-slate-200/90 px-1.5 py-0.5 font-mono text-[9px] font-black uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {slotLabel}
      </span>

      <div className="relative">
        <ClubKitSvg
          teamId={pick.team_id}
          isGk={pick.position === 'GK'}
          size={30}
          title={`${pick.web_name} (${pick.team_name})`}
        />
        {pick.auto_subbed_in && (
          <span
            title="Auto-subbed in"
            className="absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-[9px] font-black text-white shadow-sm"
          >
            ↑
          </span>
        )}
      </div>

      <div className="mt-1 w-full truncate text-[10px] font-extrabold text-slate-900 dark:text-white">
        {pick.web_name}
      </div>
      <div className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
        {statLabel}
      </div>
      <div className="font-mono text-[9px] font-semibold text-slate-500 dark:text-slate-400">
        {pick.next_opponent_tla} ({pick.next_is_home ? 'H' : 'A'})
      </div>
    </div>
  );
}

export function SplitPitchXiPanel({ modelTeam }: SplitPitchXiPanelProps) {
  const headerBlock = (
    <div className="border-b border-slate-200/80 pb-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="splitpitch-xi-heading"
          className="text-lg font-black tracking-tight text-slate-900 sm:text-xl dark:text-white"
        >
          SplitPitch <span className="text-brand-green-day dark:text-brand-green">XI</span>
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-green-day dark:bg-brand-green" />
          100% Algorithmic · Zero Human Input
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Think you can beat the data? Our autonomous £100m squad plays under official Fantasy
        Premier League rules every week.
      </p>
    </div>
  );

  if (modelTeam.status !== 'ready' || !modelTeam.activeWeek || modelTeam.picks.length === 0) {
    const title =
      modelTeam.status === 'pending_migration'
        ? 'Launching for the Next Gameweek'
        : modelTeam.status === 'empty'
        ? 'Autonomous Squad Pending Launch'
        : 'SplitPitch XI Temporarily Unavailable';
    const message =
      modelTeam.status === 'pending_migration'
        ? 'Our autonomous £100m squad is locked and ready to go live once the weekly team tables are activated.'
        : modelTeam.status === 'empty'
        ? 'No gameweek squad has been published yet. Check back after the next automated refresh.'
        : 'Unable to load the virtual squad right now. Please try again shortly.';

    return (
      <section
        aria-labelledby="splitpitch-xi-heading"
        className="flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30"
      >
        {headerBlock}

        {/* Styled empty pitch preview */}
        <div className="relative overflow-hidden rounded-2xl border border-emerald-700/30 bg-gradient-to-b from-emerald-600 via-emerald-700 to-emerald-800 px-5 py-12 text-center shadow-inner dark:border-emerald-500/25 dark:from-emerald-900 dark:via-emerald-950 dark:to-[#071f17]">
          {/* Subtle pitch markings */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-white/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25"
          />
          <div className="relative mx-auto max-w-sm rounded-2xl border border-white/20 bg-black/30 px-5 py-5 backdrop-blur-sm">
            <h3 className="text-sm font-black text-white">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-50/90">{message}</p>
          </div>
        </div>
      </section>
    );
  }

  const week = modelTeam.activeWeek;
  const isScored = week.status === 'scored';
  const starters = modelTeam.picks.filter((p) => p.is_starter);
  const bench = modelTeam.picks
    .filter((p) => !p.is_starter)
    .sort((a, b) => (a.bench_order ?? 9) - (b.bench_order ?? 9));

  const gks = starters.filter((p) => p.position === 'GK');
  const defs = starters.filter((p) => p.position === 'DEF');
  const mids = starters.filter((p) => p.position === 'MID');
  const fwds = starters.filter((p) => p.position === 'FWD');

  const avgDiff =
    week.cumulative_fpl_average > 0
      ? week.cumulative_points - week.cumulative_fpl_average
      : null;
  const avgDiffLabel =
    avgDiff === null ? '—' : avgDiff > 0 ? `+${avgDiff}` : String(avgDiff);
  const avgDiffClass =
    avgDiff === null
      ? 'text-slate-700 dark:text-slate-300'
      : avgDiff >= 0
      ? 'text-brand-green-day dark:text-brand-green'
      : 'text-rose-700 dark:text-rose-400';

  const isLaunchWeek = week.gw === week.launch_gw;

  return (
    <section
      aria-labelledby="splitpitch-xi-heading"
      className="flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30"
    >
      {headerBlock}

      {/* Stats Strip */}
      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Active GW
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-black text-slate-900 dark:text-white">
            GW {week.gw}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            GW Pts
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-black text-slate-900 dark:text-white">
            {isScored && week.gw_points !== null ? week.gw_points : 'Pending'}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Total Pts
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-black text-slate-900 dark:text-white">
            {week.cumulative_points}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            vs. FPL Avg
          </dt>
          <dd className={`mt-0.5 font-mono text-xs font-black ${avgDiffClass}`}>
            {avgDiffLabel}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Bank (ITB)
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-black text-slate-900 dark:text-white">
            £{safeFixed(week.bank_m, 1)}m
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
          <dt className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Free Trans.
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-black text-slate-900 dark:text-white">
            {week.free_transfers_after} FT
          </dd>
        </div>
      </dl>

      {/* 2D Visual Pitch */}
      <div
        aria-label={`SplitPitch XI ${week.formation} formation for Gameweek ${week.gw}`}
        className="relative overflow-hidden rounded-2xl border border-emerald-800/35 px-2 py-5 shadow-inner sm:px-4 sm:py-6 dark:border-emerald-500/25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(16,185,129,0.22) 0px, rgba(16,185,129,0.22) 48px, rgba(5,150,105,0.26) 48px, rgba(5,150,105,0.26) 96px), linear-gradient(180deg, #16794a 0%, #0f683f 50%, #0c5835 100%)',
        }}
      >
        {/* Top Penalty Box */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-14 w-44 -translate-x-1/2 rounded-b-lg border-x border-b border-white/30"
        />
        {/* Halfway Line & Circle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-white/30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30"
        />
        {/* Bottom Penalty Box */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 h-14 w-44 -translate-x-1/2 rounded-t-lg border-x border-t border-white/30"
        />

        {/* Formation & Status Corner Pill */}
        <div className="relative mb-3 flex items-center justify-between px-1">
          <span className="rounded-full bg-black/35 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-sm">
            {week.formation} · £{safeFixed(week.squad_cost_m, 1)}m
          </span>
          <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-100 backdrop-blur-sm">
            {isScored
              ? `Scored vs. Avg ${week.fpl_average_points ?? '—'}`
              : week.status === 'locked'
              ? 'In Play · Locked'
              : `Proj. ${safeFixed(week.projected_xi_pts, 1)} pts`}
          </span>
        </div>

        {/* Pitch Rows: GK -> DEF -> MID -> FWD */}
        <div className="relative z-10 flex flex-col gap-4 sm:gap-5">
          {[gks, defs, mids, fwds].map((row, rowIdx) => (
            <div
              key={rowIdx}
              className="flex flex-wrap items-center justify-center gap-2 sm:justify-evenly sm:gap-3"
            >
              {row.map((pick) => (
                <PlayerPitchToken key={pick.id} pick={pick} isScored={isScored} />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Bench Row */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Bench (Ordered Sub Priority)
          </span>
          <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Since GW {week.launch_gw}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {bench.map((pick) => (
            <BenchPlayerTile key={pick.id} pick={pick} isScored={isScored} />
          ))}
        </div>
      </div>

      {/* Model Notes & Transfer Pills */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/85 p-3.5 dark:border-slate-800 dark:bg-brand-black/60">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Model Notes
          </span>

          {modelTeam.transfers.length > 0 ? (
            modelTeam.transfers.map((tx) => (
              <span
                key={tx.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                  tx.is_hit
                    ? 'border-rose-700/25 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200'
                    : 'border-brand-green-day/25 bg-brand-green-day/10 text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green'
                }`}
              >
                <span>IN: {tx.in_web_name}</span>
                <span aria-hidden="true" className="opacity-60">·</span>
                <span>OUT: {tx.out_web_name}</span>
                {tx.is_hit && <span>(-4)</span>}
              </span>
            ))
          ) : (
            <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {isLaunchWeek
                ? `Inaugural £100m Launch Squad`
                : `No transfers — banking ${week.free_transfers_after} FT`}
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {week.rationale}
        </p>
      </div>
    </section>
  );
}
