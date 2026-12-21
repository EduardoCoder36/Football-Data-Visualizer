import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import GenericTeamCrest from './GenericTeamCrest';

interface TeamSummary {
  id: number;
  name: string;
  short_name?: string | null;
  tla?: string | null;
}

interface HistoricalMatch {
  matchday: number;
  opponent: TeamSummary;
  is_home: boolean;
  home_score: number | null;
  away_score: number | null;
}

interface FixtureDetail {
  id: string;
  matchday: number;
  kickoff: string;
  opponent: TeamSummary;
  is_home: boolean;
  home_score: number | null;
  away_score: number | null;
  half_time_home_score: number | null;
  half_time_away_score: number | null;
  status: string;
  paceMatch: HistoricalMatch | null;
  sameOpponentMatch: HistoricalMatch | null;
  is_promoted_replacement: boolean;
  currentPts?: number | null;
  pacePts?: number | null;
  eqPts?: number | null;
  gwDelta?: number | null;
  eqDelta?: number | null;
  cumulativeGwDelta?: number | null;
  cumulativeEqDelta?: number | null;
}

interface RawFixtureRow {
  id: string;
  matchday: number;
  kickoff: string;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
  half_time_home_score?: number | null;
  half_time_away_score?: number | null;
}

export const FixtureResultsTable: React.FC<{ teamId: number; season: string }> = ({
  teamId,
  season,
}) => {
  const [fixtures, setFixtures] = useState<FixtureDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchFixtures = async () => {
      setLoading(true);
      setErrorMsg(null);
      const startYr = parseInt(season.split('/')[0], 10);
      const endYr = parseInt(season.split('/')[1], 10);
      const prevSeason = `${startYr - 1}/${endYr - 1}`;

      const [currentRes, prevRes, teamsRes, replacementsRes] = await Promise.all([
        supabase
          .from('fixtures')
          .select(
            'id, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score, half_time_home_score, half_time_away_score'
          )
          .eq('season', season)
          .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
          .order('kickoff', { ascending: true }),
        supabase
          .from('fixtures')
          .select(
            'id, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score'
          )
          .eq('season', prevSeason)
          .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
          .eq('status', 'FINISHED'),
        supabase.from('teams').select('id, name, short_name, tla'),
        supabase
          .from('relegated_replacements')
          .select('promoted_team_id, relegated_team_id')
          .eq('season', season),
      ]);

      if (!isMounted) return;

      if (currentRes.error) {
        setErrorMsg('Unable to load match results right now. Please try again shortly.');
        setFixtures([]);
        setLoading(false);
        return;
      }

      const teamById = new Map<number, TeamSummary>();
      ((teamsRes.data || []) as TeamSummary[]).forEach((t) => {
        teamById.set(Number(t.id), t);
      });

      const resolveTeam = (id: number): TeamSummary => {
        return teamById.get(Number(id)) ?? { id, name: `Club #${id}`, tla: null };
      };

      const currentMatches = (currentRes.data || []) as RawFixtureRow[];
      const prevMatches = (prevRes.data || []) as RawFixtureRow[];
      const replacements = replacementsRes.data || [];

      const promotedToRelegatedMap = new Map<number, number>();
      replacements.forEach((r) => {
        promotedToRelegatedMap.set(r.promoted_team_id, r.relegated_team_id);
      });

      const formatted = currentMatches.map((m) => {
        const isHome = m.home_team_id === teamId;
        const opponentId = isHome ? m.away_team_id : m.home_team_id;
        const opponent = resolveTeam(opponentId);

        const rawPaceMatch = prevMatches.find((p) => p.matchday === m.matchday);
        let paceMatch: HistoricalMatch | null = null;
        if (rawPaceMatch) {
          const pIsHome = rawPaceMatch.home_team_id === teamId;
          const pOpponentId = pIsHome ? rawPaceMatch.away_team_id : rawPaceMatch.home_team_id;
          paceMatch = {
            matchday: rawPaceMatch.matchday,
            opponent: resolveTeam(pOpponentId),
            is_home: pIsHome,
            home_score: rawPaceMatch.home_score,
            away_score: rawPaceMatch.away_score,
          };
        }

        const targetOpponentId = promotedToRelegatedMap.get(opponentId) ?? opponentId;
        const isPromotedReplacement = promotedToRelegatedMap.has(opponentId);

        const rawSameOppMatch = prevMatches.find(
          (p) =>
            (isHome && p.home_team_id === teamId && p.away_team_id === targetOpponentId) ||
            (!isHome && p.away_team_id === teamId && p.home_team_id === targetOpponentId)
        );

        let sameOpponentMatch: HistoricalMatch | null = null;
        if (rawSameOppMatch) {
          const soIsHome = rawSameOppMatch.home_team_id === teamId;
          const soOpponentId = soIsHome ? rawSameOppMatch.away_team_id : rawSameOppMatch.home_team_id;
          sameOpponentMatch = {
            matchday: rawSameOppMatch.matchday,
            opponent: resolveTeam(soOpponentId),
            is_home: soIsHome,
            home_score: rawSameOppMatch.home_score,
            away_score: rawSameOppMatch.away_score,
          };
        }

        return {
          id: m.id,
          matchday: m.matchday,
          kickoff: m.kickoff,
          opponent,
          is_home: isHome,
          home_score: m.home_score,
          away_score: m.away_score,
          half_time_home_score: m.half_time_home_score ?? null,
          half_time_away_score: m.half_time_away_score ?? null,
          status: m.status,
          paceMatch,
          sameOpponentMatch,
          is_promoted_replacement: isPromotedReplacement,
        };
      });

      let cumulativeGw = 0;
      let cumulativeEq = 0;

      const getPts = (myScore: number | null, oppScore: number | null) => {
        if (myScore === null || oppScore === null) return null;
        if (myScore > oppScore) return 3;
        if (myScore === oppScore) return 1;
        return 0;
      };

      const enhancedFixtures: FixtureDetail[] = formatted.map((f) => {
        let currentPts: number | null = null;
        if (f.status === 'FINISHED' && f.home_score !== null && f.away_score !== null) {
          currentPts = getPts(
            f.is_home ? f.home_score : f.away_score,
            f.is_home ? f.away_score : f.home_score
          );
        }

        let pacePts: number | null = null;
        if (f.paceMatch && f.paceMatch.home_score !== null && f.paceMatch.away_score !== null) {
          pacePts = getPts(
            f.paceMatch.is_home ? f.paceMatch.home_score : f.paceMatch.away_score,
            f.paceMatch.is_home ? f.paceMatch.away_score : f.paceMatch.home_score
          );
        }

        let eqPts: number | null = null;
        if (
          f.sameOpponentMatch &&
          f.sameOpponentMatch.home_score !== null &&
          f.sameOpponentMatch.away_score !== null
        ) {
          eqPts = getPts(
            f.sameOpponentMatch.is_home
              ? f.sameOpponentMatch.home_score
              : f.sameOpponentMatch.away_score,
            f.sameOpponentMatch.is_home
              ? f.sameOpponentMatch.away_score
              : f.sameOpponentMatch.home_score
          );
        }

        let gwDelta: number | null = null;
        let cumulativeGwDelta: number | null = null;
        if (currentPts !== null && pacePts !== null) {
          gwDelta = currentPts - pacePts;
          cumulativeGw += gwDelta;
          cumulativeGwDelta = cumulativeGw;
        }

        let eqDelta: number | null = null;
        let cumulativeEqDelta: number | null = null;
        if (currentPts !== null && eqPts !== null) {
          eqDelta = currentPts - eqPts;
          cumulativeEq += eqDelta;
          cumulativeEqDelta = cumulativeEq;
        }

        return {
          ...f,
          currentPts,
          pacePts,
          eqPts,
          gwDelta,
          eqDelta,
          cumulativeGwDelta,
          cumulativeEqDelta,
        };
      });

      setFixtures(enhancedFixtures);
      setLoading(false);
    };

    fetchFixtures();
    return () => {
      isMounted = false;
    };
  }, [teamId, season]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/90 bg-white/95 p-8 text-center text-sm text-slate-600 shadow-sm dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:text-slate-400">
        Loading match-by-match results...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-6 text-center text-sm font-medium text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
        {errorMsg}
      </div>
    );
  }

  const formatDelta = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return '—';
    if (delta > 0) return `+${delta}`;
    return delta.toString();
  };

  const getDeltaColor = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return 'text-slate-400 dark:text-slate-500';
    if (delta > 0) return 'text-emerald-700 dark:text-emerald-400';
    if (delta < 0) return 'text-rose-700 dark:text-rose-400';
    return 'text-slate-600 dark:text-slate-400';
  };

  const renderResultBadge = (
    myScore: number | null,
    oppScore: number | null,
    status = 'FINISHED'
  ) => {
    if (status === 'POSTPONED') {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-amber-100 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
          P
        </span>
      );
    }
    if (myScore === null || oppScore === null) {
      return <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">—</span>;
    }
    if (myScore > oppScore) {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-emerald-100 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
          W
        </span>
      );
    }
    if (myScore < oppScore) {
      return (
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-rose-100 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
          L
        </span>
      );
    }
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-200/80 text-[10px] font-bold text-slate-700 dark:bg-slate-700/80 dark:text-slate-200">
        D
      </span>
    );
  };

  const renderMatchInfo = (
    opponent: TeamSummary,
    isHome: boolean,
    myScore: number | null,
    oppScore: number | null,
    status = 'FINISHED',
    isPrimary = false
  ) => {
    const displayHomeScore = isHome ? myScore : oppScore;
    const displayAwayScore = isHome ? oppScore : myScore;
    const labelName = opponent.short_name || opponent.name;

    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <GenericTeamCrest team={opponent} size={22} />
          <span
            className={`text-sm font-semibold ${
              isPrimary
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {labelName}
          </span>
          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {isHome ? 'H' : 'A'}
          </span>
        </div>
        <div className="flex items-center gap-2 pl-[30px]">
          <span
            className={`font-mono text-xs font-bold tabular-nums ${
              isPrimary
                ? 'text-slate-800 dark:text-slate-200'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {status === 'FINISHED' && displayHomeScore !== null
              ? `${displayHomeScore} – ${displayAwayScore}`
              : status === 'POSTPONED'
              ? 'Postponed'
              : 'Upcoming'}
          </span>
          {renderResultBadge(myScore, oppScore, status)}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-labelledby="results-table-heading"
      className="rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800/80">
        <div>
          <h2
            id="results-table-heading"
            className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white"
          >
            Match-by-Match Results
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            Compare each fixture against last season&apos;s pace and the matching opponent result.
          </p>
        </div>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-mono text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-brand-black/70 dark:text-slate-300">
          {season} · {fixtures.length} matches
        </span>
      </div>

      {/* Desktop: zero scrollbars. Mobile: clean horizontal scroll only inside this region */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="results-table-heading"
        className="sp-thin-scrollbar w-full overflow-x-auto lg:overflow-x-visible"
      >
        <table className="w-full min-w-[740px] border-collapse text-left lg:min-w-0">
          <thead className="border-b border-slate-200/80 bg-slate-50/90 dark:border-slate-800 dark:bg-brand-black/60">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                GW
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                This Season
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Last Season (Same Week)
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Same Opponent
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Match Swing
              </th>
              <th
                scope="col"
                className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                Running Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {fixtures.map((f) => {
              const myScore = f.is_home ? f.home_score : f.away_score;
              const oppScore = f.is_home ? f.away_score : f.home_score;

              const pMyScore = f.paceMatch
                ? f.paceMatch.is_home
                  ? f.paceMatch.home_score
                  : f.paceMatch.away_score
                : null;
              const pOppScore = f.paceMatch
                ? f.paceMatch.is_home
                  ? f.paceMatch.away_score
                  : f.paceMatch.home_score
                : null;

              const eqMyScore = f.sameOpponentMatch
                ? f.sameOpponentMatch.is_home
                  ? f.sameOpponentMatch.home_score
                  : f.sameOpponentMatch.away_score
                : null;
              const eqOppScore = f.sameOpponentMatch
                ? f.sameOpponentMatch.is_home
                  ? f.sameOpponentMatch.away_score
                  : f.sameOpponentMatch.home_score
                : null;

              return (
                <tr
                  key={f.id}
                  className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3.5 align-top font-mono text-sm font-bold tabular-nums text-slate-700 dark:text-slate-300">
                    {f.matchday}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {renderMatchInfo(f.opponent, f.is_home, myScore, oppScore, f.status, true)}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {f.paceMatch ? (
                      renderMatchInfo(
                        f.paceMatch.opponent,
                        f.paceMatch.is_home,
                        pMyScore,
                        pOppScore,
                        'FINISHED',
                        false
                      )
                    ) : (
                      <span className="text-xs italic text-slate-500 dark:text-slate-400">
                        No prior match
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    {f.sameOpponentMatch ? (
                      renderMatchInfo(
                        f.sameOpponentMatch.opponent,
                        f.sameOpponentMatch.is_home,
                        eqMyScore,
                        eqOppScore,
                        'FINISHED',
                        false
                      )
                    ) : (
                      <span className="text-xs italic text-slate-500 dark:text-slate-400">
                        No match found
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-8 font-sans text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Week
                        </span>
                        <span className={`${getDeltaColor(f.gwDelta)} font-bold`}>
                          {formatDelta(f.gwDelta)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-8 font-sans text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Opp
                        </span>
                        <span className={`${getDeltaColor(f.eqDelta)} font-bold`}>
                          {formatDelta(f.eqDelta)}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-8 font-sans text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Week
                        </span>
                        <span className={`${getDeltaColor(f.cumulativeGwDelta)} font-bold`}>
                          {formatDelta(f.cumulativeGwDelta)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-8 font-sans text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                          Opp
                        </span>
                        <span className={`${getDeltaColor(f.cumulativeEqDelta)} font-bold`}>
                          {formatDelta(f.cumulativeEqDelta)}
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default FixtureResultsTable;
