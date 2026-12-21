'use client';

import React, { useMemo, useState } from 'react';
import {
  FplPosition,
  FplRecommendationRow,
  FplRecommendationsPayload,
  POSITION_PRICE_BANDS,
  PriceTier,
  RecommendationCategory,
} from '@/lib/queries/fplRecommendations';
import { FplRecommendationCard } from './FplRecommendationCard';

const CATEGORY_META: Array<{
  key: RecommendationCategory;
  label: string;
  subtitle: string;
  activeClass: string;
}> = [
  {
    key: 'rise',
    label: 'On the Rise',
    subtitle: 'Rising underlying metrics, nailed minutes, and favourable upcoming fixtures.',
    activeClass:
      'border-brand-green-day bg-brand-green-day text-white shadow-sm dark:border-brand-green dark:bg-brand-green dark:text-brand-black',
  },
  {
    key: 'decline',
    label: 'In Decline',
    subtitle: 'Strictly >8.0% owned players showing falling xGI, minutes drops, injury flags, or tough fixture swings.',
    activeClass:
      'border-rose-700 bg-rose-700 text-white shadow-sm dark:border-rose-400 dark:bg-rose-400 dark:text-brand-black',
  },
  {
    key: 'long_shot',
    label: 'Long Shots',
    subtitle: 'High-upside differentials (≤8.0% owned). Every pick pairs an upside trigger with an explicit risk tag.',
    activeClass:
      'border-amber-600 bg-amber-600 text-white shadow-sm dark:border-amber-400 dark:bg-amber-400 dark:text-brand-black',
  },
];

const TIER_OPTIONS: Array<{ key: 'all' | PriceTier; label: string }> = [
  { key: 'all', label: 'All Tiers' },
  { key: 'cheap', label: 'Cheap' },
  { key: 'mid', label: 'Mid' },
  { key: 'expensive', label: 'Expensive' },
];

const POS_OPTIONS: Array<{ key: 'all' | FplPosition; label: string }> = [
  { key: 'all', label: 'All Pos' },
  { key: 'GK', label: 'GK' },
  { key: 'DEF', label: 'DEF' },
  { key: 'MID', label: 'MID' },
  { key: 'FWD', label: 'FWD' },
];

const TIER_SECTION_ORDER: PriceTier[] = ['cheap', 'mid', 'expensive'];

const TIER_HEADINGS: Record<PriceTier, string> = {
  cheap: 'Cheap Picks (Position-Relative)',
  mid: 'Mid-Price Picks (Position-Relative)',
  expensive: 'Expensive Picks (Position-Relative)',
};

export interface FplRecommendationsClientProps {
  payload: FplRecommendationsPayload;
}

