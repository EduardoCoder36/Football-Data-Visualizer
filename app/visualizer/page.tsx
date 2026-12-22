'use client';

import React, { useState, useEffect, useRef } from 'react';
import TeamSelectorBar, { TeamOption } from '@/components/analytics/TeamSelectorBar';
import TrajectoryChart, {
  TrajectoryDataRow,
  ViewMode,
} from '@/components/analytics/TrajectoryChart';
import FixtureResultsTable from '@/components/analytics/FixtureResultsTable';
import GenericTeamCrest from '@/components/analytics/GenericTeamCrest';
import { deriveSeasonPairFromDate, getSeasonPair } from '@/services/teamMetricsService';
import { supabase } from '@/lib/supabaseClient';

const ARSENAL_ID = 57;
const MAX_COMPARISON_TEAMS = 2;

const HERO_LINE_LEGEND = [
  {
    label: 'This Season',
    note: 'Current club pace',
    badge: 'Solid',
    lineClass: 'border-t-2 border-brand-green-day dark:border-brand-green',
  },
  {
    label: 'Last Season',
    note: 'Same matchweek stage',
    badge: 'Dashed',
    lineClass: 'border-t-2 border-dashed border-slate-500 dark:border-slate-300',
  },
  {
    label: 'Same Opponents',
    note: 'Matching fixtures last year',
    badge: 'Dotted',
    lineClass: 'border-t-2 border-dotted border-brand-cyan-day dark:border-brand-cyan',
  },
] as const;

