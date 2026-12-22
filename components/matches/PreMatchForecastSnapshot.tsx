'use client';

import React from 'react';
import { MatchTelemetryData } from '@/lib/queries/matches';

export interface PreMatchForecastSnapshotProps {
  match: MatchTelemetryData;
}

export const PreMatchForecastSnapshot: React.FC<PreMatchForecastSnapshotProps> = ({ match }) => {
  const pred = match.predictionV2;

  if (!pred) {
    return (
      <section
        aria-label="Pre-match forecast snapshot unavailable"
        className="rounded-2xl border border-slate-300/80 bg-white/95 px-4 py-4 shadow-sm sm:px-5 dark:border-slate-800/90 dark:bg-brand-black/85 dark:shadow-none"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            Pre-Match Forecast
          </span>
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Locked Forecast Snapshot Unavailable
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Saved pre-kickoff probability snapshots began in Matchweek 16. The pre-kickoff form
          cards, rolling trends, and venue splits below still show each club&apos;s exact profile
          entering kickoff.
        </p>
      </section>
    );
  }

  const pH = Math.round(pred.prob_home * 100);
  const pD = Math.round(pred.prob_draw * 100);
  const pA = Math.max(0, 100 - pH - pD);

  const hasScore = match.home_score !== null && match.away_score !== null;
  let actualOutcome: 'Home' | 'Draw' | 'Away' | null = null;
  if (hasScore) {
    if (match.home_score! > match.away_score!) actualOutcome = 'Home';
    else if (match.home_score! < match.away_score!) actualOutcome = 'Away';
    else actualOutcome = 'Draw';
  }

  const isTopPickHit = actualOutcome !== null && actualOutcome === pred.favored;
  const isDoubleChanceHit =
    actualOutcome !== null &&
    (isTopPickHit ||
      (pred.favored === 'Home' && actualOutcome === 'Draw') ||
      (pred.favored === 'Away' && actualOutcome === 'Draw') ||
      (pred.favored === 'Draw' && (actualOutcome === 'Home' || actualOutcome === 'Away')));

  const verdictLabel = !actualOutcome
    ? 'Locked Forecast'
    : isTopPickHit
    ? 'Top Pick Hit'
    : isDoubleChanceHit
    ? 'Double Chance Hit'
    : 'Against Forecast';

  const verdictClasses = !actualOutcome
    ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-950/50 dark:text-sky-200'
    : isTopPickHit
    ? 'border-emerald-700/25 bg-emerald-100 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-500/20 dark:text-emerald-200'
    : isDoubleChanceHit
    ? 'border-amber-700/25 bg-amber-100 text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-200'
    : 'border-rose-700/25 bg-rose-100 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-200';

  const projHome =
    pred.lambda_home !== null && Number.isFinite(pred.lambda_home)
      ? pred.lambda_home.toFixed(2)
      : '—';
  const projAway =
    pred.lambda_away !== null && Number.isFinite(pred.lambda_away)
      ? pred.lambda_away.toFixed(2)
      : '—';

  const actXgHome =
    match.home.rawStats?.expected_goals !== null &&
    match.home.rawStats?.expected_goals !== undefined
      ? match.home.rawStats.expected_goals.toFixed(2)
      : null;
  const actXgAway =
    match.away.rawStats?.expected_goals !== null &&
    match.away.rawStats?.expected_goals !== undefined
      ? match.away.rawStats.expected_goals.toFixed(2)
      : null;

  const predictedLabel =
    pred.favored === 'Home'
      ? `${match.home.team.tla} Win`
      : pred.favored === 'Away'
      ? `${match.away.team.tla} Win`
      : 'Draw';

  return (
    <section
      aria-label="Locked pre-match forecast snapshot"
      className="rounded-2xl border border-brand-cyan-day/30 bg-white/95 p-4 shadow-sm sm:p-5 dark:border-brand-cyan/30 dark:bg-brand-black/90 dark:shadow-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
            Pre-Match Forecast Snapshot
          </span>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Locked before kickoff · Top pick: <strong className="text-slate-900 dark:text-white">{predictedLabel}</strong>
          </span>
        </div>

        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${verdictClasses}`}
        >
          {verdictLabel}
        </span>
      </div>

      {/* Projected vs Actual Grid */}
      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2.5 text-center dark:border-slate-800 dark:bg-brand-stadium/60">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Projected Expected Goals (xG)
          </dt>
          <dd className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {projHome} – {projAway}
          </dd>
          <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
            {match.home.team.tla} vs {match.away.team.tla}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2.5 text-center dark:border-slate-800 dark:bg-brand-stadium/60">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Final Score
          </dt>
          <dd className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {hasScore ? `${match.home_score} – ${match.away_score}` : '—'}
          </dd>
          <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
            {actualOutcome ? `Result: ${actualOutcome === 'Home' ? match.home.team.tla + ' Win' : actualOutcome === 'Away' ? match.away.team.tla + ' Win' : 'Draw'}` : 'Awaiting result'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 px-3.5 py-2.5 text-center dark:border-slate-800 dark:bg-brand-stadium/60">
          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Actual Match xG
          </dt>
          <dd className="mt-1 font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {actXgHome !== null && actXgAway !== null ? `${actXgHome} – ${actXgAway}` : '—'}
          </dd>
          <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-400">
            {actXgHome !== null ? 'Full-time shot quality' : 'Stats pending'}
          </p>
        </div>
      </dl>

      {/* Pre-Match Probability Bar */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
          <span className="text-sky-800 dark:text-sky-300">
            {match.home.team.tla} Win {pH}%
          </span>
          <span className="text-slate-700 dark:text-slate-300">Draw {pD}%</span>
          <span className="text-brand-green-day dark:text-brand-green">
            {match.away.team.tla} Win {pA}%
          </span>
        </div>
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          role="img"
          aria-label={`Pre-match probabilities: ${match.home.team.short_name} ${pH} percent, Draw ${pD} percent, ${match.away.team.short_name} ${pA} percent`}
        >
          <div className="h-full bg-sky-700 dark:bg-sky-400" style={{ width: `${pH}%` }} />
          <div className="h-full bg-slate-400 dark:bg-slate-500" style={{ width: `${pD}%` }} />
          <div className="h-full bg-brand-green-day dark:bg-brand-green" style={{ width: `${pA}%` }} />
        </div>
      </div>

      {/* Rest & Availability Snapshot Chips */}
      {(pred.home_rest_days !== null ||
        pred.away_rest_days !== null ||
        pred.home_avail_share !== null ||
        pred.away_avail_share !== null) && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3 text-[11px] text-slate-700 dark:border-slate-800/80 dark:text-slate-300">
          {pred.home_rest_days !== null && pred.away_rest_days !== null && (
            <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 font-mono font-semibold dark:border-slate-700 dark:bg-slate-800/80">
              Rest: {match.home.team.tla} {pred.home_rest_days.toFixed(1)}d ·{' '}
              {match.away.team.tla} {pred.away_rest_days.toFixed(1)}d
            </span>
          )}
          {pred.home_avail_share !== null && pred.away_avail_share !== null && (
            <span className="inline-flex items-center rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-0.5 font-mono font-semibold dark:border-slate-700 dark:bg-slate-800/80">
              Squad Fit: {match.home.team.tla} {Math.round(pred.home_avail_share * 100)}% ·{' '}
              {match.away.team.tla} {Math.round(pred.away_avail_share * 100)}%
            </span>
          )}
        </div>
      )}
    </section>
  );
};

export default PreMatchForecastSnapshot;
