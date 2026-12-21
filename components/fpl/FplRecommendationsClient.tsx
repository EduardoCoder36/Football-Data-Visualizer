'use client';

import React, { useMemo, useState } from 'react';
import {
  FplPosition,
  FplRecommendationRow,
  FplRecommendationsPayload,
  PriceTier,
  RecommendationCategory,
} from '@/lib/queries/fplRecommendations';
import { FplModelTeamPayload } from '@/lib/queries/fplModelTeam';
import { FplRecommendationCard } from './FplRecommendationCard';
import { FplFeatureCorner } from './FplFeatureCorner';
import { SplitPitchTrackerCard } from './SplitPitchTrackerCard';
import { SplitPitchXiPanel } from './SplitPitchXiPanel';

type ActiveTab = 'overview' | RecommendationCategory;

const TAB_META: Array<{
  key: ActiveTab;
  label: string;
  subtitle: string;
  activeClass: string;
}> = [
  {
    key: 'overview',
    label: 'Overview',
    subtitle: 'Weekly spotlight picks alongside our autonomous £100m SplitPitch XI squad.',
    activeClass:
      'border-brand-cyan-day bg-brand-cyan-day text-white shadow-sm dark:border-brand-cyan dark:bg-brand-cyan dark:text-brand-black',
  },
  {
    key: 'rise',
    label: 'On the Rise',
    subtitle: 'In-form regulars with reliable minutes and welcoming upcoming fixtures.',
    activeClass:
      'border-brand-green-day bg-brand-green-day text-white shadow-sm dark:border-brand-green dark:bg-brand-green dark:text-brand-black',
  },
  {
    key: 'decline',
    label: 'In Decline',
    subtitle: 'Popular picks facing cooling form, fitness doubts, lost minutes, or a tougher run.',
    activeClass:
      'border-rose-700 bg-rose-700 text-white shadow-sm dark:border-rose-400 dark:bg-rose-400 dark:text-brand-black',
  },
  {
    key: 'long_shot',
    label: 'Long Shots',
    subtitle: 'Low-owned differentials with genuine upside—every card flags the catch up front.',
    activeClass:
      'border-amber-600 bg-amber-600 text-white shadow-sm dark:border-amber-400 dark:bg-amber-400 dark:text-brand-black',
  },
];

const TIER_OPTIONS: Array<{ key: 'all' | PriceTier; label: string }> = [
  { key: 'all', label: 'All Tiers' },
  { key: 'cheap', label: 'Budget' },
  { key: 'mid', label: 'Mid-Price' },
  { key: 'expensive', label: 'Premium' },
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
  cheap: 'Budget Picks',
  mid: 'Mid-Price Picks',
  expensive: 'Premium Picks',
};

export interface FplRecommendationsClientProps {
  payload: FplRecommendationsPayload;
  modelTeam: FplModelTeamPayload;
}

export function FplRecommendationsClient({ payload, modelTeam }: FplRecommendationsClientProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [tierFilter, setTierFilter] = useState<'all' | PriceTier>('all');
  const [posFilter, setPosFilter] = useState<'all' | FplPosition>('all');

  const countsByCategory = useMemo(() => {
    const counts: Record<RecommendationCategory, number> = { rise: 0, decline: 0, long_shot: 0 };
    for (const r of payload.recommendations) {
      counts[r.category] += 1;
    }
    return counts;
  }, [payload.recommendations]);

  const filteredRows = useMemo(() => {
    if (activeTab === 'overview') return [];
    return payload.recommendations.filter((r) => {
      if (r.category !== activeTab) return false;
      if (tierFilter !== 'all' && r.price_tier !== tierFilter) return false;
      if (posFilter !== 'all' && r.position !== posFilter) return false;
      return true;
    });
  }, [payload.recommendations, activeTab, tierFilter, posFilter]);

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

  const currentMeta = TAB_META.find((c) => c.key === activeTab) || TAB_META[0];
  const activeGw =
    modelTeam.activeWeek?.gw ??
    (payload.asOfGw !== null ? Math.min(38, payload.asOfGw + 1) : null);

  const handleViewAll = (category: RecommendationCategory) => {
    setActiveTab(category);
    setTierFilter('all');
    setPosFilter('all');
  };

  const handleSelectPick = (
    category: RecommendationCategory,
    tier: PriceTier,
    position: FplPosition
  ) => {
    setActiveTab(category);
    setTierFilter(tier);
    setPosFilter(position);
  };

  if (payload.status !== 'ready') {
    const heading =
      payload.status === 'pending_migration'
        ? 'Recommendations Coming Soon'
        : payload.status === 'empty'
        ? 'No FPL Picks Published Yet'
        : 'Unable to Load FPL Recommendations';
    const description =
      payload.status === 'pending_migration'
        ? 'The latest player picks are still being prepared. Check back shortly once the next update completes.'
        : payload.status === 'empty'
        ? 'No player picks are currently available. Please check back after the next gameweek refresh.'
        : payload.errorMessage || 'A temporary error occurred while loading recommendations.';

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
      {/* Top Navigation & Controls Card */}
      <section
        aria-label="Filter FPL recommendations"
        className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-5 dark:border-slate-800/90 dark:bg-brand-stadium/95 dark:shadow-black/30"
      >
        {/* 4 Top Tabs: Overview | On the Rise | In Decline | Long Shots */}
        <div
          role="tablist"
          aria-label="Recommendation views"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {TAB_META.map((tab) => {
            const isActive = activeTab === tab.key;
            const badgeValue =
              tab.key === 'overview' ? 9 : countsByCategory[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day dark:focus-visible:ring-brand-cyan ${
                  isActive
                    ? tab.activeClass
                    : 'border-slate-300/80 bg-slate-50/90 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-brand-black/60 dark:text-slate-200 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-extrabold ${
                    isActive
                      ? 'bg-black/15 text-current dark:bg-black/20'
                      : 'bg-slate-200/90 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {badgeValue}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-xs font-medium text-slate-600 dark:text-slate-300">
          {currentMeta.subtitle}
        </p>

        {/* Price Tier + Position Filters (category tabs only) */}
        {activeTab !== 'overview' && (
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
            </div>
          </div>
        )}
      </section>

      {/* Active View */}
      {activeTab === 'overview' ? (
        <div
          className={`grid grid-cols-1 gap-6 lg:grid-cols-2 ${
            modelTeam.status === 'ready' ? 'lg:items-stretch' : 'items-start'
          }`}
        >
          <div className="flex flex-col gap-6">
            <FplFeatureCorner
              recommendations={payload.recommendations}
              asOfGw={payload.asOfGw}
              activeGw={activeGw}
              onViewAll={handleViewAll}
              onSelectPick={handleSelectPick}
            />
            <SplitPitchTrackerCard
              modelTeam={modelTeam}
              fallbackGw={activeGw}
              className="flex-1 justify-between"
            />
          </div>
          <SplitPitchXiPanel modelTeam={modelTeam} />
        </div>
      ) : filteredRows.length === 0 ? (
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
                <div className="mb-3.5 flex items-center justify-between">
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
