'use client';

import React from 'react';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface PostMatchCardProps {
  match: MatchTelemetryData;
}

interface StatRowConfig {
  label: string;
  homeVal: number | null;
  awayVal: number | null;
  digits?: number;
}

function formatKickoff(iso: string): string {
  if (!iso) return 'TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtStat(val: number | null, digits = 0): string {
  if (val === null || Number.isNaN(val)) return '—';
  return digits === 0 ? String(Math.round(val)) : val.toFixed(digits);
}

export const PostMatchCard: React.FC<PostMatchCardProps> = ({ match }) => {
  const hRaw = match.home.rawStats;
  const aRaw = match.away.rawStats;

  const statRows: StatRowConfig[] = [
    {
      label: 'Expected Goals (xG)',
      homeVal: hRaw?.expected_goals ?? null,
      awayVal: aRaw?.expected_goals ?? null,
      digits: 2,
    },
    {
      label: 'Shots',
      homeVal: hRaw?.shots_total ?? null,
      awayVal: aRaw?.shots_total ?? null,
    },
    {
      label: 'Shots on Target',
      homeVal: hRaw?.shots_on_target ?? null,
      awayVal: aRaw?.shots_on_target ?? null,
    },
    {
      label: 'Goalkeeper Saves',
      homeVal: hRaw?.goalkeeper_saves ?? null,
      awayVal: aRaw?.goalkeeper_saves ?? null,
    },
    {
      label: 'Corners',
      homeVal: hRaw?.corners ?? null,
      awayVal: aRaw?.corners ?? null,
    },
    {
      label: 'Fouls',
      homeVal: hRaw?.fouls ?? null,
      awayVal: aRaw?.fouls ?? null,
    },
    {
      label: 'Yellow Cards',
      homeVal: hRaw?.yellow_cards ?? null,
      awayVal: aRaw?.yellow_cards ?? null,
    },
    {
      label: 'Red Cards',
      homeVal: hRaw?.red_cards ?? null,
      awayVal: aRaw?.red_cards ?? null,
    },
  ];

  const populatedCount = statRows.filter(
    (r) => r.homeVal !== null || r.awayVal !== null
  ).length;
  const hasAnyStats = populatedCount > 0;
  const isPartial = hasAnyStats && populatedCount < statRows.length;

  const hasScore = match.home_score !== null && match.away_score !== null;
  const htDisplay =
    match.half_time_home_score !== null && match.half_time_away_score !== null
      ? `HT ${match.half_time_home_score} – ${match.half_time_away_score}`
      : null;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
      {/* Header / Final Scoreline */}
      <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-4 sm:px-6 dark:border-slate-800 dark:bg-brand-stadium/70">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300">
              Full Time
            </span>
            <span className="font-semibold text-slate-600 dark:text-slate-400">
              Matchweek {match.matchday}
            </span>
          </div>
          <span className="text-slate-600 dark:text-slate-400">
            {formatKickoff(match.kickoff)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 sm:gap-6">
          {/* Home Team */}
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-right sm:gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-slate-900 sm:text-base dark:text-white">
                {match.home.team.name}
              </div>
              <div className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                Home
                {hRaw?.expected_goals !== null && hRaw?.expected_goals !== undefined
                  ? ` · ${hRaw.expected_goals.toFixed(2)} xG`
                  : ''}
              </div>
            </div>
            <GenericTeamCrest
              team={{
                id: match.home.team.id,
                name: match.home.team.name,
                tla: match.home.team.tla,
              }}
              size={36}
            />
          </div>

          {/* Scoreline */}
          <div className="flex shrink-0 flex-col items-center">
            <div className="rounded-xl border border-slate-300/90 bg-white px-4 py-1.5 font-mono text-xl font-black tabular-nums text-slate-900 shadow-sm sm:text-2xl dark:border-slate-700 dark:bg-brand-black dark:text-white dark:shadow-none">
              {hasScore ? `${match.home_score} – ${match.away_score}` : '—'}
            </div>
            {htDisplay && (
              <span className="mt-1 font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {htDisplay}
              </span>
            )}
          </div>

          {/* Away Team */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <GenericTeamCrest
              team={{
                id: match.away.team.id,
                name: match.away.team.name,
                tla: match.away.team.tla,
              }}
              size={36}
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-slate-900 sm:text-base dark:text-white">
                {match.away.team.name}
              </div>
              <div className="font-mono text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                Away
                {aRaw?.expected_goals !== null && aRaw?.expected_goals !== undefined
                  ? ` · ${aRaw.expected_goals.toFixed(2)} xG`
                  : ''}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Match Stats Body */}
      <div className="p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Post-Match Stats
          </h4>
          {isPartial && (
            <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
              Some detailed stats pending
            </span>
          )}
        </div>

        {!hasAnyStats ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center dark:border-slate-700 dark:bg-brand-stadium/30">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Detailed match stats are not available yet for this fixture.
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Verified shots, saves, corners, fouls, cards, and xG appear here once published.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {statRows.map((row) => {
              const digits = row.digits ?? 0;
              const hVal = row.homeVal;
              const aVal = row.awayVal;
              const bothPresent = hVal !== null && aVal !== null;
              const total = bothPresent ? hVal + aVal : 0;
              const homePct =
                bothPresent && total > 0 ? Math.round((hVal / total) * 100) : 50;
              const awayPct = bothPresent && total > 0 ? 100 - homePct : 50;

              return (
                <div key={row.label} className="space-y-1">
                  <div className="grid grid-cols-3 items-center text-xs">
                    <span className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-400">
                      {fmtStat(hVal, digits)}
                    </span>
                    <span className="text-center font-medium text-slate-700 dark:text-slate-300">
                      {row.label}
                    </span>
                    <span className="text-right font-mono font-bold tabular-nums text-orange-700 dark:text-orange-400">
                      {fmtStat(aVal, digits)}
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800/90">
                    {bothPresent && total > 0 ? (
                      <>
                        <div
                          className="h-full bg-sky-600 transition-all dark:bg-sky-400"
                          style={{ width: `${homePct}%` }}
                        />
                        <div
                          className="h-full bg-orange-600 transition-all dark:bg-orange-400"
                          style={{ width: `${awayPct}%` }}
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
};

export default PostMatchCard;
