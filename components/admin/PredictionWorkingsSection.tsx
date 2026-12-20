'use client';

import React, { useMemo, useState } from 'react';
import type { TeamTacticalProfileV2 } from '@/components/models/V2MatchCard';
import type { AdminV2PredictionRow } from '@/lib/admin/predictionWorkings';

interface PredictionWorkingsSectionProps {
  predictions: AdminV2PredictionRow[];
  profilesById: Record<number, TeamTacticalProfileV2>;
  profilesByName: Record<string, TeamTacticalProfileV2>;
  error: string | null;
}

function fmtNum(
  val: number | null | undefined,
  decimals = 2,
  suffix = ''
): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  return `${Number(val).toFixed(decimals)}${suffix}`;
}

function fmtSigned(
  val: number | null | undefined,
  decimals = 2
): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  const num = Number(val);
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(decimals)}`;
}

function fmtPctExact(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  const num = Number(val);
  // Handle probabilities stored on 0..1 or 0..100 scale cleanly
  const pct = Math.abs(num) <= 1.0001 ? num * 100 : num;
  return `${pct.toFixed(1)}%`;
}

function fmtSharePct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  const num = Number(val);
  const pct = Math.abs(num) <= 1.0001 ? num * 100 : num;
  return `${pct.toFixed(1)}%`;
}

function fmtTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

function getLockBadge(status: string | null | undefined): {
  label: string;
  className: string;
} {
  const upper = (status ?? '').toUpperCase();
  if (upper === 'FINISHED') {
    return {
      label: 'LOCKED · FINISHED',
      className:
        'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
    };
  }
  if (upper === 'IN_PLAY' || upper === 'PAUSED') {
    return {
      label: `LOCKED · ${upper}`,
      className:
        'border-red-300 bg-red-50 text-red-900 dark:border-red-700/70 dark:bg-red-950/60 dark:text-red-200',
    };
  }
  if (upper === 'POSTPONED' || upper === 'SUSPENDED' || upper === 'CANCELLED') {
    return {
      label: upper,
      className:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200',
    };
  }
  return {
    label: `LIVE · ${upper || 'SCHEDULED'}`,
    className:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/60 dark:text-emerald-200',
  };
}

function lookupProfile(
  teamId: number | null | undefined,
  teamName: string,
  profilesById: Record<number, TeamTacticalProfileV2>,
  profilesByName: Record<string, TeamTacticalProfileV2>
): TeamTacticalProfileV2 | null {
  if (teamId !== null && teamId !== undefined) {
    const byId = profilesById[Number(teamId)];
    if (byId) return byId;
  }
  if (teamName) {
    const byName = profilesByName[teamName.trim().toLowerCase()];
    if (byName) return byName;
  }
  return null;
}

export function PredictionWorkingsSection({
  predictions,
  profilesById,
  profilesByName,
  error,
}: PredictionWorkingsSectionProps) {
  const availableMatchdays = useMemo(() => {
    const unique = new Set<number>();
    predictions.forEach((p) => {
      if (p.matchday !== null && p.matchday !== undefined) {
        unique.add(Number(p.matchday));
      }
    });
    return Array.from(unique).sort((a, b) => a - b);
  }, [predictions]);

  const defaultMatchday = useMemo(() => {
    const upcoming = predictions.find(
      (p) => (p.status ?? '').toUpperCase() !== 'FINISHED' && p.matchday
    );
    if (upcoming?.matchday) return Number(upcoming.matchday);
    if (availableMatchdays.length > 0) {
      return availableMatchdays[availableMatchdays.length - 1];
    }
    return null;
  }, [predictions, availableMatchdays]);

  const [selectedMatchday, setSelectedMatchday] = useState<number | null>(
    defaultMatchday
  );

  const visibleMatches = useMemo(() => {
    if (selectedMatchday === null) return predictions;
    return predictions.filter((p) => Number(p.matchday) === selectedMatchday);
  }, [predictions, selectedMatchday]);

  return (
    <section
      aria-labelledby="section-prediction-workings"
      className="space-y-4 rounded-xl border border-slate-300/80 bg-white/95 p-4 shadow-sm sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/80"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="section-prediction-workings"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            3. Prediction Workings &amp; Projected xG
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Internal <code className="font-mono">v2.2-dc-free</code> outputs
            hidden from public <code className="font-mono">/v2</code>, overlaid
            with live <code className="font-mono">public.fixtures</code> status
            and scores.
          </p>
        </div>

        {availableMatchdays.length > 0 ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor="admin-matchweek-select"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Matchweek
            </label>
            <select
              id="admin-matchweek-select"
              value={selectedMatchday ?? ''}
              onChange={(e) => setSelectedMatchday(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-sky-400"
            >
              {availableMatchdays.map((mw) => (
                <option key={mw} value={mw}>
                  MW {mw}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <strong>Partial data warning:</strong> {error}
        </div>
      ) : null}

      {/* Match Cards */}
      {visibleMatches.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
          No <code className="font-mono">v2.2-dc-free</code> predictions found
          for the selected matchweek.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleMatches.map((match) => {
            const lockBadge = getLockBadge(match.status);
            const showScore =
              ['FINISHED', 'IN_PLAY', 'PAUSED'].includes(
                (match.status ?? '').toUpperCase()
              ) &&
              match.home_score !== null &&
              match.away_score !== null;

            const homeProfile = lookupProfile(
              match.home_team_id,
              match.home_team,
              profilesById,
              profilesByName
            );
            const awayProfile = lookupProfile(
              match.away_team_id,
              match.away_team,
              profilesById,
              profilesByName
            );

            return (
              <article
                key={match.id}
                className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700/80 dark:bg-slate-950/70"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {match.home_team}{' '}
                        {showScore ? (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-xs text-white dark:bg-slate-100 dark:text-slate-900">
                            {match.home_score}–{match.away_score}
                          </span>
                        ) : (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            vs
                          </span>
                        )}{' '}
                        {match.away_team}
                      </h3>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${lockBadge.className}`}
                      >
                        {lockBadge.label}
                      </span>
                      {match.is_cold_start ? (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
                          COLD START
                        </span>
                      ) : null}
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      MW {match.matchday} · {fmtTimestamp(match.utc_date)} ·
                      match_id={match.match_id} · model=
                      {match.model_version ?? '—'}
                    </p>
                  </div>

                  <div className="text-right font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <div>
                      updated: {fmtTimestamp(match.updated_at ?? match.generated_at)}
                    </div>
                    <div>
                      source: {match.live_status_source ?? 'prediction'}
                    </div>
                  </div>
                </div>

                {/* Primary Quantitative Row */}
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Projected xG (λH / λA)
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {fmtNum(match.lambda_home, 2)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        vs
                      </span>{' '}
                      {fmtNum(match.lambda_away, 2)}
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Exact 1X2 (H / D / A)
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {fmtPctExact(match.prob_home)} /{' '}
                      {fmtPctExact(match.prob_draw)} /{' '}
                      {fmtPctExact(match.prob_away)}
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Chaos / Tactical Delta
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {fmtNum(match.chaos_rating, 1)}{' '}
                      <span className="text-slate-400">|</span>{' '}
                      {fmtSigned(match.tactical_delta, 1)}
                    </p>
                  </div>

                  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/80">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Floor–Ceil (H | A)
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {fmtNum(match.home_floor, 0)}–
                      {fmtNum(match.home_ceiling, 0)}{' '}
                      <span className="text-slate-400">|</span>{' '}
                      {fmtNum(match.away_floor, 0)}–
                      {fmtNum(match.away_ceiling, 0)}
                    </p>
                  </div>
                </div>

                {/* Underlying Drivers Grid */}
                <div className="grid gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-md bg-white/80 px-2.5 py-2 dark:bg-slate-900/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Raw form_score (0–100)
                    </div>
                    <div className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      H: {fmtNum(match.home_form, 1)} · A:{' '}
                      {fmtNum(match.away_form, 1)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      profile: {fmtNum(homeProfile?.form_score, 1)} /{' '}
                      {fmtNum(awayProfile?.form_score, 1)}
                    </div>
                  </div>

                  <div className="rounded-md bg-white/80 px-2.5 py-2 dark:bg-slate-900/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Squad Avail %
                    </div>
                    <div className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      H: {fmtSharePct(match.home_avail_share)} · A:{' '}
                      {fmtSharePct(match.away_avail_share)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      avail_mod: {fmtSigned(match.avail_mod_home_atk, 3)} /{' '}
                      {fmtSigned(match.avail_mod_away_atk, 3)}
                    </div>
                  </div>

                  <div className="rounded-md bg-white/80 px-2.5 py-2 dark:bg-slate-900/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Short Rest ({match.rest_scope ?? 'PL/CL'})
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-slate-900 dark:text-slate-100">
                      <span>H: {fmtNum(match.home_rest_days, 1, 'd')}</span>
                      {match.home_fatigued ? (
                        <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                          FAT
                        </span>
                      ) : null}
                      <span>· A: {fmtNum(match.away_rest_days, 1, 'd')}</span>
                      {match.away_fatigued ? (
                        <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                          FAT
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      rest_mod: {fmtSigned(match.rest_mod_home_atk, 3)} /{' '}
                      {fmtSigned(match.rest_mod_away_atk, 3)}
                    </div>
                  </div>

                  <div className="rounded-md bg-white/80 px-2.5 py-2 dark:bg-slate-900/50">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Rho &amp; DC Ratings
                    </div>
                    <div className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                      ρ={fmtNum(match.rho_param, 4)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      H(α/β): {fmtSigned(homeProfile?.dc_attack, 2)}/
                      {fmtSigned(homeProfile?.dc_defense, 2)} · A:{' '}
                      {fmtSigned(awayProfile?.dc_attack, 2)}/
                      {fmtSigned(awayProfile?.dc_defense, 2)}
                    </div>
                  </div>
                </div>

                {/* Directional Clash Deltas */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 pt-2 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:text-slate-300">
                  <span className="text-[10px] font-sans font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Clash Deltas:
                  </span>
                  <span>chance={fmtSigned(match.clash_chance_delta, 1)}</span>
                  <span>finish={fmtSigned(match.clash_finish_delta, 1)}</span>
                  <span>
                    territory={fmtSigned(match.clash_territory_delta, 1)}
                  </span>
                  <span>
                    discipline={fmtSigned(match.clash_discipline_delta, 1)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Honest Plain-English "How This Model Works" Reference Box */}
      <aside
        aria-labelledby="how-model-works-heading"
        className="rounded-lg border border-sky-200 bg-sky-50/70 p-4 text-xs leading-relaxed text-slate-800 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-slate-200"
      >
        <h3
          id="how-model-works-heading"
          className="text-xs font-bold uppercase tracking-wide text-sky-950 dark:text-sky-200"
        >
          How This Model Works (v2.2-dc-free)
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-4">
          <li>
            <strong>Core model:</strong> Time-decayed (ξ = 0.0040, ~173-day
            half-life), ridge-regularized (τ² = 6.0) Dixon-Coles bivariate
            Poisson model warm-started on 2025/26 Football-Data.co.uk data plus
            live 2026/27 match stats.
          </li>
          <li>
            <strong>Effective goal target:</strong> Blends actual goals with FPL
            xG/xGA and a non-negative OLS shot-to-goal proxy (0.25 × goals +
            0.60 × xG + 0.15 × shot-proxy when all three are present;
            renormalized cleanly over available signals during CSV lag or
            historical seasons).
          </li>
          <li>
            <strong>Base Projected xG (log-scale):</strong>{' '}
            <code className="font-mono">
              log(λ_home) = μ + α_home + β_away + η_home
            </code>{' '}
            and{' '}
            <code className="font-mono">
              log(λ_away) = μ + α_away + β_home
            </code>
            . Promoted clubs start with a conservative prior (α = −0.18, β =
            +0.18).
          </li>
          <li>
            <strong>Pre-match modifiers (log-rate scale, clipped to [−2.5, 2.2]):</strong>{' '}
            PL+CL Rest/Fatigue (γ_rest = 0.05) flags fixtures with &lt; 5.0 days
            rest and ramps an attack penalty (plus half-sized defence penalty)
            between 5.0d and 2.5d. Squad Availability (γ_avail = 0.25) compares
            FPL <code className="font-mono">available_minutes_share</code>{' '}
            against a 0.88 healthy baseline (deficit capped at 0.35, ramped in
            over the first 4 matches played).
          </li>
          <li>
            <strong>From Projected xG to 1X2 %:</strong> Evaluates a 0–8 goal
            bivariate Poisson scoreline matrix, applies the Dixon-Coles
            low-score correlation adjustment (ρ) to 0-0, 0-1, 1-0, and 1-1,
            normalizes probabilities to sum to 1.0000, and sums lower-triangle
            (H), diagonal (D), and upper-triangle (A).
          </li>
          <li>
            <strong>Market independence:</strong> Strictly never reads{' '}
            <code className="font-mono">public.match_market_odds</code>.
          </li>
        </ul>
      </aside>
    </section>
  );
}