export function FplRecommendationsClient({ payload }: FplRecommendationsClientProps) {
  const [activeCategory, setActiveCategory] = useState<RecommendationCategory>('rise');
  const [tierFilter, setTierFilter] = useState<'all' | PriceTier>('all');
  const [posFilter, setPosFilter] = useState<'all' | FplPosition>('all');
  const [showBands, setShowBands] = useState(false);

  const countsByCategory = useMemo(() => {
    const counts: Record<RecommendationCategory, number> = { rise: 0, decline: 0, long_shot: 0 };
    for (const r of payload.recommendations) {
      counts[r.category] += 1;
    }
    return counts;
  }, [payload.recommendations]);

  const filteredRows = useMemo(() => {
    return payload.recommendations.filter((r) => {
      if (r.category !== activeCategory) return false;
      if (tierFilter !== 'all' && r.price_tier !== tierFilter) return false;
      if (posFilter !== 'all' && r.position !== posFilter) return false;
      return true;
    });
  }, [payload.recommendations, activeCategory, tierFilter, posFilter]);

  const groupedByTier = useMemo(() => {
    const map: Record<PriceTier, FplRecommendationRow[]> = { cheap: [], mid: [], expensive: [] };
    for (const r of filteredRows) {
      map[r.price_tier].push(r);
    }
    for (const t of TIER_SECTION_ORDER) {
      map[t].sort((a, b) => a.rank_in_bucket - b.rank_in_bucket);
    }
    return map;
  }, [filteredRows]);

  const currentMeta = CATEGORY_META.find((c) => c.key === activeCategory) || CATEGORY_META[0];

  if (payload.status !== 'ready') {
    const heading =
      payload.status === 'pending_migration'
        ? 'Recommendations Pipeline Awaiting Initial Sync'
        : payload.status === 'empty'
        ? 'No FPL Recommendations Published Yet'
        : 'Unable to Load FPL Recommendations';
    const description =
      payload.status === 'pending_migration'
        ? 'The 2026/27 FPL recommendation schema migration has been created and is ready to apply. Once executed and backfilled by the pipeline, live player picks will appear here automatically.'
        : payload.status === 'empty'
        ? 'The recommendations table is live but currently empty. Run scripts/ingest_fpl_player_telemetry.py followed by scripts/compute_fpl_recommendations.py to populate picks.'
        : payload.errorMessage || 'A temporary error occurred while reading from Supabase.';

    return (
      <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-8 text-center shadow-sm backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/95">
        <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-cyan-day/12 text-lg font-bold text-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan">
          i
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">{heading}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {description}
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls Card */}
      <section
        aria-label="Filter FPL recommendations"
        className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30"
      >
        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Recommendation categories"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {CATEGORY_META.map((tab) => {
            const isActive = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(tab.key)}
                className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:focus-visible:ring-brand-cyan ${
                  isActive
                    ? tab.activeClass
                    : 'border-slate-300/80 bg-slate-50/90 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-200 dark:hover:bg-slate-800/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-xs font-extrabold ${
                    isActive
                      ? 'bg-black/15 text-current dark:bg-black/20'
                      : 'bg-slate-200/90 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {countsByCategory[tab.key]}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
          {currentMeta.subtitle}
        </p>

        {/* Price Tier + Position Filters */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by price tier">
            {TIER_OPTIONS.map((opt) => {
              const active = tierFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setTierFilter(opt.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
                    active
                      ? 'border-brand-cyan-day bg-brand-cyan-day/12 text-brand-cyan-day dark:border-brand-cyan dark:bg-brand-cyan/15 dark:text-brand-cyan'
                      : 'border-slate-300/80 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-brand-black/50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by position">
            {POS_OPTIONS.map((opt) => {
              const active = posFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPosFilter(opt.key)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-brand-black'
                      : 'border-slate-300/80 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-brand-black/50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowBands((v) => !v)}
              className="ml-1 rounded-full border border-dashed border-slate-400/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {showBands ? 'Hide Price Bands' : 'Price Bands'}
            </button>
          </div>
        </div>

        {/* Position-Relative Price Tier Legend */}
        {showBands && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-brand-black/70">
            <table className="w-full min-w-[320px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-1.5 font-bold">Position</th>
                  <th className="pb-1.5 font-bold">Cheap</th>
                  <th className="pb-1.5 font-bold">Mid</th>
                  <th className="pb-1.5 font-bold">Expensive</th>
                </tr>
              </thead>
              <tbody className="font-mono text-slate-800 dark:text-slate-200">
                {(['GK', 'DEF', 'MID', 'FWD'] as FplPosition[]).map((pos) => (
                  <tr key={pos} className="border-b border-slate-200/60 last:border-b-0 dark:border-slate-800/60">
                    <td className="py-1.5 font-bold">{pos}</td>
                    <td className="py-1.5">{POSITION_PRICE_BANDS[pos].cheap}</td>
                    <td className="py-1.5">{POSITION_PRICE_BANDS[pos].mid}</td>
                    <td className="py-1.5">{POSITION_PRICE_BANDS[pos].expensive}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Results */}
      {filteredRows.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/90 bg-white/90 p-8 text-center shadow-sm dark:border-slate-800/90 dark:bg-brand-stadium/90">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No players match the selected tier and position filters in{' '}
            <span className="font-bold text-slate-900 dark:text-white">{currentMeta.label}</span>.
          </p>
          <button
            type="button"
            onClick={() => {
              setTierFilter('all');
              setPosFilter('all');
            }}
            className="mt-3 rounded-lg bg-brand-green-day px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#00943D] dark:bg-brand-green dark:text-brand-black"
          >
            Reset Filters
          </button>
        </section>
      ) : (
        <div className="space-y-8">
          {TIER_SECTION_ORDER.filter((t) => tierFilter === 'all' || tierFilter === t).map((tier) => {
            const tierRows = groupedByTier[tier];
            if (tierRows.length === 0) return null;
            return (
              <section key={tier} aria-labelledby={`tier-heading-${tier}`}>
                <div className="mb-3 flex items-center justify-between">
                  <h2
                    id={`tier-heading-${tier}`}
                    className="text-base font-black tracking-tight text-slate-900 sm:text-lg dark:text-white"
                  >
                    {TIER_HEADINGS[tier]}
                  </h2>
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {tierRows.length} {tierRows.length === 1 ? 'player' : 'players'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {tierRows.map((player) => (
                    <FplRecommendationCard key={player.id} player={player} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
