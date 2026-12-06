'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import MatchPredictionCard, { MatchPrediction } from '@/components/models/MatchPredictionCard';

const browserSupabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function PredictionsPage() {
  const [predictions, setPredictions] = useState<MatchPrediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadPredictions() {
      setLoading(true);
      const { data, error } = await browserSupabase
        .from('match_predictions')
        .select('*')
        .order('match_date', { ascending: true });

      if (!error && data) {
        setPredictions(data as MatchPrediction[]);
      }
      setLoading(false);
    }

    loadPredictions();
  }, []);

  // Extract unique gameweeks sorted numerically
  const availableGameweeks = useMemo(() => {
    const set = new Set<string>();
    predictions.forEach((p) => {
      if (p.gameweek) set.add(p.gameweek);
    });
    return Array.from(set).sort((a, b) => {
      const numA = parseInt(a, 10);
      const numB = parseInt(b, 10);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.localeCompare(b);
    });
  }, [predictions]);

  // Determine the earliest upcoming/unplayed gameweek
  const earliestUpcomingGameweek = useMemo(() => {
    const upcoming = predictions.find((p) => !p.actual_score && p.gameweek);
    if (upcoming?.gameweek) return upcoming.gameweek;
    return availableGameweeks[availableGameweeks.length - 1] || '1';
  }, [predictions, availableGameweeks]);

  // Active gameweek state
  const [selectedGameweek, setSelectedGameweek] = useState<string>('1');

  useEffect(() => {
    if (earliestUpcomingGameweek) {
      setSelectedGameweek(earliestUpcomingGameweek);
    }
  }, [earliestUpcomingGameweek]);

  // Filter matches for the selected gameweek
  const filteredMatches = useMemo(() => {
    return predictions.filter((p) => p.gameweek === selectedGameweek);
  }, [predictions, selectedGameweek]);

  // Gameweek round classification
  const currentGwNum = parseInt(selectedGameweek, 10);
  const liveGwNum = parseInt(earliestUpcomingGameweek, 10);
  const isPastRound = !isNaN(currentGwNum) && !isNaN(liveGwNum) && currentGwNum < liveGwNum;
  const isFutureRound = !isNaN(currentGwNum) && !isNaN(liveGwNum) && currentGwNum > liveGwNum;
  const isLiveRound = selectedGameweek === earliestUpcomingGameweek;

  // Calculate accuracy statistics for completed rounds
  const accuracyStats = useMemo(() => {
    if (!isPastRound) return null;
    const completed = filteredMatches.filter((p) => p.actual_score && p.actual_result);
    if (completed.length === 0) return null;

    let hits = 0;
    let doubleChanceHits = 0;

    for (const m of completed) {
      const favoredCode =
        m.favored === 'Home' ? 'H' : m.favored === 'Away' ? 'A' : m.favored === 'Draw' ? 'D' : '';
      const isHit = favoredCode === m.actual_result;

      const isDoubleChance =
        !isHit &&
        ((favoredCode === 'H' && m.actual_result === 'D') ||
          (favoredCode === 'A' && m.actual_result === 'D') ||
          (favoredCode === 'D' && (m.actual_result === 'H' || m.actual_result === 'A')));
      const isDc = isHit || isDoubleChance;

      if (isHit) hits++;
      if (isDc) doubleChanceHits++;
    }

    return {
      hits,
      doubleChanceHits,
      total: completed.length,
      hitRate: Math.round((hits / completed.length) * 100),
      dcRate: Math.round((doubleChanceHits / completed.length) * 100),
    };
  }, [filteredMatches, isPastRound]);

  return (
    <main className="min-h-screen px-4 py-8 text-slate-900 sm:px-6 lg:px-8 dark:text-neutral-100">
      <div className="mx-auto max-w-4xl">
        {/* Navigation Breadcrumb */}
        <div className="mb-8 flex items-center justify-between text-xs text-slate-600 border-b border-slate-300/80 pb-4 dark:text-neutral-400 dark:border-neutral-800/80">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="flex items-center gap-1.5 font-medium text-slate-700 hover:text-brand-green-day transition-colors dark:text-neutral-300 dark:hover:text-white"
            >
              <span>←</span>
              <span>Home</span>
            </Link>
            <span className="text-slate-300 dark:text-neutral-700">/</span>
            <span className="text-slate-900 font-semibold dark:text-neutral-200">
              Legacy V1 Predictions
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/v2"
              className="text-slate-600 hover:text-brand-green-day transition-colors dark:text-neutral-400 dark:hover:text-emerald-400"
            >
              Predictions V2 →
            </Link>
            <Link
              href="/visualizer"
              className="text-slate-600 hover:text-brand-green-day transition-colors dark:text-neutral-400 dark:hover:text-emerald-400"
            >
              Visualisations →
            </Link>
          </div>
        </div>

        {/* Header Section */}
        <div className="mb-8 text-center sm:text-left">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
            Match Predictions (Legacy V1)
          </h1>
          <p className="mt-2 text-base text-slate-600 dark:text-neutral-400">
            18-month rolling performance baselines, Rock-Paper-Scissors tactical clash modifiers,
            and calibrated Softmax probabilities.
          </p>
        </div>

        {/* Horizontal Scrollable Gameweek Pill Selector */}
        {availableGameweeks.length > 0 && (
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-neutral-400">
              <span>Select Matchweek</span>
              <span>
                {filteredMatches.length} {isPastRound ? 'Completed Matches' : 'Fixtures'}
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-neutral-800">
              {availableGameweeks.map((gw) => {
                const isSelected = selectedGameweek === gw;
                const isLive = gw === earliestUpcomingGameweek;
                const gwNum = parseInt(gw, 10);
                const isPast = !isNaN(gwNum) && !isNaN(liveGwNum) && gwNum < liveGwNum;

                return (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => setSelectedGameweek(gw)}
                    className={`relative flex-shrink-0 flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all ${
                      isSelected
                        ? 'bg-brand-green-day text-white shadow-md shadow-brand-green-day/20 dark:bg-emerald-500 dark:text-neutral-950 dark:shadow-emerald-500/20'
                        : 'bg-white/95 border border-slate-300/80 text-slate-700 shadow-sm hover:border-slate-400/80 hover:text-slate-950 dark:bg-neutral-900 dark:border-neutral-800 dark:text-neutral-400 dark:shadow-none dark:hover:border-neutral-700 dark:hover:text-neutral-100'
                    }`}
                  >
                    <span>GW {gw}</span>
                    {isLive && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                          isSelected
                            ? 'bg-white/25 text-white dark:bg-neutral-950/20 dark:text-neutral-950'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400'
                        }`}
                      >
                        Live
                      </span>
                    )}
                    {isPast && !isSelected && (
                      <span className="text-[10px] text-slate-500 dark:text-neutral-500 font-mono">✓</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Dynamic Contextual Banners */}
        {isFutureRound && (
          <div className="mb-8 rounded-xl border border-amber-300/90 bg-amber-50/95 p-4 sm:p-5 text-amber-900 backdrop-blur-sm dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-start gap-3">
              <span className="text-xl sm:text-2xl flex-shrink-0">⚠️</span>
              <div>
                <h4 className="text-sm sm:text-base font-bold text-amber-950 dark:text-amber-100">
                  Future Projections
                </h4>
                <p className="mt-1 text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                  These ratings are calculated from current 18-month rolling baselines.
                  Probabilities will dynamically recalculate as intermediate matchday results are
                  completed.
                </p>
              </div>
            </div>
          </div>
        )}

        {isPastRound && accuracyStats && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300/90 bg-emerald-50/95 p-4 sm:p-5 backdrop-blur-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-200/80 text-emerald-800 font-bold text-base dark:bg-emerald-500/20 dark:text-emerald-400">
                ✓
              </div>
              <div>
                <p className="text-xs uppercase font-semibold tracking-wider text-emerald-800 dark:text-emerald-400">
                  Gameweek {selectedGameweek} Historical Performance
                </p>
                <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Model Record: {accuracyStats.hits}/{accuracyStats.total} Top-Pick Hits (
                  {accuracyStats.hitRate}%)
                </h4>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-white/90 border border-slate-200 px-3 py-1.5 text-xs text-slate-700 dark:bg-neutral-900/80 dark:border-neutral-700/60 dark:text-neutral-300">
                Double Chance:{' '}
                <strong className="text-amber-700 dark:text-amber-400 font-semibold">
                  {accuracyStats.doubleChanceHits}/{accuracyStats.total}
                </strong>{' '}
                ({accuracyStats.dcRate}%)
              </span>
            </div>
          </div>
        )}

        {isLiveRound && !loading && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300/80 bg-white/95 p-4 shadow-sm shadow-slate-900/[0.04] backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/60 dark:shadow-none">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-green-day dark:bg-emerald-500" />
              </span>
              <span className="text-sm font-semibold text-slate-900 dark:text-neutral-200">
                Active Matchweek (Gameweek {selectedGameweek}):{' '}
                <span className="font-normal text-slate-600 dark:text-neutral-400">Upcoming Fixtures Projected</span>
              </span>
            </div>
            <span className="text-xs text-slate-600 dark:text-neutral-400 font-medium">
              Calibrated Softmax &amp; RPS Modifiers
            </span>
          </div>
        )}

        {/* Prediction Cards Grid */}
        {loading ? (
          <div className="rounded-xl border border-slate-300/80 bg-white/95 p-12 text-center text-slate-600 shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-400 dark:shadow-none">
            Loading Match Predictions...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
              {filteredMatches.map((match) => (
                <MatchPredictionCard key={match.id} match={match} />
              ))}
            </div>

            {filteredMatches.length === 0 && (
              <div className="rounded-xl border border-slate-300/80 bg-white/95 p-8 text-center text-slate-600 shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/40 dark:text-neutral-400 dark:shadow-none">
                No fixtures found for Gameweek {selectedGameweek}.
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
