'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import TeamSelectorBar, { TeamOption } from '@/components/analytics/TeamSelectorBar';
import TrajectoryChart, { TrajectoryDataRow, ViewMode } from '@/components/analytics/TrajectoryChart';
import FixtureResultsTable from '@/components/analytics/FixtureResultsTable';
import { deriveSeasonPairFromDate, getSeasonPair } from '@/services/teamMetricsService';
import { supabase } from '@/lib/supabaseClient';

const ARSENAL_ID = 57;
const MAX_COMPARISON_TEAMS = 2;

export default function VisualizerPage() {
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [trajectories, setTrajectories] = useState<TrajectoryDataRow[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([ARSENAL_ID]);
  const [viewMode, setViewMode] = useState<ViewMode>('comparison');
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
        .select('id, name, short_name, tla, crest_url, is_promoted')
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
            crestUrl: t.crest_url,
            isPromoted: t.is_promoted,
          }))
        );
      }

      // Reconcile trajectoryRows with any newly FINISHED fixtures in `fixtures` that haven't been precomputed yet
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
          'Maximum of 2 teams can be selected. Please deselect an existing team first.'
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

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] w-full flex items-center justify-center text-slate-600 dark:text-slate-400">
        Loading Premier League Trajectories...
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full flex flex-col">
      {/* Top Sub-bar */}
      <div className="w-full border-b border-slate-200/80 bg-white/75 backdrop-blur-sm px-4 py-2 flex items-center justify-between text-xs text-slate-600 shrink-0 dark:border-slate-800/80 dark:bg-brand-black/75 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 font-medium text-slate-700 hover:text-brand-green-day transition-colors dark:text-slate-300 dark:hover:text-white"
          >
            <span>←</span>
            <span>Home</span>
          </Link>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="text-slate-900 font-semibold dark:text-slate-200">
            Visualisations &amp; Comparisons
          </span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/players"
            className="text-slate-600 hover:text-brand-cyan-day transition-colors dark:text-slate-400 dark:hover:text-brand-cyan"
          >
            Player Stats →
          </Link>
          <Link
            href="/v2"
            className="text-slate-600 hover:text-brand-green-day transition-colors dark:text-slate-400 dark:hover:text-brand-green"
          >
            Predictions →
          </Link>
        </div>
      </div>

      {/* Dark Chart Telemetry Workspace (preserves chart axis & series legibility in both themes) */}
      <div className="flex-1 flex flex-col bg-brand-black text-slate-100">
        {/* Unified Team Selector Bar */}
        <TeamSelectorBar
          teams={teams}
          selectedTeamIds={selectedTeamIds}
          onToggleTeam={handleToggleTeam}
          viewMode={viewMode}
          maxSelectionError={maxSelectionError}
          onDismissError={clearSelectionError}
        />

        <div className="flex-1 w-full overflow-y-auto">
          <TrajectoryChart
            teams={teams}
            selectedTeamIds={selectedTeamIds}
            trajectories={trajectories}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onSelectSingleTeam={handleSelectSingleTeam}
          />

          {/* Fixture Results Table Section */}
          <div className="w-full mt-2 pb-12 px-4 border-t border-slate-900 pt-6">
            {selectedTeamIds.length === 1 ? (
              <FixtureResultsTable teamId={selectedTeamIds[0]} season={activeSeason} />
            ) : (
              <div className="w-full max-w-3xl mx-auto bg-slate-900/50 border border-slate-800 rounded-xl p-8 text-center shadow-sm">
                <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-slate-200 mb-2">Select a single team</h3>
                <p className="text-slate-400 text-sm max-w-md mx-auto">
                  Select exactly one team to view match-by-match results, score breakdowns, and
                  prior-season equivalents.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
