'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { GenericTeamCrest } from '@/components/analytics/GenericTeamCrest';
import {
  PRICE_TIER_LABELS,
  FplRecommendationRow,
  PriceTier,
  RecommendationCategory,
  formatDefBonusFraction,
  safeFixed,
} from '@/lib/queries/fplRecommendations';

const TIER_BADGE_CLASSES: Record<PriceTier, string> = {
  cheap:
    'border-emerald-700/25 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
  mid:
    'border-sky-700/25 bg-sky-50 text-sky-900 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200',
  expensive:
    'border-violet-700/25 bg-violet-50 text-violet-900 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200',
};

const CATEGORY_ACCENT: Record<RecommendationCategory, string> = {
  rise: 'border-t-brand-green-day dark:border-t-brand-green',
  decline: 'border-t-rose-700 dark:border-t-rose-400',
  long_shot: 'border-t-amber-600 dark:border-t-amber-400',
};

const CATEGORY_SCORE_BADGE: Record<RecommendationCategory, string> = {
  rise: 'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green',
  decline: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300',
  long_shot: 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
};

const FIXTURE_DIFF_CLASSES: Record<number, string> = {
  1: 'border-emerald-700/25 bg-emerald-100 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200',
  2: 'border-green-700/20 bg-green-50 text-green-900 dark:border-green-400/25 dark:bg-green-500/15 dark:text-green-200',
  3: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
  4: 'border-amber-700/25 bg-amber-100 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-200',
  5: 'border-rose-700/25 bg-rose-100 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/20 dark:text-rose-200',
};

function StatTooltipLabel({ label, helpText }: { label: string; helpText: string }) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearTimer();
    closeTimerRef.current = setTimeout(() => setOpen(false), 120);
  };

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handleOutside);
      clearTimer();
    };
  }, [open]);

  return (
    <div
      ref={wrapperRef}
      className="relative inline-flex items-center justify-center gap-0.5"
      onMouseEnter={() => {
        clearTimer();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
    >
      <span>{label}</span>
      <button
        type="button"
        aria-label={`What does ${label} mean?`}
        aria-expanded={open}
        aria-controls={open ? tooltipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => {
          clearTimer();
          setOpen(true);
        }}
        onBlur={scheduleClose}
        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-slate-400/70 bg-white text-[9px] font-bold leading-none text-slate-600 transition-colors hover:border-slate-700 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-slate-500 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-300 dark:hover:text-white dark:focus-visible:ring-brand-cyan"
      >
        ?
      </button>
      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          onMouseEnter={clearTimer}
          onMouseLeave={scheduleClose}
          className="absolute bottom-full right-0 z-30 mb-1.5 w-48 rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-left text-[11px] font-medium normal-case leading-snug tracking-normal text-white shadow-lg dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
        >
          {helpText}
        </div>
      )}
    </div>
  );
}

export interface FplRecommendationCardProps {
  player: FplRecommendationRow;
}

export function FplRecommendationCard({ player }: FplRecommendationCardProps) {
  const isGk = player.position === 'GK';
  const isDef = player.position === 'DEF';

  const hasAvailabilityFlag =
    player.status !== 'a' &&
    player.status !== '' &&
    player.chance_of_playing_next_round !== null &&
    player.chance_of_playing_next_round < 100;

  return (
    <article
      className={`flex h-full flex-col rounded-2xl border border-slate-200/90 border-t-[3px] bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-sm transition-all hover:shadow-md dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30 ${CATEGORY_ACCENT[player.category]}`}
    >
      {/* Top Identity Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="shrink-0">
            <GenericTeamCrest
              team={{ id: player.team_id, name: player.team_name, tla: player.team_tla }}
              size={40}
            />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
              {player.web_name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>{player.team_tla}</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                {player.position}
              </span>
              <span
                className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${TIER_BADGE_CLASSES[player.price_tier]}`}
              >
                {PRICE_TIER_LABELS[player.price_tier]}
              </span>
            </div>
          </div>
        </div>

        {/* Price & Projected Points */}
        <div className="shrink-0 text-right">
          <div className="font-mono text-sm font-black text-slate-900 dark:text-white">
            £{safeFixed(player.price_m, 1)}m
          </div>
          <div
            className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${CATEGORY_SCORE_BADGE[player.category]}`}
            title="Projected points over the next 5 gameweeks"
          >
            {safeFixed(player.projected_xpts_next5, 1)} Proj. Pts
          </div>
          <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            5-GW proj.
          </div>
        </div>
      </div>

      {/* Risk / Availability Badges */}
      {(player.category === 'long_shot' && player.risk_tag) || hasAvailabilityFlag ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {player.category === 'long_shot' && player.risk_tag && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-700/30 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-200">
              <span aria-hidden="true">▲</span>
              {player.risk_tag}
            </span>
          )}
          {hasAvailabilityFlag && (
            <span className="inline-flex items-center rounded-full border border-rose-700/25 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200">
              {player.chance_of_playing_next_round}% chance
            </span>
          )}
        </div>
      ) : null}

      {/* Uniform 4-Stat Strip */}
      <dl className="mt-3.5 grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/85 px-2 py-2.5 text-center dark:border-slate-800 dark:bg-brand-black/65">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Owned
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
            {safeFixed(player.selected_by_percent, 1)}%
          </dd>
        </div>

        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Total Pts
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
            {Math.round(player.total_points)}
          </dd>
        </div>

        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Mins / GW
          </dt>
          <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
            {safeFixed(player.rolling_minutes_avg, 0)}
          </dd>
        </div>

        <div>
          {isGk ? (
            <>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Saves / GW
              </dt>
              <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                {safeFixed(player.saves_per_gw ?? 0, 1)}
              </dd>
            </>
          ) : isDef ? (
            <>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                <StatTooltipLabel
                  label="Def. Bonus"
                  helpText="Games in the last 5 earning the +2 defensive bonus."
                />
              </dt>
              <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                {formatDefBonusFraction(player.rolling_defcon_hit_rate)}
              </dd>
            </>
          ) : (
            <>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                <StatTooltipLabel
                  label="Goal Threat"
                  helpText="Expected goals & assists per 90 mins."
                />
              </dt>
              <dd className="mt-0.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                {safeFixed(player.rolling_xgi_p90, 2)}
              </dd>
            </>
          )}
        </div>
      </dl>

      {/* Plain-English Pundit Blurb */}
      <p className="mt-3.5 flex-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">
        {player.rationale}
      </p>

      {/* Next 5 Fixtures Footer */}
      {player.upcoming_fixtures_json.length > 0 && (
        <div className="mt-3.5 border-t border-slate-200/80 pt-3 dark:border-slate-800">
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Next {player.upcoming_fixtures_json.length} Fixtures
          </div>
          <div className="flex flex-wrap gap-1.5">
            {player.upcoming_fixtures_json.map((fx) => (
              <span
                key={`${player.id}_gw${fx.gw}_${fx.opponent_tla}`}
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  FIXTURE_DIFF_CLASSES[fx.difficulty] || FIXTURE_DIFF_CLASSES[3]
                }`}
                title={`GW${fx.gw}: ${fx.opponent_name} (${fx.is_home ? 'Home' : 'Away'})`}
              >
                {fx.opponent_tla}{' '}
                <span className="font-normal opacity-80">{fx.is_home ? 'H' : 'A'}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
