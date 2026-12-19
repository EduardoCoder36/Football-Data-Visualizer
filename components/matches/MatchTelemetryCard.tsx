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

function fmtNum(val: number | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return `${Number.isInteger(val) ? val : val.toFixed(1)}${suffix}`;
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

function TelemetryRebuildPlaceholder({ description }: { description: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300/90 bg-white/75 px-4 py-6 text-center dark:border-slate-700/80 dark:bg-brand-black/50">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
        Unavailable during V2 rebuild
      </span>
      <p className="mt-2 max-w-[240px] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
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

  // Chart 1: Season Points Trajectory up to fixture matchday (or latest available)
  const pointsChartData = useMemo(() => {
    return match.trajectorySeries.map((pt) => ({
      gw: pt.games_played,
      homePts: pt.home_points,
      awayPts: pt.away_points,
      homeBase: pt.home_baseline_points,
      awayBase: pt.away_baseline_points,
    }));
  }, [match.trajectorySeries]);

  // Chart 2: Tactical Pillar Clash
  const pillarChartData = useMemo(() => {
    const ht = match.home.tactical;
    const at = match.away.tactical;
    return [
      {
        pillar: 'Control',
        home: ht?.score_control ?? 0,
        away: at?.score_control ?? 0,
      },
      {
        pillar: 'Transition',
        home: ht?.score_transition ?? 0,
        away: at?.score_transition ?? 0,
      },
      {
        pillar: 'Direct',
        home: ht?.score_direct ?? 0,
        away: at?.score_direct ?? 0,
      },
      {
        pillar: 'Possession',
        home: ht?.possession ?? 0,
        away: at?.possession ?? 0,
      },
      {
        pillar: 'Chaos',
        home: ht?.chaos_index ?? 0,
        away: at?.chaos_index ?? 0,
      },
    ];
  }, [match.home.tactical, match.away.tactical]);

  // Chart 3: Per-90 Pressing & Discipline (ComposedChart: Bars for p90, Line for Yellow Cards/match or total)
  const pressingChartData = useMemo(() => {
    const ht = match.home.tactical;
    const at = match.away.tactical;
    const homeMp = ht?.matches_played && ht.matches_played > 0 ? ht.matches_played : 1;
    const awayMp = at?.matches_played && at.matches_played > 0 ? at.matches_played : 1;

    return [
      {
        metric: 'Tkl+Int /90',
        home: ht?.tkl_int_p90 ?? 0,
        away: at?.tkl_int_p90 ?? 0,
        cardsPerMatch: 0,
      },
      {
        metric: 'Crosses /90',
        home: ht?.crosses_p90 ?? 0,
        away: at?.crosses_p90 ?? 0,
        cardsPerMatch: 0,
      },
      {
        metric: 'Fouls /90',
        home: ht?.fouls_p90 ?? 0,
        away: at?.fouls_p90 ?? 0,
        cardsPerMatch: 0,
      },
      {
        metric: 'Yellows /90',
        home: ht?.yellow_cards !== null && ht?.yellow_cards !== undefined ? Number((ht.yellow_cards / homeMp).toFixed(2)) : 0,
        away: at?.yellow_cards !== null && at?.yellow_cards !== undefined ? Number((at.yellow_cards / awayMp).toFixed(2)) : 0,
        cardsPerMatch:
          Number(
            (
              ((ht?.yellow_cards ?? 0) / homeMp + (at?.yellow_cards ?? 0) / awayMp) /
              2
            ).toFixed(2)
          ),
      },
    ];
  }, [match.home.tactical, match.away.tactical]);

  // Chart 4: Attacking Output & Rating Ceiling
  const outputRatingData = useMemo(() => {
    const hTraj = match.home.trajectoryAtMatchday ?? match.home.latestTrajectory;
    const aTraj = match.away.trajectoryAtMatchday ?? match.away.latestTrajectory;
    const ht = match.home.tactical;
    const at = match.away.tactical;

    return [
      {
        metric: 'Goals For',
        home: hTraj?.cumulative_goals_for ?? ht?.goals_scored ?? 0,
        away: aTraj?.cumulative_goals_for ?? at?.goals_scored ?? 0,
        ceilingRef: null,
      },
      {
        metric: 'Goals Agst',
        home: hTraj?.cumulative_goals_against ?? 0,
        away: aTraj?.cumulative_goals_against ?? 0,
        ceilingRef: null,
      },
      {
        metric: 'Floor',
        home: ht?.floor ?? 0,
        away: at?.floor ?? 0,
        ceilingRef: Number((((ht?.floor ?? 0) + (at?.floor ?? 0)) / 2).toFixed(1)),
      },
      {
        metric: 'Ceiling',
        home: ht?.ceiling ?? 0,
        away: at?.ceiling ?? 0,
        ceilingRef: Number((((ht?.ceiling ?? 0) + (at?.ceiling ?? 0)) / 2).toFixed(1)),
      },
      {
        metric: 'Top FM OVR',
        home: match.home.squadFm.topRating ?? 0,
        away: match.away.squadFm.topRating ?? 0,
        ceilingRef: Number(
          (
            ((match.home.squadFm.topRating ?? 0) + (match.away.squadFm.topRating ?? 0)) /
            2
          ).toFixed(1)
        ),
      },
    ];
  }, [match]);

  const hasTacticalProfiles = Boolean(match.home.tactical || match.away.tactical);

  const hasPillarMetrics = Boolean(
    hasTacticalProfiles &&
      [
        match.home.tactical?.score_control,
        match.away.tactical?.score_control,
        match.home.tactical?.score_transition,
        match.away.tactical?.score_transition,
        match.home.tactical?.score_direct,
        match.away.tactical?.score_direct,
        match.home.tactical?.possession,
        match.away.tactical?.possession,
        match.home.tactical?.chaos_index,
        match.away.tactical?.chaos_index,
      ].some((v) => v !== null && v !== undefined)
  );

  const hasPressingMetrics = Boolean(
    hasTacticalProfiles &&
      [
        match.home.tactical?.tkl_int_p90,
        match.away.tactical?.tkl_int_p90,
        match.home.tactical?.crosses_p90,
        match.away.tactical?.crosses_p90,
        match.home.tactical?.fouls_p90,
        match.away.tactical?.fouls_p90,
        match.home.tactical?.yellow_cards,
        match.away.tactical?.yellow_cards,
      ].some((v) => v !== null && v !== undefined)
  );

  const hasRatingCeilingMetrics = Boolean(
    hasTacticalProfiles &&
      [
        match.home.tactical?.floor,
        match.away.tactical?.floor,
        match.home.tactical?.ceiling,
        match.away.tactical?.ceiling,
      ].some((v) => v !== null && v !== undefined)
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
    : 'Rebuilding';

  const favoredLabel = match.predictionV2
    ? match.predictionV2.favored === 'Home'
      ? `${match.home.team.tla} Favoured`
      : match.predictionV2.favored === 'Away'
        ? `${match.away.team.tla} Favoured`
        : 'Draw Lean'
    : 'V2 Forecast unavailable during rebuild';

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
            {!match.predictionV2 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                V2 Forecast unavailable during rebuild
              </span>
            )}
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

        {/* 3. Model Probabilities V2 (Orange) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-orange-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-orange-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Model Probs (V2)
          </div>
          {match.predictionV2 ? (
            <>
              <div className="mt-1 font-mono text-sm font-black tabular-nums text-slate-900 sm:text-base dark:text-white">
                {probText}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {favoredLabel}
              </div>
            </>
          ) : (
            <>
              <div className="mt-1 text-xs font-bold text-amber-800 dark:text-amber-300">
                Unavailable
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                {favoredLabel}
              </div>
            </>
          )}
        </div>

        {/* 4. Possession & Control (Purple) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-purple-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-purple-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Possession &amp; Ctrl
          </div>
          <div className="mt-1 font-mono text-base font-black tabular-nums text-slate-900 dark:text-white">
            {fmtNum(match.home.tactical?.possession, '%')} vs{' '}
            {fmtNum(match.away.tactical?.possession, '%')}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            Ctrl: {fmtNum(match.home.tactical?.score_control)} vs{' '}
            {fmtNum(match.away.tactical?.score_control)}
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

        {/* 6. Squad FM Rating (Amber) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 border-t-2 border-t-amber-500 dark:border-slate-800 dark:bg-brand-stadium/60 dark:border-t-amber-400">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Squad FM Rating
          </div>
          <div className="mt-1 font-mono text-base font-black tabular-nums text-slate-900 dark:text-white">
            {fmtNum(match.home.squadFm.avgRating)} vs {fmtNum(match.away.squadFm.avgRating)}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
            Top: {fmtNum(match.home.squadFm.topRating)} / {fmtNum(match.away.squadFm.topRating)}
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

        {/* Chart 2: Tactical Pillar Clash */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Tactical Pillar Clash
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              0–100 Index Scale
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
              <TelemetryRebuildPlaceholder description="Tactical pillar clash indices are being rebuilt on clean V2 club profiles." />
            )}
          </div>
        </div>

        {/* Chart 3: Per-90 Pressing & Discipline */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Per-90 Pressing &amp; Discipline
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Bars = Club Rate • Line = Avg
            </span>
          </div>
          <div className="h-56 w-full">
            {hasPressingMetrics ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={pressingChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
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
                    dataKey="cardsPerMatch"
                    name="Cards/90 Avg"
                    stroke="#eab308"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <TelemetryRebuildPlaceholder description="Per-90 pressing, crosses, and discipline rates are temporarily unavailable during the V2 rebuild." />
            )}
          </div>
        </div>

        {/* Chart 4: Attacking Output & Rating Ceiling */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-brand-stadium/40">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Attacking Output &amp; Rating Ceiling
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Goals, Floor/Ceil &amp; FM OVR
            </span>
          </div>
          <div className="h-56 w-full">
            {hasRatingCeilingMetrics ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={outputRatingData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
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
                    dataKey="ceilingRef"
                    name="Rating Midpoint"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <TelemetryRebuildPlaceholder description="Club floor and ceiling ratings are being recalibrated as part of the V2 data rebuild." />
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default MatchTelemetryCard;
