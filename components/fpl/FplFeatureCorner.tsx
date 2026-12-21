'use client';

import React, { useMemo } from 'react';
import { GenericTeamCrest } from '@/components/analytics/GenericTeamCrest';
import {
  FplPosition,
  FplRecommendationRow,
  PRICE_TIER_LABELS,
  PriceTier,
  RecommendationCategory,
  safeFixed,
} from '@/lib/queries/fplRecommendations';

const TIER_ORDER: PriceTier[] = ['cheap', 'mid', 'expensive'];

const ROW_CONFIG: Array<{
  category: RecommendationCategory;
  label: string;
  tagline: string;
  accentBorder: string;
  dotClass: string;
  headingClass: string;
  linkClass: string;
  tileHoverClass: string;
  projBadgeClass: string;
}> = [
  {
    category: 'rise',
    label: 'On the Rise',
    tagline: 'Lowest-owned picks',
    accentBorder: 'border-l-brand-green-day dark:border-l-brand-green',
    dotClass: 'bg-brand-green-day dark:bg-brand-green',
    headingClass: 'text-brand-green-day dark:text-brand-green',
    linkClass:
      'text-brand-green-day hover:text-[#008C39] dark:text-brand-green dark:hover:text-emerald-300',
    tileHoverClass:
      'hover:border-brand-green-day/50 dark:hover:border-brand-green/50',
    projBadgeClass:
      'bg-brand-green-day/12 text-brand-green-day dark:bg-brand-green/15 dark:text-brand-green',
  },
  {
    category: 'decline',
    label: 'In Decline',
    tagline: 'Most-owned sells',
    accentBorder: 'border-l-rose-700 dark:border-l-rose-400',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    headingClass: 'text-rose-700 dark:text-rose-300',
    linkClass:
      'text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200',
    tileHoverClass:
      'hover:border-rose-600/50 dark:hover:border-rose-400/50',
    projBadgeClass:
      'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200',
  },
  {
    category: 'long_shot',
    label: 'Long Shots',
    tagline: 'Weekly spotlight punts',
    accentBorder: 'border-l-amber-600 dark:border-l-amber-400',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    headingClass: 'text-amber-800 dark:text-amber-300',
    linkClass:
      'text-amber-800 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200',
    tileHoverClass:
      'hover:border-amber-600/50 dark:hover:border-amber-400/50',
    projBadgeClass:
      'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
  },
];

/**
 * Pure deterministic integer hash (FNV-1a 32-bit) for weekly-seeded picks.
 * Produces identical results across SSR and client refreshes for a given GW + tier.
 */
function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export type FeatureCornerMatrix = Record<
  RecommendationCategory,
  Record<PriceTier, FplRecommendationRow | null>
>;

/**
 * Selects exactly 1 spotlight player per cell (3 categories x 3 price tiers):
 *  - rise:      lowest selected_by_percent
 *  - decline:   highest selected_by_percent
 *  - long_shot: weekly-seeded deterministic random pick keyed by `${asOfGw}:${tier}`
 */
export function selectFeatureCornerPicks(
  recommendations: FplRecommendationRow[],
  asOfGw: number | null
): FeatureCornerMatrix {
  const safeGw = asOfGw ?? 1;
  const result: FeatureCornerMatrix = {
    rise: { cheap: null, mid: null, expensive: null },
    decline: { cheap: null, mid: null, expensive: null },
    long_shot: { cheap: null, mid: null, expensive: null },
  };

  for (const tier of TIER_ORDER) {
    const riseCands = recommendations
      .filter((r) => r.category === 'rise' && r.price_tier === tier)
      .sort(
        (a, b) =>
          a.selected_by_percent - b.selected_by_percent ||
          a.rank_in_bucket - b.rank_in_bucket ||
          a.fpl_player_id - b.fpl_player_id
      );
    result.rise[tier] = riseCands[0] ?? null;

    const declineCands = recommendations
      .filter((r) => r.category === 'decline' && r.price_tier === tier)
      .sort(
        (a, b) =>
          b.selected_by_percent - a.selected_by_percent ||
          a.rank_in_bucket - b.rank_in_bucket ||
          a.fpl_player_id - b.fpl_player_id
      );
    result.decline[tier] = declineCands[0] ?? null;

    const longShotCands = recommendations
      .filter((r) => r.category === 'long_shot' && r.price_tier === tier)
      .sort((a, b) => a.fpl_player_id - b.fpl_player_id);
    if (longShotCands.length > 0) {
      const idx = deterministicHash(`${safeGw}:${tier}`) % longShotCands.length;
      result.long_shot[tier] = longShotCands[idx];
    }
  }

  return result;
}

export interface FplFeatureCornerProps {
  recommendations: FplRecommendationRow[];
  asOfGw: number | null;
  activeGw?: number | null;
  onViewAll: (category: RecommendationCategory) => void;
  onSelectPick: (
    category: RecommendationCategory,
    tier: PriceTier,
    position: FplPosition
  ) => void;
}

