'use client';

import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { useTheme } from '@/components/theme/ThemeProvider';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface PreMatchCardProps {
  match: MatchTelemetryData;
  isHistoricalPreMatch?: boolean;
}

function formatSeasonShort(season: string): string {
  if (!season.includes('/')) return season;
  const [start, end] = season.split('/');
  return `${start}/${end.slice(-2)}`;
}

const HOME_COLOR_LIGHT = '#0284c7';
const HOME_COLOR_DARK = '#38bdf8';
const AWAY_COLOR_LIGHT = '#ea580c';
const AWAY_COLOR_DARK = '#fb923c';
const GOALS_LIGHT = '#0f172a';
const GOALS_DARK = '#f8fafc';
const XG_FOR_LIGHT = '#0284c7';
const XG_FOR_DARK = '#38bdf8';
const GA_LIGHT = '#475569';
const GA_DARK = '#cbd5e1';
const XGA_LIGHT = '#e11d48';
const XGA_DARK = '#fb7185';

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

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[185px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center dark:border-slate-700 dark:bg-brand-stadium/30">
      <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
        Data Pending
      </span>
      <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {message}
      </p>
    </div>
  );
}

interface VarianceKpi {
  id: string;
  label: string;
  valueText: string;
  subText: string;
  tone: 'positive' | 'negative' | 'neutral';
}

function buildVarianceKpi(
  id: string,
  label: string,
  actual: number | null,
  expected: number | null,
  actualUnit: 'G' | 'GA',
  expectedUnit: 'xG' | 'xGA',
  invertTone: boolean
): VarianceKpi {
  if (
    actual === null ||
    expected === null ||
    !Number.isFinite(actual) ||
    !Number.isFinite(expected) ||
    expected <= 0
  ) {
    return {
      id,
      label,
      valueText: '—',
      subText: 'Data Pending',
      tone: 'neutral',
    };
  }

  const pct = ((actual - expected) / expected) * 100;
  const roundedPct = Math.round(pct);
  const absPct = Math.abs(roundedPct);

  let tone: VarianceKpi['tone'] = 'neutral';
  if (pct > 0) tone = invertTone ? 'negative' : 'positive';
  else if (pct < 0) tone = invertTone ? 'positive' : 'negative';

  const sign = roundedPct > 0 ? '+' : '';
  const valueText = `${sign}${roundedPct}%`;
  const subText = invertTone
    ? roundedPct < 0
      ? `${absPct}% below xGA · ${actual} ${actualUnit} vs ${expected.toFixed(1)} ${expectedUnit}`
      : roundedPct > 0
      ? `${absPct}% above xGA · ${actual} ${actualUnit} vs ${expected.toFixed(1)} ${expectedUnit}`
      : `${actual} ${actualUnit} vs ${expected.toFixed(1)} ${expectedUnit}`
    : `${actual} ${actualUnit} vs ${expected.toFixed(1)} ${expectedUnit}`;

  return {
    id,
    label,
    valueText,
    subText,
    tone,
  };
}

function computeNiceMax(values: Array<number | null | undefined>, step = 1): number | undefined {
  let max = -Infinity;
  for (const v of values) {
    if (v !== null && v !== undefined && Number.isFinite(v) && v > max) {
      max = v;
    }
  }
  if (max === -Infinity) return undefined;
  if (max <= 0) return step;
  const padded = max * 1.1;
  return Math.ceil(padded / step) * step;
}

function formatWindowSubtitle(homeLen: number, awayLen: number, homeTla: string, awayTla: string): string {
  if (homeLen >= 10 && awayLen >= 10) return 'Cumulative · Last 10 PL games';
  if (homeLen === 0 && awayLen === 0) return 'Cumulative · No prior PL games';
  if (homeLen === awayLen) {
    return `Cumulative · First ${homeLen} PL game${homeLen === 1 ? '' : 's'}`;
  }
  return `Cumulative · ${homeTla} ${homeLen} / ${awayTla} ${awayLen} PL games`;
}

