import React from 'react';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface MatchMetricsTableProps {
  match: MatchTelemetryData;
}

type CompareMode = 'higher' | 'lower' | 'neutral';
type CellTone = 'green' | 'red' | 'amber' | 'neutral';

interface ComparisonRow {
  label: string;
  subtitle?: string;
  homeDisplay: string;
  awayDisplay: string;
  homeNum: number | null;
  awayNum: number | null;
  mode: CompareMode;
  isSummary?: boolean;
}

function fmt(val: string | number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return '—';
    return digits === 0 ? String(Math.round(val)) : val.toFixed(digits);
  }
  return String(val);
}

function fmtPct(share: number | null | undefined): string {
  if (share === null || share === undefined || Number.isNaN(share)) return '—';
  return `${Math.round(share * 100)}%`;
}

function resolveTones(
  homeNum: number | null,
  awayNum: number | null,
  mode: CompareMode
): { homeTone: CellTone; awayTone: CellTone } {
  if (mode === 'neutral' || homeNum === null || awayNum === null) {
    return { homeTone: 'neutral', awayTone: 'neutral' };
  }
  if (Math.abs(homeNum - awayNum) < 1e-9) {
    return { homeTone: 'amber', awayTone: 'amber' };
  }
  const homeHigher = homeNum > awayNum;
  if (mode === 'higher') {
    return homeHigher
      ? { homeTone: 'green', awayTone: 'red' }
      : { homeTone: 'red', awayTone: 'green' };
  }
  // mode === 'lower' (inverted)
  return homeHigher
    ? { homeTone: 'red', awayTone: 'green' }
    : { homeTone: 'green', awayTone: 'red' };
}

function getToneClasses(tone: CellTone): string {
  switch (tone) {
    case 'green':
      return 'bg-emerald-50/90 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';
    case 'red':
      return 'bg-rose-50/90 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200';
    case 'amber':
      return 'bg-amber-50/90 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200';
    default:
      return 'text-slate-900 dark:text-slate-100';
  }
}

