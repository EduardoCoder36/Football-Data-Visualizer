import React from 'react';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface MatchMetricsTableProps {
  match: MatchTelemetryData;
}

function fmt(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return '—';
    return Number.isInteger(val) ? String(val) : val.toFixed(1);
  }
  return String(val);
}

function fmtSignedDelta(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val > 0 ? `+${val}` : String(val);
}

export const MatchMetricsTable: React.FC<MatchMetricsTableProps> = ({ match }) => {
  const hTac = match.home.tactical;
  const aTac = match.away.tactical;
  const hTraj = match.home.trajectoryAtMatchday;
  const aTraj = match.away.trajectoryAtMatchday;
  const hasTacticalData = Boolean(hTac || aTac);

  const homePaceDelta =
    hTraj && hTraj.baseline_points !== null
      ? hTraj.cumulative_points - hTraj.baseline_points
      : null;
  const awayPaceDelta =
    aTraj && aTraj.baseline_points !== null
      ? aTraj.cumulative_points - aTraj.baseline_points
      : null;

  const rows: { label: string; homeVal: string; awayVal: string }[] = [
    {
      label: 'Season Points (Cum.)',
      homeVal: fmt(hTraj?.cumulative_points),
      awayVal: fmt(aTraj?.cumulative_points),
    },
    {
      label: 'Season GF / GA',
      homeVal:
        hTraj !== null
          ? `${fmt(hTraj.cumulative_goals_for)} / ${fmt(hTraj.cumulative_goals_against)}`
          : '—',
      awayVal:
        aTraj !== null
          ? `${fmt(aTraj.cumulative_goals_for)} / ${fmt(aTraj.cumulative_goals_against)}`
          : '—',
    },
    {
      label: 'Pace Delta vs Baseline',
      homeVal: fmtSignedDelta(homePaceDelta),
      awayVal: fmtSignedDelta(awayPaceDelta),
    },
    {
      label: 'Same-Opponent Points (Cum.)',
      homeVal: fmt(hTraj?.same_opponent_points),
      awayVal: fmt(aTraj?.same_opponent_points),
    },
    {
      label: 'Same-Opponent GF / GA',
      homeVal:
        hTraj?.same_opponent_goals_for !== null &&
        hTraj?.same_opponent_goals_for !== undefined &&
        hTraj?.same_opponent_goals_against !== null &&
        hTraj?.same_opponent_goals_against !== undefined
          ? `${fmt(hTraj.same_opponent_goals_for)} / ${fmt(hTraj.same_opponent_goals_against)}`
          : '—',
      awayVal:
        aTraj?.same_opponent_goals_for !== null &&
        aTraj?.same_opponent_goals_for !== undefined &&
        aTraj?.same_opponent_goals_against !== null &&
        aTraj?.same_opponent_goals_against !== undefined
          ? `${fmt(aTraj.same_opponent_goals_for)} / ${fmt(aTraj.same_opponent_goals_against)}`
          : '—',
    },
    {
      label: 'Prior-Season Fixture Score',
      homeVal: fmt(match.prior_home_score),
      awayVal: fmt(match.prior_away_score),
    },
    {
      label: 'V2 Win Probability',
      homeVal: match.predictionV2
        ? `${Math.round(match.predictionV2.prob_home * 100)}%`
        : '—',
      awayVal: match.predictionV2
        ? `${Math.round(match.predictionV2.prob_away * 100)}%`
        : '—',
    },
    {
      label: 'Matches Played (Profile)',
      homeVal: fmt(hTac?.matches_played),
      awayVal: fmt(aTac?.matches_played),
    },
    {
      label: 'Tactical Archetype',
      homeVal: fmt(hTac?.archetype),
      awayVal: fmt(aTac?.archetype),
    },
    {
      label: 'Quality Floor / Ceiling',
      homeVal:
        hTac?.floor !== null && hTac?.floor !== undefined && hTac?.ceiling !== null && hTac?.ceiling !== undefined
          ? `${fmt(hTac.floor)} – ${fmt(hTac.ceiling)}`
          : '—',
      awayVal:
        aTac?.floor !== null && aTac?.floor !== undefined && aTac?.ceiling !== null && aTac?.ceiling !== undefined
          ? `${fmt(aTac.floor)} – ${fmt(aTac.ceiling)}`
          : '—',
    },
    {
      label: 'Tackles Won',
      homeVal: fmt(hTac?.tackles_won),
      awayVal: fmt(aTac?.tackles_won),
    },
    {
      label: 'Interceptions',
      homeVal: fmt(hTac?.interceptions),
      awayVal: fmt(aTac?.interceptions),
    },
    {
      label: 'Crosses',
      homeVal: fmt(hTac?.crosses),
      awayVal: fmt(aTac?.crosses),
    },
    {
      label: 'Fouls Committed',
      homeVal: fmt(hTac?.fouls),
      awayVal: fmt(aTac?.fouls),
    },
    {
      label: 'Yellow Cards',
      homeVal: fmt(hTac?.yellow_cards),
      awayVal: fmt(aTac?.yellow_cards),
    },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm shadow-slate-900/[0.03] dark:border-slate-800/90 dark:bg-brand-black/85 dark:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-brand-stadium/70">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
          Detailed Match &amp; Club Metrics
        </h4>
        {(!hasTacticalData || !match.predictionV2) && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-300">
            Tactical &amp; V2 prediction fields unavailable during rebuild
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
