'use client';

import React, { useMemo } from 'react';
import {
  FplModelTeamPayload,
  FplModelTeamWeek,
} from '@/lib/queries/fplModelTeam';

export interface SplitPitchTrackerCardProps {
  modelTeam: FplModelTeamPayload;
  fallbackGw?: number | null;
  className?: string;
}

const BOT_RULES: Array<{
  step: string;
  title: string;
  body: string;
}> = [
  {
    step: '01',
    title: 'Real FPL rules',
    body: '£100m budget, 15-man squad, max 3 players per club, and official auto-subs.',
  },
  {
    step: '02',
    title: 'Zero human input',
    body: 'Starting XI, bench order, and captaincy are chosen purely by the data.',
  },
  {
    step: '03',
    title: 'Disciplined transfers',
    body: 'Banks up to 5 free transfers and only moves when upcoming form and fixtures justify it.',
  },
  {
    step: '04',
    title: 'Locked before kickoff',
    body: "Every gameweek's squad is frozen at the deadline—no hindsight edits.",
  },
];

function formatSignedDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  return String(diff);
}

function getDiffTextClass(diff: number): string {
  if (diff >= 0) {
    return 'text-brand-green-day dark:text-brand-green';
  }
  return 'text-rose-700 dark:text-rose-400';
}