export const PreMatchCard: React.FC<PreMatchCardProps> = ({
  match,
  isHistoricalPreMatch = false,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const homeColor = isDark ? HOME_COLOR_DARK : HOME_COLOR_LIGHT;
  const awayColor = isDark ? AWAY_COLOR_DARK : AWAY_COLOR_LIGHT;
  const goalsLineColor = isDark ? GOALS_DARK : GOALS_LIGHT;
  const xgLineColor = isDark ? XG_FOR_DARK : XG_FOR_LIGHT;
  const gaLineColor = isDark ? GA_DARK : GA_LIGHT;
  const xgaLineColor = isDark ? XGA_DARK : XGA_LIGHT;
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#475569';
  const tooltipBg = isDark ? '#0f172a' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#cbd5e1';
  const tooltipText = isDark ? '#f1f5f9' : '#0f172a';

  const isLive =
    match.status === 'LIVE' || match.status === 'IN_PLAY' || match.status === 'PAUSED';
  const isPostponedOrCancelled =
    match.status === 'POSTPONED' || match.status === 'CANCELLED';

  const hasScore = match.home_score !== null && match.away_score !== null;
  const htDisplay =
    match.half_time_home_score !== null && match.half_time_away_score !== null
      ? `HT ${match.half_time_home_score} – ${match.half_time_away_score}`
      : null;

  const hTraj = match.home.trajectoryAtMatchday ?? match.home.latestTrajectory;
  const aTraj = match.away.trajectoryAtMatchday ?? match.away.latestTrajectory;

  // KPI Insight Cards 1–4 (use strictly pre-kickoff totals when viewing a finished match's Pre-Match tab)
  const kpiInsights = useMemo<VarianceKpi[]>(() => {
    const hGoals = isHistoricalPreMatch
      ? match.home.preKickoffTotals.goals_for
      : (hTraj?.cumulative_goals_for ?? null);
    const hGa = isHistoricalPreMatch
      ? match.home.preKickoffTotals.goals_against
      : (hTraj?.cumulative_goals_against ?? null);
    const hXg = isHistoricalPreMatch
      ? match.home.preKickoffTotals.xg_total
      : match.home.seasonXgTotals.xg_total;
    const hXga = isHistoricalPreMatch
      ? match.home.preKickoffTotals.xga_total
      : match.home.seasonXgTotals.xga_total;

    const aGoals = isHistoricalPreMatch
      ? match.away.preKickoffTotals.goals_for
      : (aTraj?.cumulative_goals_for ?? null);
    const aGa = isHistoricalPreMatch
      ? match.away.preKickoffTotals.goals_against
      : (aTraj?.cumulative_goals_against ?? null);
    const aXg = isHistoricalPreMatch
      ? match.away.preKickoffTotals.xg_total
      : match.away.seasonXgTotals.xg_total;
    const aXga = isHistoricalPreMatch
      ? match.away.preKickoffTotals.xga_total
      : match.away.seasonXgTotals.xga_total;

    return [
      buildVarianceKpi(
        'home-finishing',
        `${match.home.team.tla} Finishing vs. xG`,
        hGoals,
        hXg,
        'G',
        'xG',
        false
      ),
      buildVarianceKpi(
        'home-defence',
        `${match.home.team.tla} Defence vs. xGA`,
        hGa,
        hXga,
        'GA',
        'xGA',
        true
      ),
      buildVarianceKpi(
        'away-finishing',
        `${match.away.team.tla} Finishing vs. xG`,
        aGoals,
        aXg,
        'G',
        'xG',
        false
      ),
      buildVarianceKpi(
        'away-defence',
        `${match.away.team.tla} Defence vs. xGA`,
        aGa,
        aXga,
        'GA',
        'xGA',
        true
      ),
    ];
  }, [
    isHistoricalPreMatch,
    hTraj,
    aTraj,
    match.home.preKickoffTotals,
    match.away.preKickoffTotals,
    match.home.seasonXgTotals.xg_total,
    match.home.seasonXgTotals.xga_total,
    match.away.seasonXgTotals.xg_total,
    match.away.seasonXgTotals.xga_total,
    match.home.team.tla,
    match.away.team.tla,
  ]);

  // Graphs 1 & 2 — Rolling Last 10 Cumulative (strictly prior to kickoff)
  const homeLastTen = useMemo(
    () =>
      match.home.lastTenCumulative.map((pt) => ({
        label: `${pt.opponent_tla} (${pt.venue})`,
        matchday: `GW ${pt.matchday}`,
        cum_goals_for: pt.cum_goals_for,
        cum_xg: pt.cum_xg,
        cum_goals_against: pt.cum_goals_against,
        cum_xga: pt.cum_xga,
      })),
    [match.home.lastTenCumulative]
  );

  const awayLastTen = useMemo(
    () =>
      match.away.lastTenCumulative.map((pt) => ({
        label: `${pt.opponent_tla} (${pt.venue})`,
        matchday: `GW ${pt.matchday}`,
        cum_goals_for: pt.cum_goals_for,
        cum_xg: pt.cum_xg,
        cum_goals_against: pt.cum_goals_against,
        cum_xga: pt.cum_xga,
      })),
    [match.away.lastTenCumulative]
  );

  const lastTenSubtitle = formatWindowSubtitle(
    homeLastTen.length,
    awayLastTen.length,
    match.home.team.tla,
    match.away.team.tla
  );

  const hasHomeAttack = homeLastTen.some((pt) => pt.cum_goals_for !== null || pt.cum_xg !== null);
  const hasAwayAttack = awayLastTen.some((pt) => pt.cum_goals_for !== null || pt.cum_xg !== null);
  const attackYMax = useMemo(
    () =>
      computeNiceMax(
        [
          ...homeLastTen.flatMap((pt) => [pt.cum_goals_for, pt.cum_xg]),
          ...awayLastTen.flatMap((pt) => [pt.cum_goals_for, pt.cum_xg]),
        ],
        2
      ),
    [homeLastTen, awayLastTen]
  );

  const hasHomeDefence = homeLastTen.some((pt) => pt.cum_goals_against !== null || pt.cum_xga !== null);
  const hasAwayDefence = awayLastTen.some((pt) => pt.cum_goals_against !== null || pt.cum_xga !== null);
  const defenceYMax = useMemo(
    () =>
      computeNiceMax(
        [
          ...homeLastTen.flatMap((pt) => [pt.cum_goals_against, pt.cum_xga]),
          ...awayLastTen.flatMap((pt) => [pt.cum_goals_against, pt.cum_xga]),
        ],
        2
      ),
    [homeLastTen, awayLastTen]
  );

  // Graph 3 — Last 5 Momentum: xG vs xGA strictly prior to kickoff
  const homeLastFive = useMemo(
    () =>
      match.home.lastFiveXg.map((pt) => ({
        label: `${pt.opponent_tla} (${pt.venue})`,
        matchday: `GW ${pt.matchday}`,
        xg: pt.xg,
        xga: pt.xga,
      })),
    [match.home.lastFiveXg]
  );

  const awayLastFive = useMemo(
    () =>
      match.away.lastFiveXg.map((pt) => ({
        label: `${pt.opponent_tla} (${pt.venue})`,
        matchday: `GW ${pt.matchday}`,
        xg: pt.xg,
        xga: pt.xga,
      })),
    [match.away.lastFiveXg]
  );

  const hasHomeMomentum = homeLastFive.some((pt) => pt.xg !== null || pt.xga !== null);
  const hasAwayMomentum = awayLastFive.some((pt) => pt.xg !== null || pt.xga !== null);
  const momentumYMax = useMemo(
    () =>
      computeNiceMax(
        [
          ...homeLastFive.flatMap((pt) => [pt.xg, pt.xga]),
          ...awayLastFive.flatMap((pt) => [pt.xg, pt.xga]),
        ],
        0.5
      ),
    [homeLastFive, awayLastFive]
  );

  // Graph 4 — Home vs Away Split (Home team at Home vs Away team Away)
  const hSplit = match.home.venueSplit;
  const aSplit = match.away.venueSplit;
  const venueSplitData = useMemo(
    () => [
      {
        metric: 'PPG',
        home: hSplit.ppg,
        away: aSplit.ppg,
      },
      {
        metric: 'Goals /90',
        home: hSplit.goals_p90,
        away: aSplit.goals_p90,
      },
      {
        metric: 'xG /90',
        home: hSplit.xg_p90,
        away: aSplit.xg_p90,
      },
      {
        metric: 'xGA /90',
        home: hSplit.xga_p90,
        away: aSplit.xga_p90,
      },
    ],
    [hSplit, aSplit]
  );

  const hasVenueSplitData = venueSplitData.some((d) => d.home !== null || d.away !== null);

  return (
    <article className="space-y-4">
      {/* Status Banner for LIVE / IN_PLAY / PAUSED */}
      {isLive && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600 dark:bg-rose-400" />
            <span className="font-mono text-xs font-black uppercase tracking-wider">
              Live · {match.status}
            </span>
            {hasScore && (
              <span className="rounded-lg border border-rose-300/90 bg-white px-2.5 py-0.5 font-mono text-sm font-black tabular-nums text-rose-900 dark:border-rose-500/40 dark:bg-brand-black dark:text-rose-200">
                {match.home.team.tla} {match.home_score} – {match.away_score} {match.away.team.tla}
              </span>
            )}
            {htDisplay && <span className="font-mono text-xs opacity-80">{htDisplay}</span>}
          </div>
          <span className="text-xs font-medium">
            Showing pre-match context below while this match is in progress.
          </span>
        </div>
      )}

      {/* Status Banner for POSTPONED / CANCELLED */}
      {isPostponedOrCancelled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="font-mono text-xs font-black uppercase tracking-wider">
            {match.status === 'CANCELLED' ? 'Cancelled' : 'Postponed'}
          </span>
          <span className="text-xs font-medium">
            This fixture date is {match.status === 'CANCELLED' ? 'cancelled' : 'postponed'}. Pre-match context is shown below for reference.
          </span>
        </div>
      )}

      {/* Matchup Header */}
      <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.04] sm:p-5 dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            {isHistoricalPreMatch
              ? 'Pre-Match Context (Before Kickoff)'
              : isLive || isPostponedOrCancelled
              ? 'Pre-Match Context'
              : 'Pre-Match Preview'}{' '}
            · GW {match.matchday}
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {formatKickoff(match.kickoff)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5 text-right sm:gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-slate-900 sm:text-base dark:text-white">
                {match.home.team.name}
              </div>
              <div className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                Home
              </div>
            </div>
            <GenericTeamCrest
              team={{
                id: match.home.team.id,
                name: match.home.team.name,
                tla: match.home.team.tla,
              }}
              size={34}
            />
          </div>

          <span className="shrink-0 rounded-lg border border-slate-300/80 bg-slate-100 px-3 py-1 font-mono text-xs font-black uppercase text-slate-700 dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-300">
            vs
          </span>

          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <GenericTeamCrest
              team={{
                id: match.away.team.id,
                name: match.away.team.name,
                tla: match.away.team.tla,
              }}
              size={34}
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-black text-slate-900 sm:text-base dark:text-white">
                {match.away.team.name}
              </div>
              <div className="font-mono text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                Away
              </div>
            </div>
          </div>
        </div>

        {/* 6 KPI Insight Cards (1–4 live season variance, 5–6 placeholders) */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {kpiInsights.map((kpi) => {
            const borderClass =
              kpi.tone === 'positive'
                ? 'border-emerald-300/90 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-950/30'
                : kpi.tone === 'negative'
                ? 'border-rose-300/90 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-950/30'
                : 'border-slate-300/90 bg-slate-50/80 dark:border-slate-700/90 dark:bg-brand-stadium/40';
            const valueClass =
              kpi.tone === 'positive'
                ? 'text-emerald-700 dark:text-emerald-400'
                : kpi.tone === 'negative'
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400';

            return (
              <div
                key={kpi.id}
                className={`flex flex-col justify-between rounded-xl border p-3 ${borderClass}`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className={`mt-2 font-mono text-lg font-black tabular-nums ${valueClass}`}>
                  {kpi.valueText}
                </span>
                <span className="mt-1 text-[10px] font-medium leading-snug text-slate-600 dark:text-slate-400">
                  {kpi.subText}
                </span>
              </div>
            );
          })}

          {/* Card 5 — Last Year's Result (with promoted-club proxy support) */}
          {(() => {
            const meeting = match.lastSeasonMeeting;
            if (meeting) {
              const seasonShort = formatSeasonShort(meeting.season);
              const proxyTooltip = meeting.isProxy
                ? `Proxy fixture from ${seasonShort} using ${meeting.homeTeam.short_name} vs ${meeting.awayTeam.short_name}`
                : undefined;

              return (
                <div
                  key="last-years-result"
                  title={proxyTooltip}
                  className="flex flex-col justify-between rounded-xl border border-slate-300/90 bg-slate-50/80 p-3 dark:border-slate-700/90 dark:bg-brand-stadium/40"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Last Year&apos;s Result
                  </span>
                  <div className="mt-2 flex items-center gap-1">
                    <GenericTeamCrest
                      team={{
                        id: meeting.homeTeam.id,
                        name: meeting.homeTeam.name,
                        tla: meeting.homeTeam.tla,
                      }}
                      size={18}
                    />
                    <span className="whitespace-nowrap font-mono text-[11px] font-black tabular-nums text-slate-900 dark:text-white">
                      {meeting.homeTeam.tla} {meeting.homeScore}–{meeting.awayScore}{' '}
                      {meeting.awayTeam.tla}
                    </span>
                    <GenericTeamCrest
                      team={{
                        id: meeting.awayTeam.id,
                        name: meeting.awayTeam.name,
                        tla: meeting.awayTeam.tla,
                      }}
                      size={18}
                    />
                  </div>
                  <span
                    className={`mt-1 text-[10px] font-medium leading-snug ${
                      meeting.isProxy
                        ? 'text-amber-800 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {meeting.isProxy && meeting.proxyNote
                      ? `${seasonShort} · ${meeting.proxyNote}`
                      : `${seasonShort} exact fixture`}
                  </span>
                </div>
              );
            }

            return (
              <div
                key="last-years-result"
                className="flex flex-col justify-between rounded-xl border border-dashed border-slate-300/90 bg-slate-50/80 p-3 dark:border-slate-700/90 dark:bg-brand-stadium/40"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Last Year&apos;s Result
                </span>
                <span className="mt-2 font-mono text-lg font-black text-slate-400 dark:text-slate-500">
                  —
                </span>
                <span className="mt-1 text-[10px] font-medium text-slate-600 dark:text-slate-400">
                  No 2025/26 fixture
                </span>
              </div>
            );
          })()}

          {/* Card 6 — Squad Health */}
          {(() => {
            const pred = match.predictionV2;
            const hasHealth =
              pred?.home_avail_share !== null &&
              pred?.home_avail_share !== undefined &&
              pred?.away_avail_share !== null &&
              pred?.away_avail_share !== undefined;

            if (hasHealth) {
              const valueText = `${Math.round(pred!.home_avail_share! * 100)}% / ${Math.round(
                pred!.away_avail_share! * 100
              )}%`;
              const subText = `${match.home.team.tla} vs ${match.away.team.tla}`;
              return (
                <div
                  key="squad-health"
                  className="flex flex-col justify-between rounded-xl border border-slate-300/90 bg-slate-50/80 p-3 dark:border-slate-700/90 dark:bg-brand-stadium/40"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Squad Health
                  </span>
                  <span className="mt-2 font-mono text-base font-black tabular-nums text-slate-900 dark:text-white">
                    {valueText}
                  </span>
                  <span className="mt-1 text-[10px] font-medium text-slate-600 dark:text-slate-400">
                    {subText}
                  </span>
                </div>
              );
            }

            return (
              <div
                key="squad-health"
                className="flex flex-col justify-between rounded-xl border border-dashed border-slate-300/90 bg-slate-50/80 p-3 dark:border-slate-700/90 dark:bg-brand-stadium/40"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Squad Health
                </span>
                <span className="mt-2 font-mono text-lg font-black text-slate-400 dark:text-slate-500">
                  —
                </span>
                <span className="mt-1 text-[10px] font-medium text-slate-600 dark:text-slate-400">
                  Insight Pending
                </span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* 4-Chart Pre-Match Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Graph 1 — Attack: Cumulative Goals Scored vs xG (Last 10 Games) */}
        <section className="rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Attack: Goals Scored vs. xG
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {lastTenSubtitle}
              </p>
            </div>
          </div>

          {!hasHomeAttack && !hasAwayAttack ? (
            <ChartEmptyState message="Attacking cumulative trend data is not available yet before this kickoff." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 text-[11px] font-bold text-sky-700 dark:text-sky-400">
                  {match.home.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasHomeAttack ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={homeLastTen} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, attackYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="cum_goals_for"
                          name="Goals"
                          stroke={goalsLineColor}
                          strokeWidth={2}
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="cum_xg"
                          name="xG"
                          stroke={xgLineColor}
                          strokeWidth={2}
                          strokeDasharray="4 3"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior attack rows for home team." />
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-bold text-orange-700 dark:text-orange-400">
                  {match.away.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasAwayAttack ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={awayLastTen} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, attackYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="cum_goals_for"
                          name="Goals"
                          stroke={goalsLineColor}
                          strokeWidth={2}
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="cum_xg"
                          name="xG"
                          stroke={xgLineColor}
                          strokeWidth={2}
                          strokeDasharray="4 3"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior attack rows for away team." />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Graph 2 — Defence: Cumulative Goals Conceded vs xGA (Last 10 Games) */}
        <section className="rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Defence: Goals Conceded vs. xGA
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {lastTenSubtitle} (lower is stronger)
              </p>
            </div>
          </div>

          {!hasHomeDefence && !hasAwayDefence ? (
            <ChartEmptyState message="Defensive cumulative trend data is not available yet before this kickoff." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 text-[11px] font-bold text-sky-700 dark:text-sky-400">
                  {match.home.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasHomeDefence ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={homeLastTen} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, defenceYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="cum_goals_against"
                          name="GA"
                          stroke={gaLineColor}
                          strokeWidth={2}
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="cum_xga"
                          name="xGA"
                          stroke={xgaLineColor}
                          strokeWidth={2}
                          strokeDasharray="4 3"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior defence rows for home team." />
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-bold text-orange-700 dark:text-orange-400">
                  {match.away.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasAwayDefence ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={awayLastTen} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, defenceYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="cum_goals_against"
                          name="GA"
                          stroke={gaLineColor}
                          strokeWidth={2}
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="cum_xga"
                          name="xGA"
                          stroke={xgaLineColor}
                          strokeWidth={2}
                          strokeDasharray="4 3"
                          dot={{ r: 2.5 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior defence rows for away team." />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Graph 3 — Last 5 Momentum: xG vs xGA strictly prior to kickoff */}
        <section className="rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Last 5 Momentum: xG vs. xGA
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Finished PL matches strictly prior to kickoff
              </p>
            </div>
          </div>

          {!hasHomeMomentum && !hasAwayMomentum ? (
            <ChartEmptyState message="No prior-match xG trend data is available yet before this kickoff." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1 text-[11px] font-bold text-sky-700 dark:text-sky-400">
                  {match.home.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasHomeMomentum ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={homeLastFive} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, momentumYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="xg"
                          name="xG"
                          stroke={xgLineColor}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="xga"
                          name="xGA"
                          stroke={xgaLineColor}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior xG rows for home team." />
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] font-bold text-orange-700 dark:text-orange-400">
                  {match.away.team.short_name}
                </div>
                <div className="h-[185px] w-full">
                  {hasAwayMomentum ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={awayLastFive} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: axisTickColor, fontSize: 9 }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, momentumYMax ?? 'auto']}
                          tick={{ fill: axisTickColor, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            color: tooltipText,
                            borderRadius: '0.75rem',
                            fontSize: '11px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '10px' }} itemSorter={null} />
                        <Line
                          type="monotone"
                          dataKey="xg"
                          name="xG"
                          stroke={xgLineColor}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                        <Line
                          type="monotone"
                          dataKey="xga"
                          name="xGA"
                          stroke={xgaLineColor}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <ChartEmptyState message="No prior xG rows for away team." />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Graph 4 — Home vs Away Split */}
        <section className="rounded-2xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Home vs. Away Split
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {match.home.team.tla} at Home ({hSplit.games_played} GP) vs. {match.away.team.tla} Away ({aSplit.games_played} GP)
              </p>
            </div>
          </div>

          <div className="h-[220px] w-full">
            {hasVenueSplitData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={venueSplitData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="metric"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      color: tooltipText,
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} itemSorter={null} />
                  <Bar
                    dataKey="home"
                    name={`${match.home.team.short_name} (Home)`}
                    fill={homeColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="away"
                    name={`${match.away.team.short_name} (Away)`}
                    fill={awayColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmptyState message="Home/away split stats will appear once prior finished fixtures exist." />
            )}
          </div>
        </section>
      </div>
    </article>
  );
};

export default PreMatchCard;
