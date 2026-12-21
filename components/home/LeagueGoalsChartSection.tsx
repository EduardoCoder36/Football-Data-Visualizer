'use client';

import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useTheme } from '@/components/theme/ThemeProvider';
import { LeagueGoalsPoint, LeagueGoalsSnapshotPayload } from '@/lib/queries/leagueGoals';

type ComparisonMode = 'last_season' | 'xg';

interface TooltipPayloadItem {
  payload?: LeagueGoalsPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  currentSeason: string;
  previousSeason: string;
  mode: ComparisonMode;
  isDark: boolean;
}

function LeagueGoalsTooltip({
  active,
  payload,
  currentSeason,
  previousSeason,
  mode,
  isDark,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const pt = payload[0].payload;
  const paceDiffStr =
    pt.paceDiff !== null && Number.isFinite(pt.paceDiff)
      ? `${pt.paceDiff >= 0 ? '+' : ''}${pt.paceDiff}`
      : '—';
  const xgDiffStr =
    pt.goalsMinusXg !== null && Number.isFinite(pt.goalsMinusXg)
      ? `${pt.goalsMinusXg >= 0 ? '+' : ''}${pt.goalsMinusXg.toFixed(1)}`
      : '—';

  return (
    <div
      className={`min-w-[205px] rounded-xl border px-3.5 py-2.5 text-xs shadow-lg ${
        isDark
          ? 'border-slate-700 bg-slate-950/95 text-slate-100'
          : 'border-slate-300 bg-white/95 text-slate-900'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between border-b border-slate-200/80 pb-1.5 dark:border-slate-800">
        <span className="font-bold">Matchweek {pt.gw}</span>
        <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          {pt.gwMatches} {pt.gwMatches === 1 ? 'match' : 'matches'}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
            <span>{currentSeason}</span>
          </span>
          <span className="font-mono font-bold">
            {pt.cumGoals}{' '}
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              (+{pt.gwGoals})
            </span>
          </span>
        </div>

        {mode === 'last_season' && pt.prevCumGoals !== null && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-brand-cyan-day dark:bg-brand-cyan" />
                <span>{previousSeason}</span>
              </span>
              <span className="font-mono font-bold">
                {pt.prevCumGoals}{' '}
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  (+{pt.prevGwGoals ?? 0})
                </span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-200/70 pt-1 text-[11px] dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Pace difference</span>
              <span
                className={`font-mono font-bold ${
                  pt.paceDiff !== null && pt.paceDiff > 0
                    ? 'text-brand-green-day dark:text-brand-green'
                    : pt.paceDiff !== null && pt.paceDiff < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {paceDiffStr} goals
              </span>
            </div>
          </>
        )}

        {mode === 'xg' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-amber-600 dark:bg-amber-400" />
                <span>Expected Goals (xG)</span>
              </span>
              <span className="font-mono font-bold">
                {pt.cumXg !== null && Number.isFinite(pt.cumXg) ? pt.cumXg.toFixed(1) : '—'}
                {pt.gwXg !== null && Number.isFinite(pt.gwXg) && (
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {' '}
                    (+{pt.gwXg.toFixed(1)})
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-200/70 pt-1 text-[11px] dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Goals minus xG</span>
              <span
                className={`font-mono font-bold ${
                  pt.goalsMinusXg !== null && pt.goalsMinusXg > 0
                    ? 'text-brand-green-day dark:text-brand-green'
                    : pt.goalsMinusXg !== null && pt.goalsMinusXg < 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {xgDiffStr}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export interface LeagueGoalsChartSectionProps {
  data: LeagueGoalsSnapshotPayload;
}

export function LeagueGoalsChartSection({ data }: LeagueGoalsChartSectionProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [mode, setMode] = useState<ComparisonMode>('last_season');

  const hasXg = data.totalXg !== null && Number.isFinite(data.totalXg);
  const effectiveMode: ComparisonMode = mode === 'xg' && !hasXg ? 'last_season' : mode;

  const primaryColor = isDark ? '#00C853' : '#007F35';
  const lastSeasonColor = isDark ? '#00D2FC' : '#0369A1';
  const xgColor = isDark ? '#F59E0B' : '#B45309';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#475569';

  const { xTicks, yDomainMax } = useMemo(() => {
    const ticks: number[] = [];
    for (let gw = 1; gw <= data.latestGw; gw += 1) {
      ticks.push(gw);
    }

    let maxVal = 50;
    for (const pt of data.points) {
      if (Number.isFinite(pt.cumGoals)) maxVal = Math.max(maxVal, pt.cumGoals);
      if (effectiveMode === 'last_season' && pt.prevCumGoals !== null && Number.isFinite(pt.prevCumGoals)) {
        maxVal = Math.max(maxVal, pt.prevCumGoals);
      }
      if (effectiveMode === 'xg' && pt.cumXg !== null && Number.isFinite(pt.cumXg)) {
        maxVal = Math.max(maxVal, pt.cumXg);
      }
    }
    const roundedMax = Math.ceil((maxVal * 1.08) / 50) * 50;
    return { xTicks: ticks, yDomainMax: roundedMax };
  }, [data.latestGw, data.points, effectiveMode]);

  const paceLabel =
    data.paceDiff !== null && Number.isFinite(data.paceDiff)
      ? `${data.paceDiff >= 0 ? '+' : ''}${data.paceDiff}`
      : '—';
  const xgDiffLabel =
    data.goalsMinusXg !== null && Number.isFinite(data.goalsMinusXg)
      ? `${data.goalsMinusXg >= 0 ? '+' : ''}${data.goalsMinusXg.toFixed(1)}`
      : '—';

  return (
    <section
      aria-labelledby="league-goals-heading"
      className="mt-8 rounded-2xl border border-slate-300/80 bg-white/95 p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-7 dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      {/* Header & Comparison Toggle */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-green-day dark:text-brand-green">
            Live Premier League Pace • {data.currentSeason}
          </p>
          <h2
            id="league-goals-heading"
            className="mt-0.5 text-xl font-black tracking-tight text-slate-900 sm:text-2xl dark:text-white"
          >
            Premier League Cumulative Goals
          </h2>
          {data.status === 'ready' ? (
            <p className="mt-1 text-xs text-slate-600 sm:text-sm dark:text-slate-400">
              All 20 clubs combined through Matchweek {data.latestGw} ({data.totalMatches}{' '}
              finished matches
              {data.latestGwMatches > 0 && data.latestGwMatches < 10
                ? ` · MW ${data.latestGw}: ${data.latestGwMatches}/10 finished`
                : ''}
              ).
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-600 sm:text-sm dark:text-slate-400">
              Season-wide cumulative goal pace measured against last season and Expected Goals (xG).
            </p>
          )}
        </div>

        {/* Comparison Pill Toggle */}
        <div
          role="group"
          aria-label="Goals comparison mode"
          className="inline-flex w-fit items-center rounded-xl border border-slate-300/80 bg-slate-100/90 p-1 dark:border-slate-700/80 dark:bg-brand-black/80"
        >
          <button
            type="button"
            onClick={() => setMode('last_season')}
            aria-pressed={effectiveMode === 'last_season'}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day ${
              effectiveMode === 'last_season'
                ? 'bg-white text-slate-950 shadow-sm dark:bg-brand-stadium dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            vs Last Season
          </button>
          <button
            type="button"
            disabled={!hasXg}
            onClick={() => setMode('xg')}
            aria-pressed={effectiveMode === 'xg'}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day disabled:cursor-not-allowed disabled:opacity-50 ${
              effectiveMode === 'xg'
                ? 'bg-white text-slate-950 shadow-sm dark:bg-brand-stadium dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            vs Expected Goals (xG)
          </button>
        </div>
      </div>

      {data.status !== 'ready' || data.points.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300/90 bg-slate-50/75 p-8 text-center text-sm text-slate-600 dark:border-slate-700/80 dark:bg-brand-black/55 dark:text-slate-400">
          {data.errorMessage
            ? 'Live league goal totals are temporarily unavailable. Please check back shortly.'
            : 'No completed matches are available yet for the current season.'}
        </div>
      ) : (
        <>
          {/* 4-KPI Headline Strip */}
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/85 px-4 py-3 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Goals ({data.currentSeason.slice(0, 4)}/{data.currentSeason.slice(-2)})
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                {data.totalGoals}
              </dd>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Through MW {data.latestGw}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/85 px-4 py-3 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pace vs. Last Season
              </dt>
              <dd
                className={`mt-1 font-mono text-2xl font-black tracking-tight ${
                  data.paceDiff !== null && data.paceDiff > 0
                    ? 'text-brand-green-day dark:text-brand-green'
                    : data.paceDiff !== null && data.paceDiff < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {paceLabel}
              </dd>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {data.prevTotalGoals !== null
                  ? `vs ${data.prevTotalGoals} in ${data.previousSeason.slice(0, 4)}/${data.previousSeason.slice(-2)}`
                  : 'Last season unavailable'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/85 px-4 py-3 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Goals per Match
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                {data.goalsPerMatch.toFixed(2)}
              </dd>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {data.prevGoalsPerMatch !== null
                  ? `vs ${data.prevGoalsPerMatch.toFixed(2)} last season`
                  : `${data.totalMatches} matches played`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/85 px-4 py-3 dark:border-slate-800 dark:bg-brand-black/65">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                vs. Expected Goals
              </dt>
              <dd
                className={`mt-1 font-mono text-2xl font-black tracking-tight ${
                  data.goalsMinusXg !== null && data.goalsMinusXg > 0
                    ? 'text-brand-green-day dark:text-brand-green'
                    : data.goalsMinusXg !== null && data.goalsMinusXg < 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {xgDiffLabel}
              </dd>
              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {data.totalXg !== null
                  ? `${data.totalXg.toFixed(1)} Expected Goals (xG)`
                  : 'xG pending'}
              </p>
            </div>
          </dl>

          {/* Partial xG coverage notice when applicable */}
          {effectiveMode === 'xg' && data.isXgPartial && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300/80 bg-amber-50/90 px-3 py-1.5 text-xs font-medium text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200">
              <span>
                Expected Goals (xG) covers {data.totalMatchesWithXg}/{data.totalMatches} finished
                matches so far.
              </span>
            </div>
          )}

          {/* Recharts Cumulative Curve */}
          <div className="mt-5 h-[290px] w-full sm:h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.points}
                margin={{ top: 12, right: 20, left: 4, bottom: 8 }}
              >
                <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  type="number"
                  dataKey="gw"
                  domain={[1, data.latestGw + 1]}
                  ticks={xTicks}
                  allowDecimals={false}
                  tickFormatter={(v) => `GW${v}`}
                  tick={{ fill: tickColor, fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={18}
                  padding={{ left: 10, right: 16 }}
                />
                <YAxis
                  domain={[0, yDomainMax]}
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  cursor={{ stroke: isDark ? '#475569' : '#94A3B8', strokeDasharray: '4 4' }}
                  content={
                    <LeagueGoalsTooltip
                      currentSeason={data.currentSeason}
                      previousSeason={data.previousSeason}
                      mode={effectiveMode}
                      isDark={isDark}
                    />
                  }
                />
                <Line
                  type="monotone"
                  dataKey="cumGoals"
                  name={`${data.currentSeason} Goals`}
                  stroke={primaryColor}
                  strokeWidth={3}
                  dot={{ r: 3, fill: primaryColor, strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: primaryColor, stroke: isDark ? '#0D1117' : '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                {effectiveMode === 'last_season' ? (
                  <Line
                    type="monotone"
                    dataKey="prevCumGoals"
                    name={`${data.previousSeason} Goals`}
                    stroke={lastSeasonColor}
                    strokeWidth={2.25}
                    strokeDasharray="6 4"
                    dot={false}
                    activeDot={{ r: 4.5, fill: lastSeasonColor, stroke: isDark ? '#0D1117' : '#FFFFFF', strokeWidth: 2 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ) : (
                  <Line
                    type="monotone"
                    dataKey="cumXg"
                    name="Expected Goals (xG)"
                    stroke={xgColor}
                    strokeWidth={2.25}
                    strokeDasharray="6 4"
                    dot={false}
                    activeDot={{ r: 4.5, fill: xgColor, stroke: isDark ? '#0D1117' : '#FFFFFF', strokeWidth: 2 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Inline Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 text-xs font-medium text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-5 rounded-full bg-brand-green-day dark:bg-brand-green" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  This Season ({data.currentSeason})
                </span>
              </span>
              {effectiveMode === 'last_season' ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-5 border-t-2 border-dashed border-brand-cyan-day dark:border-brand-cyan" />
                  <span>Last Season ({data.previousSeason})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <span className="w-5 border-t-2 border-dashed border-amber-700 dark:border-amber-400" />
                  <span>Expected Goals (xG)</span>
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Hover any matchweek for exact totals
            </span>
          </div>
        </>
      )}
    </section>
  );
}

export default LeagueGoalsChartSection;
