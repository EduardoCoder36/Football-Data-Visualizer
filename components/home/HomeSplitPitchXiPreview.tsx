import React from 'react';
import Link from 'next/link';
import { ClubKitSvg } from '@/components/fpl/ClubKitSvg';
import { FplModelTeamPayload, FplModelTeamPick } from '@/lib/queries/fplModelTeam';
import { safeFixed } from '@/lib/queries/fplRecommendations';
import { resolveCanonicalTla } from '@/components/analytics/GenericTeamCrest';

function CompactPitchToken({
  pick,
  isScored,
}: {
  pick: FplModelTeamPick;
  isScored: boolean;
}) {
  const oppTla = resolveCanonicalTla({ name: '', tla: pick.next_opponent_tla });
  const statText =
    isScored && pick.applied_points !== null
      ? `${pick.applied_points}p`
      : `£${safeFixed(pick.current_price_m, 1)}m`;

  return (
    <div className="relative flex w-[62px] flex-col items-center sm:w-[82px]">
      <div className="relative">
        <ClubKitSvg
          teamId={pick.team_id}
          isGk={pick.position === 'GK'}
          size={28}
          className="sm:h-[34px] sm:w-[34px]"
          title={`${pick.web_name} (${pick.team_name})`}
        />
        {(pick.is_captain || pick.is_vice_captain) && (
          <span
            aria-label={pick.is_captain ? 'Captain' : 'Vice-captain'}
            className={`absolute -right-1.5 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-white text-[9px] font-black shadow-sm ${
              pick.is_captain ? 'bg-slate-950 text-amber-300' : 'bg-slate-700 text-white'
            }`}
          >
            {pick.is_captain ? 'C' : 'V'}
          </span>
        )}
      </div>

      <div className="-mt-0.5 w-full overflow-hidden rounded-md border border-slate-900/20 bg-white/95 text-center shadow-sm dark:border-slate-700 dark:bg-slate-950/95">
        <div className="truncate bg-slate-900 px-0.5 py-[1px] text-[8.5px] font-extrabold leading-tight text-white sm:px-1 sm:text-[9.5px] dark:bg-slate-800">
          {pick.web_name}
        </div>
        <div className="whitespace-nowrap px-0.5 py-[1px] font-mono text-[8px] font-bold leading-tight text-slate-900 sm:text-[9px] dark:text-slate-100">
          {statText} <span className="text-slate-500 dark:text-slate-400">·</span> {oppTla}
        </div>
      </div>
    </div>
  );
}

export interface HomeSplitPitchXiPreviewProps {
  modelTeam: FplModelTeamPayload;
}

export function HomeSplitPitchXiPreview({ modelTeam }: HomeSplitPitchXiPreviewProps) {
  if (modelTeam.status !== 'ready' || !modelTeam.activeWeek || modelTeam.picks.length === 0) {
    return (
      <section
        aria-labelledby="home-xi-heading"
        className="mt-8 rounded-2xl border border-slate-300/80 bg-white/95 p-5 shadow-sm dark:border-slate-800/90 dark:bg-brand-stadium/85"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="home-xi-heading"
              className="text-xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              SplitPitch <span className="text-brand-green-day dark:text-brand-green">XI</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Our autonomous £100m squad preview will appear here once published.
            </p>
          </div>
          <Link
            href="/fpl-recommendations"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-green-day px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#00692B] dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666]"
          >
            <span>Open Full Squad &amp; Bench</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    );
  }

  const week = modelTeam.activeWeek;
  const isScored = week.status === 'scored';
  const starters = modelTeam.picks.filter((p) => p.is_starter);
  const gks = starters.filter((p) => p.position === 'GK');
  const defs = starters.filter((p) => p.position === 'DEF');
  const mids = starters.filter((p) => p.position === 'MID');
  const fwds = starters.filter((p) => p.position === 'FWD');

  const captain = modelTeam.picks.find((p) => p.is_captain);
  const vice = modelTeam.picks.find((p) => p.is_vice_captain);

  const avgDiff =
    week.cumulative_fpl_average > 0
      ? week.cumulative_points - week.cumulative_fpl_average
      : null;

  return (
    <section
      aria-labelledby="home-xi-heading"
      className="mt-8 overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-6 dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        {/* Left Summary Column */}
        <div className="lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green">
              Active GW {week.gw}
            </span>
            <span className="rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {week.formation} · £{safeFixed(week.squad_cost_m, 1)}m
            </span>
          </div>

          <h2
            id="home-xi-heading"
            className="mt-3 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
          >
            SplitPitch <span className="text-brand-green-day dark:text-brand-green">XI</span>
          </h2>

          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            Our autonomous £100m Fantasy Premier League squad managed every gameweek under official
            rules — zero human overrides, full weekly transparency.
          </p>

          {/* Compact Key Metrics */}
          <dl className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2.5 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Captaincy
              </dt>
              <dd className="mt-1 text-xs font-extrabold text-slate-900 dark:text-white">
                {captain ? `${captain.web_name} (C)` : 'TBD'}
              </dd>
              <p className="mt-0.5 text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
                {vice ? `VC: ${vice.web_name}` : 'Vice TBD'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2.5 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {isScored ? 'Running Score' : `GW ${week.gw} Outlook`}
              </dt>
              <dd className="mt-1 font-mono text-sm font-black text-slate-900 dark:text-white">
                {isScored
                  ? `${week.cumulative_points} pts`
                  : `${safeFixed(week.projected_xi_pts, 1)} proj. pts`}
              </dd>
              <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600 dark:text-slate-400">
                {avgDiff !== null
                  ? `${avgDiff >= 0 ? '+' : ''}${avgDiff} vs FPL Avg`
                  : `In the bank: £${safeFixed(week.bank_m, 1)}m`}
              </p>
            </div>
          </dl>

          <div className="mt-5">
            <Link
              href="/fpl-recommendations"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-brand-green-day/20 transition-colors hover:bg-[#00692B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day focus-visible:ring-offset-2 dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666] dark:focus-visible:ring-brand-green dark:focus-visible:ring-offset-brand-black"
            >
              <span>Open Full Squad &amp; Bench</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {/* Right Compact 2D Pitch Column */}
        <div className="lg:col-span-7">
          <div
            aria-label={`SplitPitch XI starting lineup (${week.formation}) for Gameweek ${week.gw}`}
            className="relative overflow-hidden rounded-2xl border border-emerald-800/35 px-1.5 py-4 shadow-inner sm:px-3 sm:py-5 dark:border-emerald-500/25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(180deg, rgba(16,185,129,0.2) 0px, rgba(16,185,129,0.2) 38px, rgba(5,150,105,0.25) 38px, rgba(5,150,105,0.25) 76px), linear-gradient(180deg, #16794a 0%, #0f683f 50%, #0c5835 100%)',
            }}
          >
            {/* Pitch Markings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-white/25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-10 w-36 -translate-x-1/2 rounded-b-lg border-x border-b border-white/25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-1/2 h-10 w-36 -translate-x-1/2 rounded-t-lg border-x border-t border-white/25"
            />

            <div className="relative z-10 flex flex-col gap-3 sm:gap-3.5">
              {[gks, defs, mids, fwds].map((row, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-evenly sm:gap-2"
                >
                  {row.map((pick) => (
                    <CompactPitchToken key={pick.id} pick={pick} isScored={isScored} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HomeSplitPitchXiPreview;
