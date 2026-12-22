'use client';

import React, { useMemo } from 'react';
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
import {
  LeagueShotQualityPayload,
  LeagueShotQualityPoint,
} from '@/lib/queries/leagueShotQuality';

interface TooltipPayloadItem {
  payload?: LeagueShotQualityPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  currentSeason: string;
  previousSeason: string;
  hasPrevious: boolean;
  isDark: boolean;
}

function formatSeasonShort(season: string): string {
  if (!season.includes('/')) return season;
  const [start, end] = season.split('/');
  return `${start}/${end.slice(-2)}`;
}

function formatSigned(val: number, digits: number): string {
  const rounded = Number(val.toFixed(digits));
  if (rounded === 0) return rounded.toFixed(digits);
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(digits)}`;
}

function ShotQualityTooltip({
  active,
  payload,
  currentSeason,
  previousSeason,
  hasPrevious,
  isDark,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const pt = payload[0].payload;
  const diff =
    pt.prevAvgChanceXg !== null ? pt.avgChanceXg - pt.prevAvgChanceXg : null;

  return (
    <div
      className={`min-w-[215px] rounded-xl border px-3.5 py-2.5 text-xs shadow-lg ${
        isDark
          ? 'border-slate-700 bg-slate-950/95 text-slate-100'
          : 'border-slate-300 bg-white/95 text-slate-900'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-slate-200/80 pb-1.5 dark:border-slate-800">
        <span className="whitespace-nowrap font-bold">Through Matchweek {pt.gw}</span>
        <span className="whitespace-nowrap font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          {pt.cumMatches} matches
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
            <span>{formatSeasonShort(currentSeason)}</span>
          </span>
          <span className="text-right font-mono font-bold">
            {pt.avgChanceXg.toFixed(3)}{' '}
            <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
              ({pt.shotsPerMatch.toFixed(1)} sh/m)
            </span>
          </span>
        </div>

        {hasPrevious && pt.prevAvgChanceXg !== null && (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full bg-brand-cyan-day dark:bg-brand-cyan" />
                <span>{formatSeasonShort(previousSeason)}</span>
              </span>
              <span className="text-right font-mono font-bold">
                {pt.prevAvgChanceXg.toFixed(3)}{' '}
                <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                  ({(pt.prevShotsPerMatch ?? 0).toFixed(1)} sh/m)
                </span>
              </span>
            </div>

            {diff !== null && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200/70 pt-1 text-[11px] dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">YoY chance quality</span>
                <span
                  className={`font-mono font-bold ${
                    diff > 0
                      ? 'text-brand-green-day dark:text-brand-green'
                      : diff < 0
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatSigned(diff, 3)} xG/shot
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export interface HeroShotQualityChartProps {
  data: LeagueShotQualityPayload;
}

export function HeroShotQualityChart({ data }: HeroShotQualityChartProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const primaryColor = isDark ? '#00C853' : '#007F35';
  const previousColor = isDark ? '#00D2FC' : '#0369A1';
  const gridColor = isDark ? '#1E293B' : '#CBD5E1';
  const tickColor = isDark ? '#CBD5E1' : '#334155';

  const xTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let gw = 1; gw <= data.latestGw; gw += 1) {
      if (gw === 1 || gw === data.latestGw || gw % 5 === 0) {
        ticks.push(gw);
      }
    }
    return ticks;
  }, [data.latestGw]);

  const takeaway = useMemo(() => {
    if (
      !data.hasPreviousSeasonCoverage ||
      data.chanceXgDiff === null ||
      data.shotsPerMatchDiff === null
    ) {
      return `League teams are averaging ${data.currentShotsPerMatch.toFixed(1)} shots per match at ${data.currentAvgChanceXg.toFixed(3)} xG per shot.`;
    }
    const shotsWord =
      data.shotsPerMatchDiff > 0 ? 'More shots per match' : 'Fewer shots per match';
    const qualityWord =
      data.chanceXgDiff > 0 ? 'higher average chance quality' : 'lower average chance quality';
    return `${shotsWord} (${formatSigned(data.shotsPerMatchDiff, 1)}), ${qualityWord} (${formatSigned(data.chanceXgDiff, 3)} xG/shot).`;
  }, [data]);

  if (data.status !== 'ready' || data.points.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-300/80 bg-white/90 p-5 shadow-md shadow-sky-950/[0.05] dark:border-slate-800 dark:bg-brand-black/85 dark:shadow-black/40">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Average Chance xG (xG per Shot)
        </p>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          Live league shot quality data is temporarily unavailable. Please check back shortly.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/92 p-4 shadow-md shadow-sky-950/[0.05] sm:p-5 dark:border-slate-800 dark:bg-brand-black/85 dark:shadow-black/40">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            Average Chance xG (xG per Shot)
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Premier League shot quality: {formatSeasonShort(data.currentSeason)} vs.{' '}
            {formatSeasonShort(data.previousSeason)}
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/15 dark:text-brand-green">
          Through MW {data.latestGw}
        </span>
      </div>

      {/* 2-Stat Callout Strip */}
      <dl className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-brand-stadium/70">
          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Avg Chance xG
          </dt>
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono">
            <span className="text-lg font-black leading-none text-slate-900 dark:text-white">
              {data.currentAvgChanceXg.toFixed(3)}
            </span>
            {data.previousAvgChanceXg !== null && (
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                vs {data.previousAvgChanceXg.toFixed(3)}
              </span>
            )}
          </dd>
          {data.chanceXgDiff !== null && data.chanceXgPctDiff !== null && (
            <p
              className={`mt-1 font-mono text-[10.5px] font-bold ${
                data.chanceXgDiff >= 0
                  ? 'text-brand-green-day dark:text-brand-green'
                  : 'text-amber-800 dark:text-amber-300'
              }`}
            >
              {data.chanceXgDiff >= 0 ? '↑' : '↓'} {formatSigned(data.chanceXgDiff, 3)} (
              {formatSigned(data.chanceXgPctDiff, 1)}%)
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-brand-stadium/70">
          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Shots per Match
          </dt>
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono">
            <span className="text-lg font-black leading-none text-slate-900 dark:text-white">
              {data.currentShotsPerMatch.toFixed(1)}
            </span>
            {data.previousShotsPerMatch !== null && (
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                vs {data.previousShotsPerMatch.toFixed(1)}
              </span>
            )}
          </dd>
          {data.shotsPerMatchDiff !== null && (
            <p
              className={`mt-1 font-mono text-[10.5px] font-bold ${
                data.shotsPerMatchDiff >= 0
                  ? 'text-brand-cyan-day dark:text-brand-cyan'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {data.shotsPerMatchDiff >= 0 ? '↑' : '↓'} {formatSigned(data.shotsPerMatchDiff, 1)} /
              match
            </p>
          )}
        </div>
      </dl>

      {/* Live Recharts Focused-Axis Line Graph */}
      <div
        className="mt-3 h-[175px] w-full sm:h-[195px]"
        role="img"
        aria-label={`Line chart showing Premier League Average Chance xG per shot through Matchweek ${data.latestGw}: ${data.currentAvgChanceXg.toFixed(3)} this season versus ${data.previousAvgChanceXg !== null ? data.previousAvgChanceXg.toFixed(3) : 'unavailable'} last season`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.points} margin={{ top: 10, right: 14, left: -2, bottom: 2 }}>
            <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} opacity={0.75} />
            <XAxis
              type="number"
              dataKey="gw"
              domain={[1, data.latestGw + 1]}
              ticks={xTicks}
              allowDecimals={false}
              tickFormatter={(v) => `GW${v}`}
              tick={{ fill: tickColor, fontSize: 10.5, fontWeight: 600 }}
              axisLine={{ stroke: gridColor }}
              tickLine={false}
              padding={{ left: 6, right: 10 }}
            />
            <YAxis
              domain={[data.yDomainMin, data.yDomainMax]}
              tickCount={5}
              tickFormatter={(v) => Number(v).toFixed(3)}
              tick={{ fill: tickColor, fontSize: 10, fontWeight: 600 }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: isDark ? '#475569' : '#94A3B8', strokeDasharray: '4 4' }}
              content={
                <ShotQualityTooltip
                  currentSeason={data.currentSeason}
                  previousSeason={data.previousSeason}
                  hasPrevious={data.hasPreviousSeasonCoverage}
                  isDark={isDark}
                />
              }
            />
            {data.hasPreviousSeasonCoverage && (
              <Line
                type="monotone"
                dataKey="prevAvgChanceXg"
                name={`Last Season (${formatSeasonShort(data.previousSeason)})`}
                stroke={previousColor}
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                activeDot={{
                  r: 4.5,
                  fill: previousColor,
                  stroke: isDark ? '#0D1117' : '#FFFFFF',
                  strokeWidth: 2,
                }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
            <Line
              type="monotone"
              dataKey="avgChanceXg"
              name={`This Season (${formatSeasonShort(data.currentSeason)})`}
              stroke={primaryColor}
              strokeWidth={2.75}
              dot={{ r: 2.2, fill: primaryColor, strokeWidth: 0 }}
              activeDot={{
                r: 5,
                fill: primaryColor,
                stroke: isDark ? '#0D1117' : '#FFFFFF',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Inline Legend & Plain-English Takeaway */}
      <div className="mt-2 space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-brand-green-day dark:bg-brand-green" />
              <span>This Season ({formatSeasonShort(data.currentSeason)})</span>
            </span>
            {data.hasPreviousSeasonCoverage && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-brand-cyan-day dark:border-brand-cyan" />
                <span>Last Season ({formatSeasonShort(data.previousSeason)})</span>
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
            Zoomed Y-axis
          </span>
        </div>
        <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-400">{takeaway}</p>
      </div>
    </div>
  );
}

export default HeroShotQualityChart;
