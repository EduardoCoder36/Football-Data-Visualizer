'use client';

import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { useTheme } from '@/components/theme/ThemeProvider';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface MatchTelemetryCardProps {
  match: MatchTelemetryData;
  compactHeader?: boolean;
}

const HOME_COLOR_LIGHT = '#0284c7';
const HOME_COLOR_DARK = '#38bdf8';
const AWAY_COLOR_LIGHT = '#ea580c';
const AWAY_COLOR_DARK = '#fb923c';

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

function getStatusBadgeClasses(status: MatchTelemetryData['status']): string {
  switch (status) {
    case 'FINISHED':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'LIVE':
    case 'IN_PLAY':
    case 'PAUSED':
      return 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-300';
    case 'POSTPONED':
    case 'CANCELLED':
      return 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300';
  }
}

function fmtNum(val: number | null | undefined, digits = 1, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${Number.isInteger(val) && digits === 0 ? val : val.toFixed(digits)}${suffix}`;
}

function fmtPct(share: number | null | undefined): string {
  if (share === null || share === undefined || Number.isNaN(share)) return '—';
  return `${Math.round(share * 100)}%`;
}

function computeMatchPoints(
  homeScore: number | null,
  awayScore: number | null
): { homePts: number | null; awayPts: number | null } {
  if (homeScore === null || awayScore === null) {
    return { homePts: null, awayPts: null };
  }
  if (homeScore > awayScore) return { homePts: 3, awayPts: 0 };
  if (homeScore < awayScore) return { homePts: 0, awayPts: 3 };
  return { homePts: 1, awayPts: 1 };
}

function TelemetryNullPlaceholder({ description }: { description: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300/90 bg-white/75 px-4 py-6 text-center dark:border-slate-700/80 dark:bg-brand-black/50">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
        Pending verified telemetry
      </span>
      <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}

export const MatchTelemetryCard: React.FC<MatchTelemetryCardProps> = ({
  match,
  compactHeader = false,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const homeColor = isDark ? HOME_COLOR_DARK : HOME_COLOR_LIGHT;
  const awayColor = isDark ? AWAY_COLOR_DARK : AWAY_COLOR_LIGHT;
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const axisTickColor = isDark ? '#94a3b8' : '#475569';
  const tooltipBg = isDark ? '#0f172a' : '#ffffff';
  const tooltipBorder = isDark ? '#334155' : '#cbd5e1';
  const tooltipText = isDark ? '#f1f5f9' : '#0f172a';

  const isPlayed =
    match.home_score !== null &&
    match.away_score !== null &&
    (match.status === 'FINISHED' ||
      match.status === 'LIVE' ||
      match.status === 'IN_PLAY' ||
      match.status === 'PAUSED');

  const { homePts, awayPts } = computeMatchPoints(match.home_score, match.away_score);

  const homePaceDelta =
    match.home.trajectoryAtMatchday &&
    match.home.trajectoryAtMatchday.baseline_points !== null
      ? match.home.trajectoryAtMatchday.cumulative_points -
        match.home.trajectoryAtMatchday.baseline_points
      : null;

  const awayPaceDelta =
    match.away.trajectoryAtMatchday &&
    match.away.trajectoryAtMatchday.baseline_points !== null
      ? match.away.trajectoryAtMatchday.cumulative_points -
        match.away.trajectoryAtMatchday.baseline_points
      : null;

  const formatDelta = (d: number | null) => {
    if (d === null) return '—';
    return d > 0 ? `+${d}` : `${d}`;
  };

  // Chart 1: Season Points Trajectory (unchanged — public.team_trajectories)
  const pointsChartData = useMemo(() => {
    return match.trajectorySeries.map((pt) => ({
      gw: pt.games_played,
      homePts: pt.home_points,
      awayPts: pt.away_points,
      homeBase: pt.home_baseline_points,
      awayBase: pt.away_baseline_points,
    }));
  }, [match.trajectorySeries]);

  // Chart 2: Team Profile Pillars (0–100) — 5 contract-verified pillars
  const pillarChartData = useMemo(() => {
    const ht = match.home.tactical;
    const at = match.away.tactical;
    return [
      {
        pillar: 'Threat (xG)',
        home: ht?.idx_attacking_threat ?? null,
        away: at?.idx_attacking_threat ?? null,
      },
      {
        pillar: 'Finishing',
        home: ht?.idx_finishing_accuracy ?? null,
        away: at?.idx_finishing_accuracy ?? null,
      },
      {
        pillar: 'Territory',
        home: ht?.idx_territorial_pressure ?? null,
        away: at?.idx_territorial_pressure ?? null,
      },
      {
        pillar: 'Defense',
        home: ht?.idx_defensive_solidity ?? null,
        away: at?.idx_defensive_solidity ?? null,
      },
      {
        pillar: 'Discipline',
        home: ht?.idx_discipline ?? null,
        away: at?.idx_discipline ?? null,
      },
    ];
  }, [match.home.tactical, match.away.tactical]);

  // Chart 3: Per-90 Volume & Discipline (Shots, SOT, Corners, Fouls + Yellows/90 overlay line)
  const volumeChartData = useMemo(() => {
    const ht = match.home.tactical;
    const at = match.away.tactical;

    const avgYellows =
      ht?.yellows_p90 !== null &&
      ht?.yellows_p90 !== undefined &&
      at?.yellows_p90 !== null &&
      at?.yellows_p90 !== undefined
        ? Number(((ht.yellows_p90 + at.yellows_p90) / 2).toFixed(2))
        : ht?.yellows_p90 ?? at?.yellows_p90 ?? null;

    return [
      {
        metric: 'Shots /90',
        home: ht?.shots_p90 ?? null,
        away: at?.shots_p90 ?? null,
        yellowsAvg: null,
      },
      {
        metric: 'SOT /90',
        home: ht?.sot_p90 ?? null,
        away: at?.sot_p90 ?? null,
        yellowsAvg: null,
      },
      {
        metric: 'Corners /90',
        home: ht?.corners_p90 ?? null,
        away: at?.corners_p90 ?? null,
        yellowsAvg: null,
      },
      {
        metric: 'Fouls /90',
        home: ht?.fouls_p90 ?? null,
        away: at?.fouls_p90 ?? null,
        yellowsAvg: avgYellows,
      },
    ];
  }, [match.home.tactical, match.away.tactical]);

  // Chart 4: Scoring Output & Model Band (Goals For, xG For, Goals Agst, Floor, Ceiling + Midpoint line)
  const outputBandData = useMemo(() => {
    const hTraj = match.home.trajectoryAtMatchday ?? match.home.latestTrajectory;
    const aTraj = match.away.trajectoryAtMatchday ?? match.away.latestTrajectory;
    const ht = match.home.tactical;
    const at = match.away.tactical;

    const homeXgFor =
      ht?.xg_p90 !== null &&
      ht?.xg_p90 !== undefined &&
      ht?.xg_matches_played !== null &&
      ht?.xg_matches_played !== undefined
        ? Number((ht.xg_p90 * ht.xg_matches_played).toFixed(1))
        : null;
    const awayXgFor =
      at?.xg_p90 !== null &&
      at?.xg_p90 !== undefined &&
      at?.xg_matches_played !== null &&
      at?.xg_matches_played !== undefined
        ? Number((at.xg_p90 * at.xg_matches_played).toFixed(1))
        : null;

    const floorMid =
      ht?.floor !== null &&
      ht?.floor !== undefined &&
      at?.floor !== null &&
      at?.floor !== undefined
        ? Number(((ht.floor + at.floor) / 2).toFixed(1))
        : null;
    const ceilMid =
      ht?.ceiling !== null &&
      ht?.ceiling !== undefined &&
      at?.ceiling !== null &&
      at?.ceiling !== undefined
        ? Number(((ht.ceiling + at.ceiling) / 2).toFixed(1))
        : null;

    return [
      {
        metric: 'Goals For',
        home: hTraj?.cumulative_goals_for ?? null,
        away: aTraj?.cumulative_goals_for ?? null,
        bandRef: null,
      },
      {
        metric: 'xG For',
        home: homeXgFor,
        away: awayXgFor,
        bandRef: null,
      },
      {
        metric: 'Goals Agst',
        home: hTraj?.cumulative_goals_against ?? null,
        away: aTraj?.cumulative_goals_against ?? null,
        bandRef: null,
      },
      {
        metric: 'Floor',
        home: ht?.floor ?? null,
        away: at?.floor ?? null,
        bandRef: floorMid,
      },
      {
        metric: 'Ceiling',
        home: ht?.ceiling ?? null,
        away: at?.ceiling ?? null,
        bandRef: ceilMid,
      },
    ];
  }, [match]);

  const hasPillarMetrics = useMemo(
    () => pillarChartData.some((d) => d.home !== null || d.away !== null),
    [pillarChartData]
  );

  const hasVolumeMetrics = useMemo(
    () => volumeChartData.some((d) => d.home !== null || d.away !== null || d.yellowsAvg !== null),
    [volumeChartData]
  );

  const hasOutputBandMetrics = useMemo(
    () =>
      outputBandData.some(
        (d) => (d.metric === 'Floor' || d.metric === 'Ceiling') && (d.home !== null || d.away !== null)
      ),
    [outputBandData]
  );

  const combinedChaos =
    match.home.tactical?.chaos_index !== null &&
    match.home.tactical?.chaos_index !== undefined &&
    match.away.tactical?.chaos_index !== null &&
    match.away.tactical?.chaos_index !== undefined
      ? ((match.home.tactical.chaos_index + match.away.tactical.chaos_index) / 2).toFixed(1)
      : match.predictionV2
        ? match.predictionV2.chaos_rating.toFixed(1)
        : '—';

  const probText = match.predictionV2
    ? `${Math.round(match.predictionV2.prob_home * 100)}% / ${Math.round(
        match.predictionV2.prob_draw * 100
      )}% / ${Math.round(match.predictionV2.prob_away * 100)}%`
    : 'Unavailable';

  const favoredLabel = match.predictionV2
    ? match.predictionV2.lambda_home !== null && match.predictionV2.lambda_away !== null
      ? `Proj xG ${match.predictionV2.lambda_home.toFixed(2)}–${match.predictionV2.lambda_away.toFixed(2)}`
      : match.predictionV2.favored === 'Home'
        ? `${match.home.team.tla} Favoured`
        : match.predictionV2.favored === 'Away'
          ? `${match.away.team.tla} Favoured`
          : 'Draw Lean'
    : 'No V2 forecast stored yet';

  const htText =
    match.half_time_home_score !== null && match.half_time_away_score !== null
      ? `HT ${match.half_time_home_score}–${match.half_time_away_score}`
      : 'HT —';

  const priorText =
    match.prior_home_score !== null && match.prior_away_score !== null
      ? `Prior ${match.prior_home_score}–${match.prior_away_score}`
      : match.is_promoted_replacement
        ? 'Promoted eq.'
        : 'Prior —';

  const tooltipStyle = {
    backgroundColor: tooltipBg,
    borderColor: tooltipBorder,
    borderRadius: '0.75rem',
    color: tooltipText,
    fontSize: '12px',
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
      {/* Header & Metadata Bar */}
      <div
        className={`border-b border-slate-200/90 bg-slate-50/80 px-4 ${
          compactHeader ? 'py-3.5 sm:px-5' : 'py-4 sm:px-6'
        } dark:border-slate-800/80 dark:bg-brand-stadium/70`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Matchup Title with Crests */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <GenericTeamCrest
                team={{
                  id: match.home.team.id,
                  name: match.home.team.name,
                  tla: match.home.team.tla,
                }}
                size={30}
              />
              <span className="text-base font-black tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {match.home.team.short_name}
              </span>
              <span className="hidden sm:inline font-mono text-xs font-bold text-sky-700 dark:text-sky-400">
                ({match.home.team.tla})
              </span>
            </div>

            <span className="rounded-lg border border-slate-300/80 bg-white px-2.5 py-0.5 font-mono text-xs font-black text-slate-800 dark:border-slate-700 dark:bg-brand-black dark:text-slate-100">
              {isPlayed ? `${match.home_score} – ${match.away_score}` : 'vs'}
            </span>

            <div className="flex items-center gap-2">
              <GenericTeamCrest
                team={{
                  id: match.away.team.id,
                  name: match.away.team.name,
                  tla: match.away.team.tla,
                }}
                size={30}
              />
              <span className="text-base font-black tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {match.away.team.short_name}
              </span>
              <span className="hidden sm:inline font-mono text-xs font-bold text-orange-700 dark:text-orange-400">
                ({match.away.team.tla})
              </span>
            </div>
          </div>

          {/* Status & Spotlight Tags */}
          <div className="flex flex-wrap items-center gap-2">
            {match.spotlightTag && (
              <span className="inline-flex items-center rounded-full border border-brand-cyan-day/35 bg-brand-cyan-day/10 px-2.5 py-0.5 text-[11px] font-bold text-brand-cyan-day dark:border-brand-cyan/35 dark:bg-brand-cyan/15 dark:text-brand-cyan">
                {match.spotlightTag}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider ${getStatusBadgeClasses(
                match.status
              )}`}
            >
              {match.status}
            </span>
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {match.season} • Matchweek {match.matchday}
          </span>
          <span>Kickoff: {formatKickoff(match.kickoff)}</span>
          <span className="font-mono">{htText}</span>
          <span className="font-mono">{priorText}</span>
          <span>
            Archetypes:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {match.home.tactical?.archetype || '—'}
            </strong>{' '}
            vs{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {match.away.tactical?.archetype || '—'}
            </strong>
          </span>
        </div>
      </div>

      {/* Top 6-KPI Strip */}
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:px-6 lg:grid-cols-6">
        {/* 1. Scoreline & HT (Cyan) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-cyan-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-cyan-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Scoreline &amp; HT
          </div>
          <div className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {isPlayed ? `${match.home_score}–${match.away_score}` : match.status}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            {htText} • {priorText}
          </div>
        </div>

        {/* 2. Points & Pace Swing (Rose) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-rose-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-rose-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Points &amp; Pace
          </div>
          <div className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {homePts !== null && awayPts !== null ? `+${homePts} / +${awayPts}` : '— / —'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            vs Base: {formatDelta(homePaceDelta)} / {formatDelta(awayPaceDelta)}
          </div>
        </div>

        {/* 3. Model Probs V2 (Orange) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-orange-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-orange-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Match Forecast
          </div>
          {match.predictionV2 ? (
            <>
              <div className="mt-1 font-mono text-sm font-black tabular-nums text-slate-900 sm:text-base dark:text-white">
                {probText}
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {favoredLabel}
              </div>
            </>
          ) : (
            <>
              <div className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                —
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {favoredLabel}
              </div>
            </>
          )}
        </div>

        {/* 4. xG & Chance Threat (Purple) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-purple-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-purple-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            xG &amp; Chance Threat
          </div>
          <div className="mt-1 font-mono text-base font-black tabular-nums text-slate-900 dark:text-white">
            {fmtNum(match.home.tactical?.xg_p90, 2)} vs {fmtNum(match.away.tactical?.xg_p90, 2)}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            xGA: {fmtNum(match.home.tactical?.xga_p90, 2)} vs {fmtNum(match.away.tactical?.xga_p90, 2)}
          </div>
        </div>

        {/* 5. Tactical Edge & Chaos (Emerald) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-emerald-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-emerald-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Edge &amp; Chaos
          </div>
          <div className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {match.predictionV2
              ? `${match.predictionV2.tactical_delta >= 0 ? '+' : ''}${match.predictionV2.tactical_delta.toFixed(1)}`
              : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            Chaos Index: {combinedChaos}
          </div>
        </div>

        {/* 6. Squad Availability (Amber) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-amber-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-amber-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Squad Availability
          </div>
          <div className="mt-1 font-mono text-base font-black tabular-nums text-slate-900 dark:text-white">
            {fmtPct(match.home.availability.available_minutes_share)} vs{' '}
            {fmtPct(match.away.availability.available_minutes_share)}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            Out: {fmtNum(match.home.availability.unavailable_players, 0)} /{' '}
            {fmtNum(match.away.availability.unavailable_players, 0)}
          </div>
        </div>
      </div>

      {/* Bottom 4 Feature Charts (2x2 Grid) */}
      <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:px-6 lg:grid-cols-2">
        {/* Chart 1: Season Points Trajectory */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Season Points Trajectory (GW 1–{match.matchday})
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Dashed = Prior Baseline
            </span>
          </div>
          <div className="h-56 w-full">
            {pointsChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pointsChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="gw"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="homePts"
                    name={`${match.home.team.tla} Pts`}
                    stroke={homeColor}
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="awayPts"
                    name={`${match.away.team.tla} Pts`}
                    stroke={awayColor}
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="homeBase"
                    name={`${match.home.team.tla} Base`}
                    stroke={homeColor}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="awayBase"
                    name={`${match.away.team.tla} Base`}
                    stroke={awayColor}
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                No trajectory snapshots available yet for this matchweek.
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Team Profile Pillars (0–100) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Team Profile Pillars (0–100)
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Free-Contract Indices
            </span>
          </div>
          <div className="h-56 w-full">
            {hasPillarMetrics ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pillarChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="pillar"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="home"
                    name={match.home.team.tla}
                    fill={homeColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="away"
                    name={match.away.team.tla}
                    fill={awayColor}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <TelemetryNullPlaceholder description="Team profile pillar indices will appear once club profiles are populated." />
            )}
          </div>
        </div>

        {/* Chart 3: Per-90 Volume & Discipline */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Per-90 Volume &amp; Discipline
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Bars = Club Rate • Dot = Yellows/90 Avg
            </span>
          </div>
          <div className="h-56 w-full">
            {hasVolumeMetrics ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={volumeChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="metric"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: '#eab308', fontSize: 11 }}
                    stroke={gridColor}
                    domain={[0, 'auto']}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="home"
                    name={match.home.team.tla}
                    fill={homeColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="away"
                    name={match.away.team.tla}
                    fill={awayColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="yellowsAvg"
                    name="Yellows/90 Avg"
                    stroke="#eab308"
                    strokeWidth={2}
                    dot={{ r: 4, fill: '#eab308' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <TelemetryNullPlaceholder description="Per-90 shots, SOT, corners, and fouls rates will appear once CSV & FPL telemetry are populated." />
            )}
          </div>
        </div>

        {/* Chart 4: Scoring Output & Model Band */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Scoring Output &amp; Model Band
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Goals, xG For &amp; Floor/Ceil
            </span>
          </div>
          <div className="h-56 w-full">
            {hasOutputBandMetrics ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={outputBandData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis
                    dataKey="metric"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    stroke={gridColor}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="home"
                    name={match.home.team.tla}
                    fill={homeColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="away"
                    name={match.away.team.tla}
                    fill={awayColor}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="bandRef"
                    name="Rating Midpoint"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <TelemetryNullPlaceholder description="Scoring output and model Floor/Ceiling band will appear once club profiles are populated." />
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default MatchTelemetryCard;
