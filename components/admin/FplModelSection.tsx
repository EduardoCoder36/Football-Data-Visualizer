import React from 'react';
import {
  FplPosition,
  FplRecommendationsPayload,
  POSITION_PRICE_BANDS,
  PriceTier,
  RecommendationCategory,
  safeFixed,
} from '@/lib/queries/fplRecommendations';
import { FplModelTeamPayload } from '@/lib/queries/fplModelTeam';

interface FplModelSectionProps {
  payload: FplRecommendationsPayload;
  modelTeam?: FplModelTeamPayload;
}

const CATEGORY_ROWS: Array<{ key: RecommendationCategory; label: string }> = [
  { key: 'rise', label: 'On the Rise (rise)' },
  { key: 'decline', label: 'In Decline (decline)' },
  { key: 'long_shot', label: 'Long Shots (long_shot)' },
];

const TIER_COLS: Array<{ key: PriceTier; label: string }> = [
  { key: 'cheap', label: 'Budget (cheap)' },
  { key: 'mid', label: 'Mid-Price (mid)' },
  { key: 'expensive', label: 'Premium (expensive)' },
];

const POSITIONS: FplPosition[] = ['GK', 'DEF', 'MID', 'FWD'];

function formatUtc(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

export function FplModelSection({ payload, modelTeam }: FplModelSectionProps) {
  const matrix: Record<RecommendationCategory, Record<PriceTier, number>> = {
    rise: { cheap: 0, mid: 0, expensive: 0 },
    decline: { cheap: 0, mid: 0, expensive: 0 },
    long_shot: { cheap: 0, mid: 0, expensive: 0 },
  };

  for (const row of payload.recommendations) {
    matrix[row.category][row.price_tier] += 1;
  }

  return (
    <section
      aria-labelledby="section-fpl-model"
      className="space-y-4 rounded-xl border border-slate-300/80 bg-white/95 p-4 shadow-sm sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/80"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="section-fpl-model"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            4. FPL Recommendations — Model &amp; Cutoffs
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Internal thresholds, position-relative price bands, and 2026/27 scoring assumptions
            relocated from the public <span className="font-mono">/fpl-recommendations</span> page.
          </p>
        </div>

        <span
          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
            payload.status === 'ready'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200'
          }`}
        >
          {payload.status === 'ready' ? 'Synced' : payload.status}
        </span>
      </div>

      {/* Latest Sync Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            As of GW
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
            {payload.asOfGw !== null ? `GW ${payload.asOfGw}` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Total Picks
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
            {payload.recommendations.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Model Version
          </div>
          <div className="mt-0.5 truncate font-mono text-xs font-bold text-slate-900 dark:text-white">
            {payload.modelVersion ?? '—'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Generated At
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-bold text-slate-900 dark:text-white">
            {formatUtc(payload.generatedAt)}
          </div>
        </div>
      </div>

      {/* Category x Tier Row Counts & Price Bands */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700/80 dark:bg-slate-950/60">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
            Row Counts (Category × Price Tier)
          </h3>
          <table className="w-full min-w-[340px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <th className="pb-1.5 font-bold">Category</th>
                {TIER_COLS.map((t) => (
                  <th key={t.key} className="pb-1.5 text-right font-bold">
                    {t.label.split(' ')[0]}
                  </th>
                ))}
                <th className="pb-1.5 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="font-mono text-slate-800 dark:text-slate-200">
              {CATEGORY_ROWS.map((cat) => {
                const total =
                  matrix[cat.key].cheap + matrix[cat.key].mid + matrix[cat.key].expensive;
                return (
                  <tr
                    key={cat.key}
                    className="border-b border-slate-200/70 last:border-b-0 dark:border-slate-800/70"
                  >
                    <td className="py-1.5 font-sans font-semibold">{cat.label}</td>
                    <td className="py-1.5 text-right">{matrix[cat.key].cheap}</td>
                    <td className="py-1.5 text-right">{matrix[cat.key].mid}</td>
                    <td className="py-1.5 text-right">{matrix[cat.key].expensive}</td>
                    <td className="py-1.5 text-right font-bold">{total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700/80 dark:bg-slate-950/60">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
            Position-Relative Price Band Cutoffs (£m)
          </h3>
          <table className="w-full min-w-[340px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <th className="pb-1.5 font-bold">Position</th>
                <th className="pb-1.5 font-bold">Budget (cheap)</th>
                <th className="pb-1.5 font-bold">Mid-Price (mid)</th>
                <th className="pb-1.5 font-bold">Premium (expensive)</th>
              </tr>
            </thead>
            <tbody className="font-mono text-slate-800 dark:text-slate-200">
              {POSITIONS.map((pos) => (
                <tr
                  key={pos}
                  className="border-b border-slate-200/70 last:border-b-0 dark:border-slate-800/70"
                >
                  <td className="py-1.5 font-bold">{pos}</td>
                  <td className="py-1.5">{POSITION_PRICE_BANDS[pos].cheap}</td>
                  <td className="py-1.5">{POSITION_PRICE_BANDS[pos].mid}</td>
                  <td className="py-1.5">{POSITION_PRICE_BANDS[pos].expensive}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ownership Gates & 2026/27 Scoring Assumptions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-300">
          <h3 className="mb-1.5 font-bold uppercase tracking-wide text-slate-800 dark:text-slate-200">
            Ownership Gates &amp; Invariants
          </h3>
          <ul className="space-y-1">
            <li>
              <span className="font-semibold text-rose-700 dark:text-rose-400">In Decline Floor:</span>{' '}
              <span className="font-mono">selected_by_percent &gt; 8.0%</span> (CHECK constraint).
            </li>
            <li>
              <span className="font-semibold text-amber-700 dark:text-amber-300">Long Shots Ceiling:</span>{' '}
              <span className="font-mono">selected_by_percent &lt;= 8.0%</span> + mandatory explicit{' '}
              <span className="font-mono">risk_tag</span>.
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Mutual Exclusivity:</span>{' '}
              <span className="font-mono">UNIQUE (season, fpl_player_id)</span> across all 3 buckets.
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Dual-Schema Sync:</span>{' '}
              Mirrored identically in <span className="font-mono">public</span> and{' '}
              <span className="font-mono">dev</span> schemas via{' '}
              <span className="font-mono">scripts/compute_fpl_recommendations.py</span>.
            </li>
          </ul>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-300">
          <h3 className="mb-1.5 font-bold uppercase tracking-wide text-slate-800 dark:text-slate-200">
            2026/27 Scoring &amp; Model Assumptions
          </h3>
          <ul className="space-y-1">
            <li>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">DefCon (+2 cap):</span>{' '}
              <span className="font-mono">10+ CBIT</span> (DEF) ·{' '}
              <span className="font-mono">12+ CBIRT</span> (MID/FWD) · GK ineligible. Modelled via
              empirical Bayes shrunk per-match hit-rate.
            </li>
            <li>
              <span className="font-semibold text-sky-700 dark:text-sky-400">Match Forecasts:</span>{' '}
              Integrated directly from <span className="font-mono">public.match_predictions_v2</span>{' '}
              (Dixon-Coles <span className="font-mono">lambda_home</span>,{' '}
              <span className="font-mono">lambda_away</span>, <span className="font-mono">rho_param</span>).
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">UI Mapping:</span>{' '}
              DB enums <span className="font-mono">cheap / mid / expensive</span> display publicly as{' '}
              <strong>Budget / Mid-Price / Premium</strong>.
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Jargon Guard:</span>{' '}
              Validator rejects raw <span className="font-mono">xGI</span>,{' '}
              <span className="font-mono">xPts</span>, <span className="font-mono">DefCon</span>,{' '}
              <span className="font-mono">CBIT</span>, <span className="font-mono">Dixon-Coles</span>,
              and <span className="font-mono">BPS</span> tokens in public rationales.
            </li>
          </ul>
        </div>
      </div>

      {payload.errorMessage && (
        <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-mono text-[11px] text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200">
          {payload.errorMessage}
        </p>
      )}

      {/* SplitPitch XI — Autonomous Manager Rules & State */}
      <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              SplitPitch XI — Autonomous Manager Rules
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Zero-human-override solver constraints, transfer EV gates, and live squad state
              synced via <span className="font-mono">scripts/sync_fpl_model_team.py</span>.
            </p>
          </div>
          {modelTeam && (
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
                modelTeam.status === 'ready'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200'
              }`}
            >
              {modelTeam.status === 'ready' ? 'Live' : modelTeam.status}
            </span>
          )}
        </div>

        {/* Live Squad State Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Launch GW
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek ? `GW ${modelTeam.activeWeek.launch_gw}` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Active GW
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek
                ? `GW ${modelTeam.activeWeek.gw} (${modelTeam.activeWeek.status})`
                : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Formation
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek ? modelTeam.activeWeek.formation : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Bank (ITB)
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek ? `£${safeFixed(modelTeam.activeWeek.bank_m, 1)}m` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Free Transfers
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek ? `${modelTeam.activeWeek.free_transfers_after} FT` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-950/70">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Pts vs. FPL Avg
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-white">
              {modelTeam?.activeWeek && modelTeam.activeWeek.cumulative_fpl_average > 0
                ? `${modelTeam.activeWeek.cumulative_points} / ${modelTeam.activeWeek.cumulative_fpl_average}`
                : modelTeam?.activeWeek
                ? `${modelTeam.activeWeek.cumulative_points} / —`
                : '—'}
            </div>
          </div>
        </div>

        {/* Rule Summary Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-300">
            <h4 className="mb-1.5 font-bold uppercase tracking-wide text-slate-800 dark:text-slate-200">
              Squad Solver &amp; Immutability
            </h4>
            <ul className="space-y-1">
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Launch Budget:</span>{' '}
                <span className="font-mono">£100.0m</span> (15 players:{' '}
                <span className="font-mono">2 GK / 5 DEF / 5 MID / 3 FWD</span>, max{' '}
                <span className="font-mono">3/club</span>).
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Optimization:</span>{' '}
                Seed cheapest eligible → greedy upgrade → 1-for-1 &amp; 2-for-2 local search over
                5-GW projected xPts + captaincy + bench cover.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Formation &amp; C/VC:</span>{' '}
                Exact enumeration over valid XI shapes (<span className="font-mono">1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD</span>);
                C/VC assigned strictly to top two projected starters.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">No Hindsight:</span>{' '}
                Launches cleanly at next upcoming GW. Once locked/scored, squad picks are immutable;
                only actual GW points and auto-subs update.
              </li>
              <li>
                <span className="font-semibold text-rose-700 dark:text-rose-400">In Decline Exclusion:</span>{' '}
                Players flagged <span className="font-mono">decline</span> in{' '}
                <span className="font-mono">fpl_recommendations</span> are strictly forbidden from
                inaugural drafting and weekly transfers IN.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Pre-Deadline Rebuild:</span>{' '}
                <span className="font-mono">--rebuild-upcoming</span> cleanly refreshes only{' '}
                <span className="font-mono">status = &apos;upcoming&apos;</span> pre-kickoff weeks
                (clearing old picks first) and never mutates locked/scored history.
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700/80 dark:bg-slate-950/60 dark:text-slate-300">
            <h4 className="mb-1.5 font-bold uppercase tracking-wide text-slate-800 dark:text-slate-200">
              Transfers, Selling Price &amp; Scoring
            </h4>
            <ul className="space-y-1">
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Free Transfers:</span>{' '}
                <span className="font-mono">+1 FT / GW</span>, bankable up to{' '}
                <span className="font-mono">5 FT</span>.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Selling Price Rule:</span>{' '}
                50% of profit rounded down to <span className="font-mono">£0.1m</span>; full loss on
                price drops.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">EV / Hit Thresholds:</span>{' '}
                Use FT at <span className="font-mono">+4.0 xPts</span> 5-GW gain (
                <span className="font-mono">+1.5</span> if unavailable); take{' '}
                <span className="font-mono">-4 hit</span> only at{' '}
                <span className="font-mono">+8.0 xPts</span> healthy or{' '}
                <span className="font-mono">+4.0</span> forced (<span className="font-mono">avail = 0</span>).
              </li>
              <li>
                <span className="font-semibold text-rose-700 dark:text-rose-400">In Decline Sell Priority (GW 18+):</span>{' '}
                Owned <span className="font-mono">decline</span> players drop to{' '}
                <span className="font-mono">+1.5 xPts</span> on a Free Transfer (prioritized behind
                injuries and ahead of neutral <span className="font-mono">+4.0</span> holds) and{' '}
                <span className="font-mono">+6.5 xPts</span> for a disciplined{' '}
                <span className="font-mono">-4</span> hit.
              </li>
              <li>
                <span className="font-semibold text-slate-900 dark:text-white">Official Scoring:</span>{' '}
                Captain 2× with VC fallback, formation-safe auto-subs in bench priority order,
                tracked against <span className="font-mono">events[].average_entry_score</span> in
                both <span className="font-mono">public</span> &amp;{' '}
                <span className="font-mono">dev</span> schemas.
              </li>
            </ul>
          </div>
        </div>

        {modelTeam?.errorMessage && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-mono text-[11px] text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200">
            {modelTeam.errorMessage}
          </p>
        )}
      </div>
    </section>
  );
}
