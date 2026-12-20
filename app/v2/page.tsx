'use client';

import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';
import V2MatchCard, {
  V2MatchPrediction,
  TeamTacticalProfileV2,
  RecentMatchResult,
} from '@/components/models/V2MatchCard';

const MODEL_VERSION = 'v2.2-dc-free';
const DEFAULT_SEASON = '2026/2027';

interface FixtureRow {
  id: number;
  season: string;
  matchday: number;
  kickoff: string;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
}

function getLastFiveResults(
  fixtures: FixtureRow[],
  teamId: number | null | undefined,
  beforeUtcDate: string,
  season: string | null | undefined,
  teamNameById: Record<number, string>
): RecentMatchResult[] {
  if (teamId === null || teamId === undefined) return [];
  const targetTeamId = Number(teamId);
  const cutoffMs = Date.parse(beforeUtcDate);
  if (!Number.isFinite(cutoffMs)) return [];
  const targetSeason = season || DEFAULT_SEASON;

  const prior = fixtures.filter((f) => {
    if (f.season !== targetSeason) return false;
    if (f.status !== 'FINISHED') return false;
    if (f.home_score === null || f.away_score === null) return false;
    if (Number(f.home_team_id) !== targetTeamId && Number(f.away_team_id) !== targetTeamId) {
      return false;
    }
    const kickoffMs = Date.parse(f.kickoff);
    return Number.isFinite(kickoffMs) && kickoffMs < cutoffMs;
  });

  // fixtures are ordered oldest-to-newest by kickoff; keep the last 5 in oldest-to-newest order
  return prior.slice(-5).map((f) => {
    const isHome = Number(f.home_team_id) === targetTeamId;
    const teamGoals = Number(isHome ? f.home_score : f.away_score);
    const oppGoals = Number(isHome ? f.away_score : f.home_score);
    const oppId = Number(isHome ? f.away_team_id : f.home_team_id);

    const result: 'W' | 'D' | 'L' =
      teamGoals > oppGoals ? 'W' : teamGoals === oppGoals ? 'D' : 'L';

    return {
      fixtureId: Number(f.id),
      result,
      scoreline: `${teamGoals}–${oppGoals}`,
      opponent: teamNameById[oppId] || `Club #${oppId}`,
      venue: isHome ? 'H' : 'A',
      kickoff: f.kickoff,
    };
  });
}

const browserSupabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

const V2_PREDICTION_SELECT =
  'id, match_id, season, model_version, home_team_id, away_team_id, home_team, away_team, matchday, utc_date, status, home_score, away_score, prob_home, prob_draw, prob_away, lambda_home, lambda_away, rho_param, tactical_delta, chaos_rating, home_floor, home_ceiling, away_floor, away_ceiling, home_form, away_form, home_rest_days, away_rest_days, home_fatigued, away_fatigued, rest_scope, rest_mod_home_atk, rest_mod_away_atk, home_avail_share, away_avail_share, avail_mod_home_atk, avail_mod_away_atk, clash_chance_delta, clash_finish_delta, clash_territory_delta, clash_discipline_delta, is_cold_start, generated_at';

const V2_PROFILE_SELECT =
  'team_id, team, season, matches_played, xg_matches_played, csv_matches_played, idx_attacking_threat, idx_finishing_accuracy, idx_territorial_pressure, idx_defensive_solidity, idx_discipline, idx_shot_suppression, idx_territory_resistance, dc_attack, dc_defense, form_score, floor, ceiling, chaos_index, archetype, model_version';