function getDiffBadgeClass(diff: number): string {
  if (diff > 0) {
    return 'border-brand-green-day/25 bg-brand-green-day/10 text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green';
  }
  if (diff < 0) {
    return 'border-rose-700/25 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200';
  }
  return 'border-slate-300/80 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function HeadToHeadMiniChart({ weeks }: { weeks: FplModelTeamWeek[] }) {
  const chartWeeks = weeks.slice(-8);
  const maxScore = Math.max(
    10,
    ...chartWeeks.flatMap((w) => [w.gw_points ?? 0, w.fpl_average_points ?? 0])
  );
  // Add small headroom above tallest bar for value labels
  const scaleMax = Math.ceil(maxScore / 10) * 10;

  const svgHeight = 148;
  const chartTop = 22;
  const chartBottom = 118;
  const usableHeight = chartBottom - chartTop;
  const slotWidth = 52;
  const paddingX = 12;
  const svgWidth = Math.max(300, paddingX * 2 + chartWeeks.length * slotWidth);
  const barWidth = 15;
  const barGap = 4;
  const pairWidth = barWidth * 2 + barGap;
  const startOffset =
    chartWeeks.length * slotWidth < svgWidth - paddingX * 2
      ? (svgWidth - chartWeeks.length * slotWidth) / 2
      : paddingX;

  const summary = chartWeeks
    .map(
      (w) =>
        `GW ${w.gw}: SplitPitch XI ${w.gw_points ?? 0} vs FPL Avg ${w.fpl_average_points ?? 0}`
    )
    .join('; ');

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3 dark:border-slate-800 dark:bg-brand-black/55">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Weekly Score Comparison
        </span>
        <div className="flex items-center gap-3 text-[10px] font-bold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-sm bg-brand-green-day dark:bg-brand-green"
            />
            SplitPitch XI
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-sm bg-slate-400 dark:bg-slate-500"
            />
            FPL Avg
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={`Weekly points chart comparing SplitPitch XI and FPL Average. ${summary}`}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-auto w-full min-w-[260px]"
        >
          {/* Baseline */}
          <line
            x1={paddingX / 2}
            x2={svgWidth - paddingX / 2}
            y1={chartBottom}
            y2={chartBottom}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />
          {/* Midpoint guideline */}
          <line
            x1={paddingX / 2}
            x2={svgWidth - paddingX / 2}
            y1={chartTop + usableHeight / 2}
            y2={chartTop + usableHeight / 2}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {chartWeeks.map((w, idx) => {
            const spPts = Math.max(0, w.gw_points ?? 0);
            const avgPts = Math.max(0, w.fpl_average_points ?? 0);
            const spHeight = Math.max(2, (spPts / scaleMax) * usableHeight);
            const avgHeight = Math.max(2, (avgPts / scaleMax) * usableHeight);

            const groupX = startOffset + idx * slotWidth;
            const pairX = groupX + (slotWidth - pairWidth) / 2;
            const spY = chartBottom - spHeight;
            const avgY = chartBottom - avgHeight;

            return (
              <g key={w.id}>
                {/* SplitPitch XI bar */}
                <rect
                  x={pairX}
                  y={spY}
                  width={barWidth}
                  height={spHeight}
                  rx={3}
                  className="fill-brand-green-day dark:fill-brand-green"
                />
                <text
                  x={pairX + barWidth / 2}
                  y={spY - 5}
                  textAnchor="middle"
                  className="fill-slate-900 font-mono text-[9px] font-bold dark:fill-white"
                >
                  {spPts}
                </text>

                {/* FPL Avg bar */}
                <rect
                  x={pairX + barWidth + barGap}
                  y={avgY}
                  width={barWidth}
                  height={avgHeight}
                  rx={3}
                  className="fill-slate-400 dark:fill-slate-500"
                />
                <text
                  x={pairX + barWidth + barGap + barWidth / 2}
                  y={avgY - 5}
                  textAnchor="middle"
                  className="fill-slate-600 font-mono text-[9px] font-semibold dark:fill-slate-400"
                >
                  {avgPts}
                </text>

                {/* GW label */}
                <text
                  x={groupX + slotWidth / 2}
                  y={chartBottom + 16}
                  textAnchor="middle"
                  className="fill-slate-600 font-mono text-[9.5px] font-bold dark:fill-slate-400"
                >
                  GW {w.gw}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function SplitPitchTrackerCard({
  modelTeam,
  fallbackGw = null,
  className = '',
}: SplitPitchTrackerCardProps) {
  const orderedWeeks = useMemo(
    () => [...modelTeam.weeks].sort((a, b) => a.gw - b.gw),
    [modelTeam.weeks]
  );

  const scoredWeeks = useMemo(
    () => orderedWeeks.filter((w) => w.status === 'scored' && w.gw_points !== null),
    [orderedWeeks]
  );

  const recentScoredRows = useMemo(
    () => [...scoredWeeks].reverse().slice(0, 5),
    [scoredWeeks]
  );

  const activeWeek = modelTeam.activeWeek;
  const displayGw = activeWeek?.gw ?? fallbackGw ?? null;
  const hasScoredWeeks = scoredWeeks.length > 0;
  const latestScored = hasScoredWeeks ? scoredWeeks[scoredWeeks.length - 1] : null;

  const totalSplitPitch = latestScored?.cumulative_points ?? 0;
  const totalFplAvg = latestScored?.cumulative_fpl_average ?? 0;
  const totalDiff = totalSplitPitch - totalFplAvg;

  const statusPillLabel = hasScoredWeeks
    ? `${scoredWeeks.length} ${scoredWeeks.length === 1 ? 'GW' : 'GWs'} Scored`
    : displayGw !== null
    ? `Launch · GW ${displayGw}`
    : 'Pre-Kickoff';

  const pendingRowLabel =
    activeWeek?.status === 'locked'
      ? `GW ${activeWeek.gw} · In play`
      : `GW ${displayGw ?? 17} · Pending kickoff`;

  const pendingRowBadge =
    activeWeek?.status === 'locked' ? 'Live GW' : 'Launch Week';

  return (
    <section
      aria-labelledby="season-tracker-heading"
      className={`flex flex-col gap-5 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30 ${className}`}
    >
      {/* Top Half — Season Tracker */}
      <div className="space-y-4">
        <div className="border-b border-slate-200/80 pb-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="season-tracker-heading"
                className="text-lg font-black tracking-tight text-slate-900 sm:text-xl dark:text-white"
              >
                Season Tracker
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                SplitPitch XI vs. FPL Average
              </p>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300/80 bg-slate-100/90 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {!hasScoredWeeks && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-brand-green-day dark:bg-brand-green"
                />
              )}
              {statusPillLabel}
            </span>
          </div>
        </div>

        {!hasScoredWeeks ? (
          <div className="space-y-3">
            {/* Launch State Head-to-Head Scoreboard */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-brand-green-day/25 bg-brand-green-day/[0.06] px-3.5 py-3 text-center dark:border-brand-green/30 dark:bg-brand-green/10">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-brand-green-day dark:text-brand-green">
                  SplitPitch XI
                </div>
                <div className="mt-1 font-mono text-2xl font-black leading-none text-slate-900 tabular-nums dark:text-white">
                  0
                  <span className="ml-1 text-xs font-bold text-slate-600 dark:text-slate-400">
                    pts
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-3 text-center dark:border-slate-800 dark:bg-brand-black/60">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  FPL Avg
                </div>
                <div className="mt-1 font-mono text-2xl font-black leading-none text-slate-900 tabular-nums dark:text-white">
                  0
                  <span className="ml-1 text-xs font-bold text-slate-600 dark:text-slate-400">
                    pts
                  </span>
                </div>
              </div>
            </div>

            {/* Pending Kickoff Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/85 px-3 py-2.5 dark:border-slate-800 dark:bg-brand-black/60">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400"
                />
                <span>{pendingRowLabel}</span>
              </div>
              <span className="rounded-full border border-slate-300/80 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {pendingRowBadge}
              </span>
            </div>

            {/* 1-Line Explainer */}
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Weekly scores and the running comparison against the FPL average will update
              automatically after each gameweek finishes.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Scored State Cumulative Summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-brand-green-day/25 bg-brand-green-day/[0.06] px-2.5 py-2 text-center dark:border-brand-green/30 dark:bg-brand-green/10">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-brand-green-day dark:text-brand-green">
                  SplitPitch XI
                </div>
                <div className="mt-0.5 font-mono text-lg font-black text-slate-900 tabular-nums dark:text-white">
                  {totalSplitPitch}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  FPL Avg
                </div>
                <div className="mt-0.5 font-mono text-lg font-black text-slate-900 tabular-nums dark:text-white">
                  {totalFplAvg}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-2.5 py-2 text-center dark:border-slate-800 dark:bg-brand-black/60">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  +/- Diff
                </div>
                <div
                  className={`mt-0.5 font-mono text-lg font-black tabular-nums ${getDiffTextClass(
                    totalDiff
                  )}`}
                >
                  {formatSignedDiff(totalDiff)}
                </div>
              </div>
            </div>

            {/* Compact Head-to-Head SVG Bars */}
            <HeadToHeadMiniChart weeks={scoredWeeks} />

            {/* Recent GW Breakdown Table */}
            <div
              role="region"
              aria-label="Recent gameweek score breakdown"
              tabIndex={0}
              className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800"
            >
              <table className="w-full min-w-[260px] text-left text-xs">
                <thead className="bg-slate-100/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:bg-slate-900/90 dark:text-slate-400">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      GW
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      SplitPitch
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      FPL Avg
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      +/- Diff
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 bg-white/70 font-mono tabular-nums dark:divide-slate-800/80 dark:bg-brand-black/40">
                  {recentScoredRows.map((w) => {
                    const sp = w.gw_points ?? 0;
                    const avg = w.fpl_average_points ?? 0;
                    const diff = sp - avg;
                    return (
                      <tr key={w.id}>
                        <th
                          scope="row"
                          className="px-3 py-2 font-sans text-xs font-bold text-slate-900 dark:text-white"
                        >
                          GW {w.gw}
                        </th>
                        <td className="px-3 py-2 text-right font-bold text-slate-900 dark:text-white">
                          {sp}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-600 dark:text-slate-400">
                          {w.fpl_average_points !== null ? avg : '—'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {w.fpl_average_points !== null ? (
                            <span
                              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${getDiffBadgeClass(
                                diff
                              )}`}
                            >
                              {formatSignedDiff(diff)}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Half — How the Bot Plays */}
      <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
            How the Bot Plays
          </h3>
          <span className="rounded-full border border-slate-300/80 bg-slate-100/90 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Official FPL Rules
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {BOT_RULES.map((rule) => (
            <div
              key={rule.step}
              className="rounded-xl border border-slate-200/80 bg-slate-50/85 p-3 dark:border-slate-800 dark:bg-brand-black/60"
            >
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-green-day/10 font-mono text-[10px] font-black text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green">
                  {rule.step}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold leading-tight text-slate-900 dark:text-white">
                    {rule.title}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {rule.body}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
