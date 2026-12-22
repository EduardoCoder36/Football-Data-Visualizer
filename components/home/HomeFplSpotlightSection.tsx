import React from 'react';
import Link from 'next/link';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { HomeFplSpotlightPick } from '@/lib/queries/homeOverview';
import { PRICE_TIER_LABELS, RecommendationCategory } from '@/lib/queries/fplRecommendations';

const CATEGORY_META: Record<
  RecommendationCategory,
  {
    title: string;
    actionLabel: string;
    topBorder: string;
    badgeClass: string;
    ctaClass: string;
  }
> = {
  rise: {
    title: 'On the Rise',
    actionLabel: 'Buy',
    topBorder: 'border-t-brand-green-day dark:border-t-brand-green',
    badgeClass:
      'border-brand-green-day/25 bg-brand-green-day/12 text-brand-green-day dark:border-brand-green/35 dark:bg-brand-green/15 dark:text-brand-green',
    ctaClass: 'text-brand-green-day hover:text-[#00692B] dark:text-brand-green dark:hover:text-emerald-300',
  },
  decline: {
    title: 'In Decline',
    actionLabel: 'Sell',
    topBorder: 'border-t-rose-700 dark:border-t-rose-400',
    badgeClass:
      'border-rose-700/25 bg-rose-100 text-rose-900 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200',
    ctaClass: 'text-rose-800 hover:text-rose-950 dark:text-rose-300 dark:hover:text-rose-200',
  },
  long_shot: {
    title: 'Long Shot',
    actionLabel: 'High-Risk Punt',
    topBorder: 'border-t-amber-600 dark:border-t-amber-400',
    badgeClass:
      'border-amber-700/25 bg-amber-100 text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
    ctaClass: 'text-amber-900 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200',
  },
};

const DIFF_CLASSES: Record<number, string> = {
  1: 'border-emerald-700/25 bg-emerald-100 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200',
  2: 'border-green-700/20 bg-green-50 text-green-900 dark:border-green-400/25 dark:bg-green-500/15 dark:text-green-200',
  3: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
  4: 'border-amber-700/25 bg-amber-100 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-200',
  5: 'border-rose-700/25 bg-rose-100 text-rose-900 dark:border-rose-400/30 dark:bg-rose-500/20 dark:text-rose-200',
};

export interface HomeFplSpotlightSectionProps {
  picks: HomeFplSpotlightPick[];
  asOfGw: number | null;
}

export function HomeFplSpotlightSection({ picks, asOfGw }: HomeFplSpotlightSectionProps) {
  return (
    <section aria-labelledby="fpl-spotlight-heading" className="mt-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-green-day dark:text-brand-green">
            Fantasy Premier League{asOfGw !== null ? ` • Updated after GW ${asOfGw}` : ''}
          </p>
          <h2
            id="fpl-spotlight-heading"
            className="mt-0.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white"
          >
            FPL Recommendations
          </h2>
        </div>

        <Link
          href="/fpl-recommendations"
          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-green-day/35 bg-brand-green-day/10 px-3.5 py-2 text-xs font-bold text-brand-green-day transition-colors hover:bg-brand-green-day/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-brand-green/35 dark:bg-brand-green/15 dark:text-brand-green dark:hover:bg-brand-green/25"
        >
          <span>All FPL Picks</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>

      {picks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300/90 bg-white/80 p-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-brand-stadium/60 dark:text-slate-400">
          Weekly FPL spotlight picks will appear here after the next automated refresh.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {picks.map((pick) => {
            const meta = CATEGORY_META[pick.category];

            return (
              <article
                key={pick.id}
                className={`flex h-full flex-col justify-between rounded-2xl border border-slate-300/80 border-t-[3px] bg-white/95 p-5 shadow-sm shadow-slate-900/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none ${meta.topBorder}`}
              >
                <div>
                  {/* Category Header */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      {meta.title}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.actionLabel}
                    </span>
                  </div>

                  {/* Player Row */}
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <GenericTeamCrest
                        team={{ id: pick.teamId, name: pick.teamName, tla: pick.teamTla }}
                        size={36}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-black text-slate-900 dark:text-white">
                          {pick.webName}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          {pick.teamTla} · {pick.position} · {PRICE_TIER_LABELS[pick.priceTier]}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono">
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        £{pick.priceM.toFixed(1)}m
                      </div>
                      <div className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-400">
                        {pick.selectedByPercent.toFixed(1)}% owned
                      </div>
                    </div>
                  </div>

                  {/* Long Shot Risk Note */}
                  {pick.category === 'long_shot' && pick.riskTag && (
                    <div className="mt-3">
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-700/25 bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-200">
                        <span aria-hidden="true">▲</span>
                        <span>{pick.riskTag}</span>
                      </span>
                    </div>
                  )}

                  {/* Plain-English "Why" */}
                  <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-brand-black/65">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Why
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {pick.rationale}
                    </p>
                  </div>

                  {/* Next 3 Fixtures */}
                  {pick.upcomingFixtures.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                        Next:
                      </span>
                      {pick.upcomingFixtures.map((fx) => (
                        <span
                          key={`${pick.id}-gw${fx.gw}`}
                          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            DIFF_CLASSES[fx.difficulty] || DIFF_CLASSES[3]
                          }`}
                        >
                          {fx.opponent_tla} ({fx.is_home ? 'H' : 'A'})
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-3 dark:border-slate-800/80">
                  <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {pick.projectedPtsNext5.toFixed(1)} proj. pts (5 GW)
                  </span>
                  <Link
                    href="/fpl-recommendations"
                    className={`inline-flex items-center gap-1 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day rounded ${meta.ctaClass}`}
                  >
                    <span>Watchlist</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default HomeFplSpotlightSection;