export default function VisualizerPage() {
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [trajectories, setTrajectories] = useState<TrajectoryDataRow[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([ARSENAL_ID]);
  const [viewMode, setViewMode] = useState<ViewMode>('comparison');
  const [isChartExpanded, setIsChartExpanded] = useState(false);
  const [maxSelectionError, setMaxSelectionError] = useState<string | null>(null);
  const errorTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeSeason, setActiveSeason] = useState<string>(
    () => deriveSeasonPairFromDate().currentSeason
  );
  const [loading, setLoading] = useState(true);

  const triggerSelectionError = (msg: string) => {
    setMaxSelectionError(msg);
    if (errorTimeoutRef.current) {
      clearTimeout(errorTimeoutRef.current);
    }
    errorTimeoutRef.current = setTimeout(() => {
      setMaxSelectionError(null);
    }, 3500);
  };

  const clearSelectionError = () => {
    setMaxSelectionError(null);
    if (errorTimeoutRef.current) {
      clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (errorTimeoutRef.current) {
        clearTimeout(errorTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    async function loadData() {
      setLoading(true);

      const { currentSeason } = await getSeasonPair(supabase);
      setActiveSeason(currentSeason);

      const { data: activeFixtures } = await supabase
        .from('fixtures')
        .select('id, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score')
        .eq('season', currentSeason)
        .order('kickoff', { ascending: true });

      const activeTeamIds = new Set((activeFixtures || []).map((f) => f.home_team_id));

      const { data: teamRows } = await supabase
        .from('teams')
        .select('id, name, short_name, tla, is_promoted')
        .order('name', { ascending: true });

      const { data: trajectoryRows } = await supabase
        .from('team_trajectories')
        .select(
          'team_id, games_played, is_completed, cumulative_points, cumulative_goals_for, cumulative_goals_against, baseline_points, baseline_goals_for, baseline_goals_against, same_opponent_points, same_opponent_goals_for, same_opponent_goals_against'
        )
        .eq('season', currentSeason)
        .order('games_played', { ascending: true });

      if (teamRows) {
        const activeClubs = teamRows.filter((t) =>
          activeTeamIds.size > 0 ? activeTeamIds.has(t.id) : true
        );

        setTeams(
          activeClubs.map((t) => ({
            id: t.id,
            name: t.name,
            shortName: t.short_name,
            tla: t.tla,
            isPromoted: t.is_promoted,
          }))
        );
      }

      // Reconcile trajectoryRows with any newly FINISHED fixtures not yet precomputed
      const baseTrajectories: TrajectoryDataRow[] = [...(trajectoryRows || [])];
      if (activeFixtures && activeFixtures.length > 0) {
        const finishedByTeam = new Map<number, typeof activeFixtures>();
        activeFixtures.forEach((f) => {
          if (f.status === 'FINISHED' && f.home_score !== null && f.away_score !== null) {
            if (!finishedByTeam.has(f.home_team_id)) finishedByTeam.set(f.home_team_id, []);
            if (!finishedByTeam.has(f.away_team_id)) finishedByTeam.set(f.away_team_id, []);
            finishedByTeam.get(f.home_team_id)!.push(f);
            finishedByTeam.get(f.away_team_id)!.push(f);
          }
        });

        finishedByTeam.forEach((teamFinished, teamId) => {
          const existingForTeam = baseTrajectories
            .filter((r) => r.team_id === teamId)
            .sort((a, b) => a.games_played - b.games_played);
          const maxExistingGP =
            existingForTeam.length > 0
              ? existingForTeam[existingForTeam.length - 1].games_played
              : 0;

          if (teamFinished.length > maxExistingGP) {
            let cumPts =
              existingForTeam.length > 0
                ? existingForTeam[existingForTeam.length - 1].cumulative_points
                : 0;
            let cumGf =
              existingForTeam.length > 0
                ? existingForTeam[existingForTeam.length - 1].cumulative_goals_for
                : 0;
            let cumGa =
              existingForTeam.length > 0
                ? existingForTeam[existingForTeam.length - 1].cumulative_goals_against
                : 0;

            for (let i = maxExistingGP; i < teamFinished.length; i++) {
              const m = teamFinished[i];
              const isHome = m.home_team_id === teamId;
              const gf = (isHome ? m.home_score : m.away_score) ?? 0;
              const ga = (isHome ? m.away_score : m.home_score) ?? 0;
              cumGf += gf;
              cumGa += ga;
              if (gf > ga) cumPts += 3;
              else if (gf === ga) cumPts += 1;

              baseTrajectories.push({
                team_id: teamId,
                games_played: i + 1,
                is_completed: true,
                cumulative_points: cumPts,
                cumulative_goals_for: cumGf,
                cumulative_goals_against: cumGa,
                baseline_points: null,
                baseline_goals_for: null,
                baseline_goals_against: null,
                same_opponent_points: null,
                same_opponent_goals_for: null,
                same_opponent_goals_against: null,
              });
            }
          }
        });
      }

      setTrajectories(baseTrajectories);
      setLoading(false);
    }

    loadData();
  }, []);

  const handleViewModeChange = (mode: ViewMode) => {
    clearSelectionError();
    setViewMode(mode);
    if (mode === 'team_metrics' && selectedTeamIds.length > 1) {
      setSelectedTeamIds([selectedTeamIds[0]]);
    }
  };

  const handleToggleTeam = (teamId: number) => {
    if (viewMode === 'team_metrics') {
      clearSelectionError();
      setSelectedTeamIds([teamId]);
      return;
    }

    if (selectedTeamIds.includes(teamId)) {
      clearSelectionError();
      if (selectedTeamIds.length === 1) return;
      setSelectedTeamIds((prev) => prev.filter((id) => id !== teamId));
    } else {
      if (selectedTeamIds.length >= MAX_COMPARISON_TEAMS) {
        triggerSelectionError(
          'You can compare up to 2 clubs at once. Deselect a club first.'
        );
        return;
      }
      clearSelectionError();
      setSelectedTeamIds((prev) => [...prev, teamId]);
    }
  };

  const handleSelectSingleTeam = (teamId: number) => {
    clearSelectionError();
    setSelectedTeamIds([teamId]);
  };

  const selectedClubs = teams.filter((t) => selectedTeamIds.includes(t.id));

  return (
    <main className="w-full space-y-6 py-8 text-slate-900 dark:text-neutral-100">
      {/* SplitPitch Hero Card */}
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <section
        aria-label="Visualisations and Comparisons introduction"
        className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-white/95 via-[#F4FBF8]/95 to-[#E5F6EC]/90 p-6 shadow-xl shadow-sky-950/[0.06] backdrop-blur-md sm:p-8 dark:border-slate-800/90 dark:from-brand-stadium/95 dark:via-[#121821]/95 dark:to-brand-black/95 dark:shadow-2xl dark:shadow-black/50"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-green/15 blur-3xl dark:bg-brand-green/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-sky-400/15 blur-3xl dark:bg-brand-cyan/10"
        />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-green-day/25 bg-brand-green-day/10 px-3 py-1 text-xs font-bold tracking-wide text-brand-green-day dark:border-brand-green/30 dark:bg-brand-green/10 dark:text-brand-green">
                <span className="h-2 w-2 rounded-full bg-brand-green-day dark:bg-brand-green" />
                <span>{activeSeason} SEASON</span>
              </span>
              <span className="inline-flex items-center rounded-full border border-brand-cyan-day/30 bg-brand-cyan-day/10 px-3 py-1 text-xs font-bold text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
                Season Pace &amp; Comparisons
              </span>
            </div>

            <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Visualisations &amp;{' '}
              <span className="text-brand-green-day dark:text-brand-green">Comparisons</span>
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-slate-300">
              Track how every Premier League club is performing across points, goals scored, and
              goals conceded — measured directly against last season&apos;s pace and the exact same
              fixtures.
            </p>
          </div>

          {/* Compact 3-Item Line Legend */}
          <div className="grid shrink-0 grid-cols-1 gap-2 rounded-2xl border border-slate-200/90 bg-white/85 p-3.5 shadow-sm sm:grid-cols-3 lg:w-80 lg:grid-cols-1 xl:w-[22rem] dark:border-slate-800 dark:bg-brand-black/70">
            {HERO_LINE_LEGEND.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden="true" className={`w-6 shrink-0 ${item.lineClass}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
                      {item.note}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                  {item.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
      </div>

      {loading ? (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white/95 p-14 text-center shadow-sm backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none">
          <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-brand-green-day border-t-transparent dark:border-brand-green dark:border-t-transparent" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Loading Premier League season charts...
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Preparing club trajectories and match results
          </p>
        </div>
        </div>
      ) : (
        <>
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <TeamSelectorBar
              teams={teams}
              selectedTeamIds={selectedTeamIds}
              onToggleTeam={handleToggleTeam}
              viewMode={viewMode}
              maxSelectionError={maxSelectionError}
              onDismissError={clearSelectionError}
            />
          </div>

          <div
            className={
              isChartExpanded
                ? 'mx-auto w-full max-w-none px-4 transition-all duration-200 sm:px-6 lg:px-5'
                : 'mx-auto w-full max-w-7xl px-4 transition-all duration-200 sm:px-6 lg:px-8'
            }
          >
            <TrajectoryChart
              teams={teams}
              selectedTeamIds={selectedTeamIds}
              trajectories={trajectories}
              viewMode={viewMode}
              onViewModeChange={handleViewModeChange}
              onSelectSingleTeam={handleSelectSingleTeam}
              onToggleTeam={handleToggleTeam}
              isExpanded={isChartExpanded}
              onToggleExpand={() => setIsChartExpanded((prev) => !prev)}
            />
          </div>

          {/* Match-by-Match Results Section */}
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          {selectedTeamIds.length === 1 ? (
            <FixtureResultsTable teamId={selectedTeamIds[0]} season={activeSeason} />
          ) : (
            <section
              aria-label="Single club results prompt"
              className="rounded-2xl border border-slate-200/90 bg-white/95 p-8 text-center shadow-sm shadow-sky-950/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
            >
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-cyan-day/10 text-brand-cyan-day dark:bg-brand-cyan/15 dark:text-brand-cyan">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              </div>
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg dark:text-white">
                View Match-by-Match Results
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-400">
                Choose one club below to inspect every scoreline alongside last season&apos;s
                equivalent fixtures.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {selectedClubs.map((club) => (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => handleSelectSingleTeam(club.id)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 transition-colors hover:border-brand-green-day/50 hover:bg-brand-green-day/10 hover:text-brand-green-day focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-100 dark:hover:border-brand-green/50 dark:hover:bg-brand-green/15 dark:hover:text-brand-green"
                  >
                    <GenericTeamCrest team={club} size={22} />
                    <span>Show {club.shortName || club.name} results</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          </div>
        </>
      )}
    </main>
  );
}