export default function V2DashboardPage() {
  const [v2Predictions, setV2Predictions] = useState<V2MatchPrediction[]>([]);
  const [fixtures, setFixtures] = useState<FixtureRow[]>([]);
  const [profilesById, setProfilesById] = useState<Record<number, TeamTacticalProfileV2>>({});
  const [profilesByName, setProfilesByName] = useState<Record<string, TeamTacticalProfileV2>>({});
  const [isLoadingGw, setIsLoadingGw] = useState(true);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [gwError, setGwError] = useState<string | null>(null);

  const [userSelected, setUserSelected] = useState(false);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const container = scrollerRef.current;
    if (!container) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    setCanScrollLeft(container.scrollLeft > 2);
    setCanScrollRight(container.scrollLeft < maxScrollLeft - 2);
  }, []);

  const handleScrollBy = useCallback((direction: 'left' | 'right') => {
    const container = scrollerRef.current;
    if (!container) return;
    const distance = Math.max(180, Math.round(container.clientWidth * 0.65));
    container.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  }, []);

  const fixtureById = useMemo(() => {
    const map = new Map<number, FixtureRow>();
    fixtures.forEach((f) => {
      map.set(Number(f.id), f);
    });
    return map;
  }, [fixtures]);

  const finishedFixtures = useMemo(
    () => fixtures.filter((f) => f.status === 'FINISHED'),
    [fixtures]
  );

  // Overlay live status/scores from public.fixtures while keeping predictions locked
  const resolvedPredictions = useMemo(() => {
    if (fixtureById.size === 0) return v2Predictions;
    return v2Predictions.map((p) => {
      const liveFixture = fixtureById.get(Number(p.match_id));
      if (!liveFixture) return p;
      return {
        ...p,
        status: liveFixture.status,
        home_score: liveFixture.home_score,
        away_score: liveFixture.away_score,
      };
    });
  }, [v2Predictions, fixtureById]);

  const earliestUpcomingMatchday = useMemo(() => {
    const upcoming = resolvedPredictions.find((p) => p.status !== 'FINISHED' && p.matchday);
    if (upcoming && upcoming.matchday) return Number(upcoming.matchday);
    if (resolvedPredictions.length > 0) {
      return Math.max(...resolvedPredictions.map((p) => Number(p.matchday)));
    }
    return 16;
  }, [resolvedPredictions]);

  const [selectedMatchday, setSelectedMatchday] = useState<number>(16);

  const availableMatchdays = useMemo(() => {
    const set = new Set<number>();
    resolvedPredictions.forEach((p) => {
      if (p.matchday) set.add(Number(p.matchday));
    });
    if (set.size === 0) {
      return Array.from({ length: 38 }, (_, i) => i + 1);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [resolvedPredictions]);

  useEffect(() => {
    if (!userSelected && resolvedPredictions.length > 0) {
      const upcoming = resolvedPredictions.find((p) => p.status !== 'FINISHED' && p.matchday);
      if (upcoming && upcoming.matchday) {
        setSelectedMatchday(Number(upcoming.matchday));
      } else {
        setSelectedMatchday(Math.max(...resolvedPredictions.map((p) => Number(p.matchday))));
      }
    }
  }, [resolvedPredictions, userSelected]);

  useEffect(() => {
    const container = scrollerRef.current;
    const pill = pillRefs.current.get(Number(selectedMatchday));
    if (!container || !pill) return;

    const containerRect = container.getBoundingClientRect();
    const pillRect = pill.getBoundingClientRect();
    const rawTargetLeft =
      container.scrollLeft +
      (pillRect.left - containerRect.left) -
      container.clientWidth / 2 +
      pillRect.width / 2;
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScrollLeft, rawTargetLeft));

    container.scrollTo({
      left: targetLeft,
      behavior: userSelected ? 'smooth' : 'auto',
    });
    updateScrollButtons();
  }, [selectedMatchday, availableMatchdays, userSelected, updateScrollButtons]);

  useEffect(() => {
    const container = scrollerRef.current;
    if (!container) return;

    updateScrollButtons();
    const rafId = window.requestAnimationFrame(updateScrollButtons);
    container.addEventListener('scroll', updateScrollButtons, { passive: true });
    window.addEventListener('resize', updateScrollButtons);

    return () => {
      window.cancelAnimationFrame(rafId);
      container.removeEventListener('scroll', updateScrollButtons);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [isInitialLoading, availableMatchdays, updateScrollButtons]);

  // Fetch active matchday predictions (v2.2-dc-free only)
  useEffect(() => {
    let isCancelled = false;

    async function fetchMatchdayPredictions() {
      const matchdayInt = Number(selectedMatchday);
      if (isNaN(matchdayInt)) return;

      setIsLoadingGw(true);
      setGwError(null);

      try {
        const { data, error } = await browserSupabase
          .from('match_predictions_v2')
          .select(V2_PREDICTION_SELECT)
          .eq('model_version', MODEL_VERSION)
          .eq('matchday', matchdayInt)
          .order('utc_date', { ascending: true });

        if (error) {
          if (!isCancelled) {
            setGwError(error.message || 'Error fetching fixtures from Supabase.');
          }
          return;
        }

        if (!isCancelled && data && data.length > 0) {
          setV2Predictions((prev) => {
            const map = new Map<string, V2MatchPrediction>();
            prev.forEach((p) => map.set(p.id, p));
            (data as V2MatchPrediction[]).forEach((p) => map.set(p.id, p));
            return Array.from(map.values());
          });
        }
      } catch (err) {
        if (!isCancelled) {
          setGwError(err instanceof Error ? err.message : 'Unknown query error');
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingGw(false);
        }
      }
    }

    fetchMatchdayPredictions();

    return () => {
      isCancelled = true;
    };
  }, [selectedMatchday]);

  // Initial mount: fetch full v2.2-dc-free predictions and team profiles
  useEffect(() => {
    let isCancelled = false;

    async function fetchFullDataset() {
      try {
        const [v2Res, profRes, fixRes] = await Promise.all([
          browserSupabase
            .from('match_predictions_v2')
            .select(V2_PREDICTION_SELECT)
            .eq('model_version', MODEL_VERSION)
            .order('matchday', { ascending: true })
            .order('utc_date', { ascending: true }),
          browserSupabase
            .from('team_tactical_profiles_v2')
            .select(V2_PROFILE_SELECT),
          browserSupabase
            .from('fixtures')
            .select('id, season, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score')
            .eq('season', DEFAULT_SEASON)
            .order('kickoff', { ascending: true }),
        ]);

        if (isCancelled) return;

        if (v2Res.error) {
          setGwError(v2Res.error.message || 'Error fetching predictions from Supabase.');
        } else if (v2Res.data) {
          setV2Predictions(v2Res.data as V2MatchPrediction[]);
        }

        if (fixRes.data) {
          setFixtures(fixRes.data as FixtureRow[]);
        }

        if (profRes.data) {
          const byId: Record<number, TeamTacticalProfileV2> = {};
          const byName: Record<string, TeamTacticalProfileV2> = {};
          (profRes.data as TeamTacticalProfileV2[]).forEach((p) => {
            if (p.team_id !== null && p.team_id !== undefined) {
              byId[Number(p.team_id)] = p;
            }
            byName[p.team] = p;
          });
          setProfilesById(byId);
          setProfilesByName(byName);
        }
      } catch (err) {
        if (!isCancelled) {
          setGwError(err instanceof Error ? err.message : 'Unknown query error');
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingGw(false);
          setIsInitialLoading(false);
        }
      }
    }

    fetchFullDataset();

    return () => {
      isCancelled = true;
    };
  }, []);

  const filteredMatches = useMemo(() => {
    const targetMatchday = Number(selectedMatchday);
    return resolvedPredictions.filter((p) => Number(p.matchday) === targetMatchday);
  }, [resolvedPredictions, selectedMatchday]);

  const isPastRound = Number(selectedMatchday) < Number(earliestUpcomingMatchday);

  // Live accuracy shown ONLY when finished locked v2.2-dc-free predictions exist
  const cumulativeAccuracy = useMemo(() => {
    const allFinished = resolvedPredictions.filter(
      (p) =>
        p.model_version === MODEL_VERSION &&
        p.status === 'FINISHED' &&
        p.home_score !== null &&
        p.away_score !== null
    );

    if (allFinished.length === 0) return null;

    let hits = 0;
    let doubleChanceHits = 0;

    allFinished.forEach((m) => {
      const actual =
        m.home_score! > m.away_score! ? 'H' : m.home_score! === m.away_score! ? 'D' : 'A';

      const maxP = Math.max(m.prob_home, m.prob_draw, m.prob_away);
      const topPick = maxP === m.prob_home ? 'H' : maxP === m.prob_away ? 'A' : 'D';

      const isHit = topPick === actual;
      const isDc =
        isHit ||
        (topPick === 'H' && actual === 'D') ||
        (topPick === 'A' && actual === 'D') ||
        (topPick === 'D' && (actual === 'H' || actual === 'A'));

      if (isHit) hits++;
      if (isDc) doubleChanceHits++;
    });

    return {
      total: allFinished.length,
      hits,
      doubleChanceHits,
      hitRate: Math.round((hits / allFinished.length) * 100),
      dcRate: Math.round((doubleChanceHits / allFinished.length) * 100),
    };
  }, [resolvedPredictions]);

  const roundAccuracy = useMemo(() => {
    if (!isPastRound) return null;
    const completed = filteredMatches.filter(
      (p) =>
        p.model_version === MODEL_VERSION &&
        p.status === 'FINISHED' &&
        p.home_score !== null &&
        p.away_score !== null
    );
    if (completed.length === 0) return null;

    let hits = 0;
    completed.forEach((m) => {
      const actual =
        m.home_score! > m.away_score! ? 'H' : m.home_score! === m.away_score! ? 'D' : 'A';
      const maxP = Math.max(m.prob_home, m.prob_draw, m.prob_away);
      const topPick = maxP === m.prob_home ? 'H' : maxP === m.prob_away ? 'A' : 'D';
      if (topPick === actual) hits++;
    });

    return {
      hits,
      total: completed.length,
      rate: Math.round((hits / completed.length) * 100),
    };
  }, [filteredMatches, isPastRound]);

  const teamNameById = useMemo(() => {
    const map: Record<number, string> = {};
    Object.entries(profilesById).forEach(([id, prof]) => {
      map[Number(id)] = prof.team;
    });
    v2Predictions.forEach((p) => {
      if (p.home_team_id !== null && p.home_team_id !== undefined && !map[Number(p.home_team_id)]) {
        map[Number(p.home_team_id)] = p.home_team;
      }
      if (p.away_team_id !== null && p.away_team_id !== undefined && !map[Number(p.away_team_id)]) {
        map[Number(p.away_team_id)] = p.away_team;
      }
    });
    return map;
  }, [profilesById, v2Predictions]);

  const isPredictionsRebuilding = !isInitialLoading && !gwError && v2Predictions.length === 0;

  return (
    <main className="min-h-screen px-4 py-8 text-slate-900 sm:px-6 lg:px-8 selection:bg-brand-green selection:text-brand-black dark:text-neutral-100">
      <div className="relative mx-auto max-w-5xl">
        {/* Hero Section */}
        <div className="mb-8 text-center sm:text-left">
          <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl lg:text-5xl leading-tight dark:text-white">
            Tactical Matchday Intelligence
          </h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-slate-600 leading-relaxed dark:text-neutral-400">
            Dynamic predictions based on real-world form, player availability, and tactical style.
          </p>
        </div>

        {isInitialLoading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-300/80 bg-white/95 p-12 text-center shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/30 dark:shadow-none">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-green-day dark:border-emerald-500 border-t-transparent mb-3" />
            <p className="text-sm text-slate-800 dark:text-neutral-300 font-medium">
              Loading matchday predictions...
            </p>
            <p className="text-xs text-slate-600 dark:text-neutral-500 mt-1">
              Fetching the latest Premier League forecasts
            </p>
          </div>
        ) : isPredictionsRebuilding ? (
          <section
            aria-label="Predictions status"
            className="rounded-2xl border border-slate-300/80 bg-white/95 p-8 text-center shadow-sm shadow-slate-900/[0.04] backdrop-blur-md sm:p-12 dark:border-neutral-800 dark:bg-neutral-900/60 dark:shadow-none"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-800 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
              Awaiting Forecast Sync
            </span>

            <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              No Predictions Available Yet
            </h2>

            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-neutral-400">
              Once upcoming Premier League fixtures are synced, match probabilities, underlying form, and tactical matchup breakdowns will appear here.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/visualizer"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-brand-green-day/20 transition-all hover:bg-[#008C3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:bg-emerald-500 dark:text-neutral-950 dark:shadow-emerald-500/20 dark:hover:bg-emerald-400"
              >
                <span>Open Trajectory Visualizer</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/matches"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300/90 bg-slate-50 px-5 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <span>Explore Gameweek Matches</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Cumulative Accuracy Banner — shown strictly when finished locked v2.2-dc-free rows exist */}
            {cumulativeAccuracy && (
              <div className="mb-8 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center">
                <div className="rounded-xl border border-slate-300/80 bg-white/95 p-3.5 shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/40 dark:shadow-none">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-neutral-400 uppercase tracking-wider">
                    Matches Evaluated
                  </div>
                  <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 dark:text-white font-mono">
                    {cumulativeAccuracy.total}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-300/90 bg-emerald-50/95 p-3.5 shadow-sm shadow-slate-900/[0.03] dark:border-emerald-500/20 dark:bg-emerald-950/10 dark:shadow-none">
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    Top Pick Hit Rate
                  </div>
                  <div className="mt-1 text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono">
                    {cumulativeAccuracy.hitRate}%
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-neutral-400 mt-0.5">
                    {cumulativeAccuracy.hits}/{cumulativeAccuracy.total} Outcomes
                  </div>
                </div>

                <div className="rounded-xl border border-amber-300/90 bg-amber-50/95 p-3.5 shadow-sm shadow-slate-900/[0.03] dark:border-amber-500/20 dark:bg-amber-950/10 dark:shadow-none">
                  <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-400 uppercase tracking-wider">
                    Double Chance Rate
                  </div>
                  <div className="mt-1 text-xl sm:text-2xl font-black text-amber-800 dark:text-amber-400 font-mono">
                    {cumulativeAccuracy.dcRate}%
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-neutral-400 mt-0.5">
                    {cumulativeAccuracy.doubleChanceHits}/{cumulativeAccuracy.total} Top 2 Picks
                  </div>
                </div>

                <div className="rounded-xl border border-sky-300/90 bg-sky-50/95 p-3.5 shadow-sm shadow-slate-900/[0.03] dark:border-sky-500/20 dark:bg-sky-950/10 dark:shadow-none">
                  <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 uppercase tracking-wider">
                    Next Live Matchweek
                  </div>
                  <div className="mt-1 text-xl sm:text-2xl font-black text-sky-700 dark:text-sky-400 font-mono">
                    GW {earliestUpcomingMatchday}
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-neutral-400 mt-0.5">
                    Upcoming Round
                  </div>
                </div>
              </div>
            )}

            {/* Gameweek Selector Horizontal Scroller */}
            <div className="mb-6">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600 dark:text-neutral-400">
                <span className="font-semibold text-slate-800 dark:text-neutral-300">
                  Select Matchweek
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUserSelected(true);
                    setSelectedMatchday(Number(earliestUpcomingMatchday));
                  }}
                  className="text-xs font-semibold text-brand-green-day hover:text-[#008C3A] transition-colors dark:text-emerald-400 dark:hover:text-emerald-300"
                >
                  Jump to Live Round (GW {earliestUpcomingMatchday}) →
                </button>
              </div>

              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleScrollBy('left')}
                  disabled={!canScrollLeft}
                  aria-label="Scroll matchweeks left"
                  className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-300/80 bg-white/95 text-slate-700 shadow-sm transition-all hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/95 disabled:hover:text-slate-700 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-neutral-300 dark:shadow-none dark:hover:bg-neutral-800 dark:hover:text-white dark:disabled:hover:bg-neutral-900/80 dark:disabled:hover:text-neutral-300"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>

                <div
                  ref={scrollerRef}
                  className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  {availableMatchdays.map((gw) => {
                    const isSelected = Number(selectedMatchday) === Number(gw);
                    const isLive = Number(gw) === Number(earliestUpcomingMatchday);
                    const isPast = Number(gw) < Number(earliestUpcomingMatchday);

                    return (
                      <button
                        key={gw}
                        ref={(el) => {
                          if (el) {
                            pillRefs.current.set(Number(gw), el);
                          } else {
                            pillRefs.current.delete(Number(gw));
                          }
                        }}
                        type="button"
                        onClick={() => {
                          setUserSelected(true);
                          setSelectedMatchday(Number(gw));
                        }}
                        className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                          isSelected
                            ? 'bg-brand-green-day text-white shadow-lg shadow-brand-green-day/20 dark:bg-emerald-500 dark:text-neutral-950 dark:shadow-emerald-500/20'
                            : isLive
                            ? 'bg-white/95 border border-brand-green-day/60 text-brand-green-day shadow-sm hover:bg-emerald-50 dark:bg-neutral-900 dark:border-emerald-500/50 dark:text-emerald-300 dark:shadow-none dark:hover:bg-neutral-800'
                            : isPast
                            ? 'bg-white/95 border border-slate-300/80 text-slate-700 shadow-sm hover:text-slate-950 hover:bg-white dark:bg-neutral-900/60 dark:border-neutral-800 dark:text-neutral-400 dark:shadow-none dark:hover:text-neutral-200 dark:hover:bg-neutral-900'
                            : 'bg-white/85 border border-slate-300/70 text-slate-600 hover:text-slate-900 hover:bg-white dark:bg-neutral-900/30 dark:border-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-300'
                        }`}
                      >
                        <span>GW {gw}</span>
                        {isLive && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full animate-pulse ${
                              isSelected ? 'bg-white dark:bg-neutral-950' : 'bg-brand-green-day dark:bg-emerald-400'
                            }`}
                          />
                        )}
                        {isPast && (
                          <span
                            className={`text-[10px] ${
                              isSelected ? 'text-white/90 dark:text-neutral-950/80' : 'text-slate-500 dark:text-neutral-400'
                            }`}
                          >
                            ✓
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleScrollBy('right')}
                  disabled={!canScrollRight}
                  aria-label="Scroll matchweeks right"
                  className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-300/80 bg-white/95 text-slate-700 shadow-sm transition-all hover:bg-white hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-white/95 disabled:hover:text-slate-700 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-neutral-300 dark:shadow-none dark:hover:bg-neutral-800 dark:hover:text-white dark:disabled:hover:bg-neutral-900/80 dark:disabled:hover:text-neutral-300"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Dynamic Forecast Notice on Upcoming Gameweeks */}
            {!isPastRound && (
              <div className="mb-6 rounded-xl border border-sky-300/80 bg-sky-50/95 p-3.5 sm:p-4 text-xs text-sky-900 flex items-start gap-3 dark:border-sky-500/30 dark:bg-sky-950/20 dark:text-sky-200">
                <span className="text-base" aria-hidden="true">⚡</span>
                <div>
                  <span className="font-bold">Dynamic Forecast Notice:</span> Predictions update regularly as team form, player injuries, and match schedules evolve. Finished matches remain locked.
                </div>
              </div>
            )}

            {/* Round Performance Badge for Past Gameweeks */}
            {isPastRound && roundAccuracy && (
              <div className="mb-6 rounded-xl border border-emerald-300/80 bg-emerald-50/95 p-3.5 sm:p-4 text-xs text-emerald-900 flex items-center justify-between dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-200">
                <div className="flex items-center gap-2">
                  <span className="text-base" aria-hidden="true">🎯</span>
                  <span>
                    <strong className="text-slate-950 dark:text-white">Gameweek {selectedMatchday} Completed:</strong>{' '}
                    Top pick correctly forecasted{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {roundAccuracy.hits}/{roundAccuracy.total}
                    </strong>{' '}
                    outcomes ({roundAccuracy.rate}% Accuracy).
                  </span>
                </div>
              </div>
            )}

            {/* Matches Grid */}
            <div className="space-y-4">
              {isLoadingGw && filteredMatches.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-300/80 bg-white/95 p-12 text-center shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/30 dark:shadow-none">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-green-day dark:border-emerald-500 border-t-transparent mb-3" />
                  <p className="text-sm text-slate-800 dark:text-neutral-300 font-medium">
                    Loading Gameweek {selectedMatchday} fixtures...
                  </p>
                </div>
              ) : filteredMatches.length > 0 ? (
                filteredMatches.map((m) => {
                  const hProfile =
                    (m.home_team_id !== null && m.home_team_id !== undefined
                      ? profilesById[Number(m.home_team_id)]
                      : undefined) ||
                    profilesByName[m.home_team] ||
                    null;
                  const aProfile =
                    (m.away_team_id !== null && m.away_team_id !== undefined
                      ? profilesById[Number(m.away_team_id)]
                      : undefined) ||
                    profilesByName[m.away_team] ||
                    null;

                  const homeRecentResults = getLastFiveResults(
                    finishedFixtures,
                    m.home_team_id,
                    m.utc_date,
                    m.season,
                    teamNameById
                  );
                  const awayRecentResults = getLastFiveResults(
                    finishedFixtures,
                    m.away_team_id,
                    m.utc_date,
                    m.season,
                    teamNameById
                  );

                  return (
                    <V2MatchCard
                      key={m.id}
                      match={m}
                      homeProfile={hProfile}
                      awayProfile={aProfile}
                      homeRecentResults={homeRecentResults}
                      awayRecentResults={awayRecentResults}
                    />
                  );
                })
              ) : (
                <div className="rounded-2xl border border-slate-300/80 bg-white/95 p-12 text-center text-sm text-slate-600 shadow-sm shadow-slate-900/[0.04] dark:border-neutral-800 dark:bg-neutral-900/30 dark:text-neutral-400 dark:shadow-none">
                  {gwError ? (
                    <div className="text-rose-700 dark:text-rose-400">
                      <p className="font-bold">Error loading Gameweek {selectedMatchday} fixtures</p>
                      <p className="text-xs text-slate-600 dark:text-neutral-400 mt-1 font-mono">{gwError}</p>
                    </div>
                  ) : (
                    <p>No fixtures available for Gameweek {selectedMatchday}.</p>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <footer className="mt-16 border-t border-slate-300/80 pt-8 text-center text-xs text-slate-600 space-y-2 dark:border-neutral-900 dark:text-neutral-400">
          <p>
            Predictions update regularly throughout the season based on underlying team performance, squad availability, and match schedules.
          </p>
          <p>
            Forecasts are provided for informational and analytical purposes.
          </p>
        </footer>
      </div>
    </main>
  );
}