export const MatchMetricsTable: React.FC<MatchMetricsTableProps> = ({ match }) => {
  const hTac = match.home.tactical;
  const aTac = match.away.tactical;
  const hTraj = match.home.trajectoryAtMatchday ?? match.home.latestTrajectory;
  const aTraj = match.away.trajectoryAtMatchday ?? match.away.latestTrajectory;
  const hAvail = match.home.availability;
  const aAvail = match.away.availability;
  const pred = match.predictionV2;

  const restScopeTag =
    pred?.rest_scope === 'PL_CL'
      ? 'PL/CL'
      : pred?.rest_scope === 'PL_ONLY'
        ? 'PL only'
        : undefined;

  const drawPctText =
    pred !== null && !Number.isNaN(pred.prob_draw)
      ? `Draw ${Math.round(pred.prob_draw * 100)}%`
      : undefined;

  const rows: ComparisonRow[] = [
    {
      label: 'Season Points',
      homeDisplay: fmt(hTraj?.cumulative_points, 0),
      awayDisplay: fmt(aTraj?.cumulative_points, 0),
      homeNum: hTraj?.cumulative_points ?? null,
      awayNum: aTraj?.cumulative_points ?? null,
      mode: 'higher',
    },
    {
      label: 'Goals Scored',
      homeDisplay: fmt(hTraj?.cumulative_goals_for, 0),
      awayDisplay: fmt(aTraj?.cumulative_goals_for, 0),
      homeNum: hTraj?.cumulative_goals_for ?? null,
      awayNum: aTraj?.cumulative_goals_for ?? null,
      mode: 'higher',
    },
    {
      label: 'xG',
      homeDisplay: fmt(match.home.seasonXgTotals.xg_total, 2),
      awayDisplay: fmt(match.away.seasonXgTotals.xg_total, 2),
      homeNum: match.home.seasonXgTotals.xg_total,
      awayNum: match.away.seasonXgTotals.xg_total,
      mode: 'higher',
    },
    {
      label: 'Goals Conceded',
      homeDisplay: fmt(hTraj?.cumulative_goals_against, 0),
      awayDisplay: fmt(aTraj?.cumulative_goals_against, 0),
      homeNum: hTraj?.cumulative_goals_against ?? null,
      awayNum: aTraj?.cumulative_goals_against ?? null,
      mode: 'lower',
    },
    {
      label: 'xGA',
      homeDisplay: fmt(match.home.seasonXgTotals.xga_total, 2),
      awayDisplay: fmt(match.away.seasonXgTotals.xga_total, 2),
      homeNum: match.home.seasonXgTotals.xga_total,
      awayNum: match.away.seasonXgTotals.xga_total,
      mode: 'lower',
    },
    {
      label: 'Tactical Archetype',
      homeDisplay: fmt(hTac?.archetype),
      awayDisplay: fmt(aTac?.archetype),
      homeNum: null,
      awayNum: null,
      mode: 'neutral',
    },
    {
      label: 'Corners per 90',
      homeDisplay: fmt(hTac?.corners_p90, 1),
      awayDisplay: fmt(aTac?.corners_p90, 1),
      homeNum: hTac?.corners_p90 ?? null,
      awayNum: aTac?.corners_p90 ?? null,
      mode: 'higher',
    },
    {
      label: 'Fouls per 90',
      homeDisplay: fmt(hTac?.fouls_p90, 1),
      awayDisplay: fmt(aTac?.fouls_p90, 1),
      homeNum: hTac?.fouls_p90 ?? null,
      awayNum: aTac?.fouls_p90 ?? null,
      mode: 'lower',
    },
    {
      label: 'Rest Days',
      subtitle: restScopeTag,
      homeDisplay:
        pred?.home_rest_days !== null && pred?.home_rest_days !== undefined
          ? `${pred.home_rest_days.toFixed(1)}d${pred.home_fatigued ? ' (Short)' : ''}`
          : '—',
      awayDisplay:
        pred?.away_rest_days !== null && pred?.away_rest_days !== undefined
          ? `${pred.away_rest_days.toFixed(1)}d${pred.away_fatigued ? ' (Short)' : ''}`
          : '—',
      homeNum: pred?.home_rest_days ?? null,
      awayNum: pred?.away_rest_days ?? null,
      mode: 'higher',
    },
    {
      label: 'Squad Availability',
      homeDisplay:
        hAvail.available_minutes_share !== null
          ? `${fmtPct(hAvail.available_minutes_share)} (${fmt(hAvail.unavailable_players, 0)} out)`
          : '—',
      awayDisplay:
        aAvail.available_minutes_share !== null
          ? `${fmtPct(aAvail.available_minutes_share)} (${fmt(aAvail.unavailable_players, 0)} out)`
          : '—',
      homeNum: hAvail.available_minutes_share,
      awayNum: aAvail.available_minutes_share,
      mode: 'higher',
    },
    {
      label: 'Win Probability',
      subtitle: drawPctText,
      homeDisplay: pred ? `${Math.round(pred.prob_home * 100)}%` : '—',
      awayDisplay: pred ? `${Math.round(pred.prob_away * 100)}%` : '—',
      homeNum: pred ? Math.round(pred.prob_home * 100) : null,
      awayNum: pred ? Math.round(pred.prob_away * 100) : null,
      mode: 'higher',
      isSummary: true,
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/90 dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-brand-stadium/70">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
          Head-to-Head Comparison
        </h4>
        <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            Edge
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
            Level
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-600 dark:bg-rose-400" />
            Behind
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600 dark:border-slate-800 dark:bg-brand-stadium/40 dark:text-slate-400">
              <th className="px-4 py-2.5 font-bold uppercase tracking-wider">Metric</th>
              <th className="px-4 py-2.5 text-right font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                {match.home.team.short_name} (Home)
              </th>
              <th className="px-4 py-2.5 text-right font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400">
                {match.away.team.short_name} (Away)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {rows.map((r) => {
              const { homeTone, awayTone } = resolveTones(r.homeNum, r.awayNum, r.mode);

              return (
                <tr
                  key={r.label}
                  className={
                    r.isSummary
                      ? 'border-t-2 border-slate-300 dark:border-slate-700 font-bold'
                      : 'transition-colors hover:bg-slate-50/60 dark:hover:bg-brand-stadium/30'
                  }
                >
                  <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={r.isSummary ? 'font-bold' : ''}>{r.label}</span>
                      {r.subtitle && (
                        <span className="rounded-full border border-slate-300/80 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {r.subtitle}
                        </span>
                      )}
                    </div>
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums transition-colors ${getToneClasses(
                      homeTone
                    )}`}
                  >
                    {r.homeDisplay}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums transition-colors ${getToneClasses(
                      awayTone
                    )}`}
                  >
                    {r.awayDisplay}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MatchMetricsTable;
