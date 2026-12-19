import React from 'react';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface MatchMetricsTableProps {
  match: MatchTelemetryData;
}

function fmt(val: string | number | null | undefined, digits = 1): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return '—';
    return Number.isInteger(val) && digits === 0 ? String(val) : val.toFixed(digits);
  }
  return String(val);
}

function fmtSignedDelta(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val > 0 ? `+${val}` : String(val);
}

function fmtPct(share: number | null | undefined): string {
  if (share === null || share === undefined || Number.isNaN(share)) return '—';
  return `${Math.round(share * 100)}%`;
}

export const MatchMetricsTable: React.FC<MatchMetricsTableProps> = ({ match }) => {
  const hTac = match.home.tactical;
  const aTac = match.away.tactical;
  const hTraj = match.home.trajectoryAtMatchday;
  const aTraj = match.away.trajectoryAtMatchday;
  const hAvail = match.home.availability;
  const aAvail = match.away.availability;
  const pred = match.predictionV2;
  const hasTacticalData = Boolean(hTac || aTac);

  const homePaceDelta =
    hTraj && hTraj.baseline_points !== null
      ? hTraj.cumulative_points - hTraj.baseline_points
      : null;
  const awayPaceDelta =
    aTraj && aTraj.baseline_points !== null
      ? aTraj.cumulative_points - aTraj.baseline_points
      : null;

  const restScopeLabel =
    pred?.rest_scope === 'PL_CL'
      ? 'Rest Days (PL/CL)'
      : pred?.rest_scope === 'PL_ONLY'
        ? 'Rest Days (PL)'
        : 'Rest Days (PL/CL)';

  const rows: { label: string; homeVal: string; awayVal: string }[] = [
    {
      label: 'Season Points (Cum.)',
      homeVal: fmt(hTraj?.cumulative_points, 0),
      awayVal: fmt(aTraj?.cumulative_points, 0),
    },
    {
      label: 'Season GF / GA',
      homeVal:
        hTraj !== null
          ? `${fmt(hTraj.cumulative_goals_for, 0)} / ${fmt(hTraj.cumulative_goals_against, 0)}`
          : '—',
      awayVal:
        aTraj !== null
          ? `${fmt(aTraj.cumulative_goals_for, 0)} / ${fmt(aTraj.cumulative_goals_against, 0)}`
          : '—',
    },
    {
      label: 'Pace Delta vs Baseline',
      homeVal: fmtSignedDelta(homePaceDelta),
      awayVal: fmtSignedDelta(awayPaceDelta),
    },
    {
      label: 'Prior-Season Fixture Score',
      homeVal: fmt(match.prior_home_score, 0),
      awayVal: fmt(match.prior_away_score, 0),
    },
    {
      label: 'Dixon-Coles Win Probability',
      homeVal: pred ? `${Math.round(pred.prob_home * 100)}%` : '—',
      awayVal: pred ? `${Math.round(pred.prob_away * 100)}%` : '—',
    },
    {
      label: 'Projected xG (λ)',
      homeVal: fmt(pred?.lambda_home, 2),
      awayVal: fmt(pred?.lambda_away, 2),
    },
    {
      label: 'Form Score (0–100)',
      homeVal: fmt(pred?.home_form ?? hTac?.form_score, 1),
      awayVal: fmt(pred?.away_form ?? aTac?.form_score, 1),
    },
    {
      label: 'Quality Floor / Ceiling',
      homeVal:
        hTac?.floor !== null &&
        hTac?.floor !== undefined &&
        hTac?.ceiling !== null &&
        hTac?.ceiling !== undefined
          ? `${fmt(hTac.floor, 1)} – ${fmt(hTac.ceiling, 1)}`
          : '—',
      awayVal:
        aTac?.floor !== null &&
        aTac?.floor !== undefined &&
        aTac?.ceiling !== null &&
        aTac?.ceiling !== undefined
          ? `${fmt(aTac.floor, 1)} – ${fmt(aTac.ceiling, 1)}`
          : '—',
    },
    {
      label: 'Tactical Archetype',
      homeVal: fmt(hTac?.archetype),
      awayVal: fmt(aTac?.archetype),
    },
    {
      label: 'Matches Played (xG / CSV)',
      homeVal:
        hTac?.xg_matches_played !== null && hTac?.csv_matches_played !== null
          ? `${fmt(hTac?.xg_matches_played, 0)} / ${fmt(hTac?.csv_matches_played, 0)}`
          : fmt(hTac?.matches_played, 0),
      awayVal:
        aTac?.xg_matches_played !== null && aTac?.csv_matches_played !== null
          ? `${fmt(aTac?.xg_matches_played, 0)} / ${fmt(aTac?.csv_matches_played, 0)}`
          : fmt(aTac?.matches_played, 0),
    },
    {
      label: 'xG /90 | xGA /90',
      homeVal:
        hTac?.xg_p90 !== null || hTac?.xga_p90 !== null
          ? `${fmt(hTac?.xg_p90, 2)} | ${fmt(hTac?.xga_p90, 2)}`
          : '—',
      awayVal:
        aTac?.xg_p90 !== null || aTac?.xga_p90 !== null
          ? `${fmt(aTac?.xg_p90, 2)} | ${fmt(aTac?.xga_p90, 2)}`
          : '—',
    },
    {
      label: 'Shots /90 | SOT /90',
      homeVal:
        hTac?.shots_p90 !== null || hTac?.sot_p90 !== null
          ? `${fmt(hTac?.shots_p90, 1)} | ${fmt(hTac?.sot_p90, 1)}`
          : '—',
      awayVal:
        aTac?.shots_p90 !== null || aTac?.sot_p90 !== null
          ? `${fmt(aTac?.shots_p90, 1)} | ${fmt(aTac?.sot_p90, 1)}`
          : '—',
    },
    {
      label: 'Corners /90 | Saves /90',
      homeVal:
        hTac?.corners_p90 !== null || hTac?.saves_p90 !== null
          ? `${fmt(hTac?.corners_p90, 1)} | ${fmt(hTac?.saves_p90, 1)}`
          : '—',
      awayVal:
        aTac?.corners_p90 !== null || aTac?.saves_p90 !== null
          ? `${fmt(aTac?.corners_p90, 1)} | ${fmt(aTac?.saves_p90, 1)}`
          : '—',
    },
    {
      label: 'Fouls /90 | Yellows /90',
      homeVal:
        hTac?.fouls_p90 !== null || hTac?.yellows_p90 !== null
          ? `${fmt(hTac?.fouls_p90, 1)} | ${fmt(hTac?.yellows_p90, 2)}`
          : '—',
      awayVal:
        aTac?.fouls_p90 !== null || aTac?.yellows_p90 !== null
          ? `${fmt(aTac?.fouls_p90, 1)} | ${fmt(aTac?.yellows_p90, 2)}`
          : '—',
    },
    {
      label: restScopeLabel,
      homeVal:
        pred?.home_rest_days !== null && pred?.home_rest_days !== undefined
          ? `${pred.home_rest_days.toFixed(1)}d${pred.home_fatigued ? ' (Short)' : ''}`
          : '—',
      awayVal:
        pred?.away_rest_days !== null && pred?.away_rest_days !== undefined
          ? `${pred.away_rest_days.toFixed(1)}d${pred.away_fatigued ? ' (Short)' : ''}`
          : '—',
    },
    {
      label: 'Squad Availability',
      homeVal:
        hAvail.available_minutes_share !== null
          ? `${fmtPct(hAvail.available_minutes_share)} (${fmt(hAvail.unavailable_players, 0)} out)`
          : '—',
      awayVal:
        aAvail.available_minutes_share !== null
          ? `${fmtPct(aAvail.available_minutes_share)} (${fmt(aAvail.unavailable_players, 0)} out)`
          : '—',
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/85 dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-brand-stadium/70">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
          Detailed Match &amp; Club Metrics
        </h4>
        {!hasTacticalData && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            Club profile metrics pending
          </span>
        )}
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
            {rows.map((r) => (
              <tr
                key={r.label}
                className="transition-colors hover:bg-slate-50/80 dark:hover:bg-brand-stadium/40"
              >
                <td className="px-4 py-2 font-medium text-slate-700 dark:text-slate-300">
                  {r.label}
                </td>
                <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {r.homeVal}
                </td>
                <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {r.awayVal}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MatchMetricsTable;