export function FplFeatureCorner({
  recommendations,
  asOfGw,
  activeGw,
  onViewAll,
  onSelectPick,
}: FplFeatureCornerProps) {
  const matrix = useMemo(
    () => selectFeatureCornerPicks(recommendations, asOfGw),
    [recommendations, asOfGw]
  );

  const spotlightGw = activeGw ?? (asOfGw !== null ? Math.min(38, asOfGw + 1) : null);

  return (
    <section
      aria-labelledby="feature-corner-heading"
      className="flex flex-col gap-5 rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30"
    >
      {/* Section Header */}
      <div className="border-b border-slate-200/80 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="feature-corner-heading"
            className="text-lg font-black tracking-tight text-slate-900 sm:text-xl dark:text-white"
          >
            Feature Corner
          </h2>
          {spotlightGw !== null && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              GW {spotlightGw} Spotlight
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          One standout pick per bracket. Click any card to compare with players in the same price
          tier and position.
        </p>
      </div>

      {/* Column Labels (Desktop / Tablet) */}
      <div className="-mb-3 hidden grid-cols-3 gap-2.5 px-1 sm:grid" aria-hidden="true">
        {TIER_ORDER.map((tier) => (
          <div
            key={tier}
            className="text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            {PRICE_TIER_LABELS[tier]}
          </div>
        ))}
      </div>

      {/* 3x3 Spotlight Rows */}
      <div className="space-y-4">
        {ROW_CONFIG.map((row) => (
          <div key={row.category} className="space-y-2">
            {/* Row Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${row.dotClass}`} />
                <h3 className={`text-sm font-black tracking-tight ${row.headingClass}`}>
                  {row.label}
                </h3>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  · {row.tagline}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onViewAll(row.category)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:focus-visible:ring-brand-cyan ${row.linkClass}`}
              >
                View all <span aria-hidden="true">→</span>
              </button>
            </div>

            {/* 3 Tier Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {TIER_ORDER.map((tier) => {
                const player = matrix[row.category][tier];
                if (!player) {
                  return (
                    <div
                      key={`${row.category}-${tier}-empty`}
                      className="flex min-h-[118px] items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/70 p-3 text-center text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-brand-black/40 dark:text-slate-400"
                    >
                      No {PRICE_TIER_LABELS[tier]} pick
                    </div>
                  );
                }

                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => onSelectPick(player.category, player.price_tier, player.position)}
                    className={`group flex h-full w-full flex-col rounded-2xl border border-l-[3px] border-slate-200/90 bg-slate-50/75 p-3 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:border-slate-800 dark:bg-brand-black/55 dark:hover:bg-slate-900/90 dark:focus-visible:ring-brand-cyan ${row.accentBorder} ${row.tileHoverClass}`}
                  >
                    {/* Mobile Tier Micro-label */}
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:hidden dark:text-slate-400">
                      {PRICE_TIER_LABELS[tier]}
                    </div>

                    {/* Club Crest + Name */}
                    <div className="flex items-start gap-2">
                      <div className="mt-0.5 shrink-0">
                        <GenericTeamCrest
                          team={{
                            id: player.team_id,
                            name: player.team_name,
                            tla: player.team_tla,
                          }}
                          size={28}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-xs font-extrabold leading-snug text-slate-900 group-hover:text-brand-cyan-day dark:text-white dark:group-hover:text-brand-cyan">
                          {player.web_name}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          {player.team_tla} · {player.position}
                        </div>
                      </div>
                    </div>

                    {/* Risk Tag for Long Shots */}
                    {player.category === 'long_shot' && player.risk_tag && (
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-700/25 bg-amber-100/90 px-2 py-0.5 text-[10px] font-bold leading-tight text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-200">
                          <span aria-hidden="true">▲</span>
                          <span>{player.risk_tag}</span>
                        </span>
                      </div>
                    )}

                    {/* Price / Own / Proj. Pts Footer */}
                    <div className="mt-auto pt-2.5">
                      <div className="flex items-center justify-between gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-800/80">
                        <div>
                          <div className="font-mono text-xs font-black text-slate-900 dark:text-white">
                            £{safeFixed(player.price_m, 1)}m
                          </div>
                          <div className="font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                            {safeFixed(player.selected_by_percent, 1)}% owned
                          </div>
                        </div>

                        <div
                          className={`shrink-0 rounded-lg px-2 py-1 text-right font-mono ${row.projBadgeClass}`}
                          title="Projected points over the next 5 gameweeks"
                        >
                          <div className="text-xs font-black leading-none">
                            {safeFixed(player.projected_xpts_next5, 1)}
                          </div>
                          <div className="mt-0.5 text-[9px] font-bold uppercase leading-none opacity-85">
                            Proj. Pts
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
