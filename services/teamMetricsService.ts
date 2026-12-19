import { SupabaseClient } from '@supabase/supabase-js';

export interface SeasonPair {
  currentSeason: string;
  previousSeason: string;
}

export interface TeamMetricPoint {
  gameweek: number;
  is_completed: boolean;
  match_date: string | null;
  opponent_name: string | null;
  is_home: boolean | null;
  score_display: string | null;
  baseline_score_display?: string | null;
  same_opp_score_display?: string | null;
  match_goals: number | null;
  match_conceded: number | null;
  match_xg: number | null;
  match_axg: number | null;
  match_points: number | null;
  match_shots_total: number | null;
  match_shots_on_target: number | null;
  match_corners: number | null;
  match_fouls: number | null;
  // Current Progress (Cumulative) — NULL whenever the match value is honestly lagging
  cum_xg: number | null;
  cum_axg: number | null;
  cum_goals: number | null;
  cum_conceded: number | null;
  cum_points: number | null;
  cum_shots_total: number | null;
  cum_shots_on_target: number | null;
  cum_corners: number | null;
  cum_fouls: number | null;
  // Last Year's Pace / Same Stage Baseline (Cumulative)
  cum_xg_baseline: number | null;
  cum_axg_baseline: number | null;
  cum_goals_baseline: number | null;
  cum_conceded_baseline: number | null;
  cum_points_baseline: number | null;
  cum_shots_total_baseline: number | null;
  cum_shots_on_target_baseline: number | null;
  cum_corners_baseline: number | null;
  cum_fouls_baseline: number | null;
  // Same Opponents / Equivalent Opponents Baseline (Cumulative)
  cum_xg_same_opp: number | null;
  cum_axg_same_opp: number | null;
  cum_goals_same_opp: number | null;
  cum_conceded_same_opp: number | null;
  cum_points_same_opp: number | null;
  cum_shots_total_same_opp: number | null;
  cum_shots_on_target_same_opp: number | null;
  cum_corners_same_opp: number | null;
  cum_fouls_same_opp: number | null;
}

export type TeamMetricKey =
  | 'cum_xg'
  | 'cum_axg'
  | 'cum_goals'
  | 'cum_conceded'
  | 'cum_points'
  | 'cum_shots_total'
  | 'cum_shots_on_target'
  | 'cum_corners'
  | 'cum_fouls';

export type TeamMatchMetricKey =
  | 'match_xg'
  | 'match_axg'
  | 'match_goals'
  | 'match_conceded'
  | 'match_points'
  | 'match_shots_total'
  | 'match_shots_on_target'
  | 'match_corners'
  | 'match_fouls';

export interface MetricChipConfig {
  key: TeamMetricKey;
  matchKey: TeamMatchMetricKey;
  label: string;
  shortLabel: string;
  color: string;
  unit: string;
  isFloat?: boolean;
}

export const TEAM_METRIC_CHIPS: MetricChipConfig[] = [
  { key: 'cum_xg', matchKey: 'match_xg', label: 'Cum. xG', shortLabel: 'xG', color: '#10b981', unit: 'xG', isFloat: true },
  { key: 'cum_axg', matchKey: 'match_axg', label: 'Cum. xGA', shortLabel: 'xGA', color: '#f43f5e', unit: 'xGA', isFloat: true },
  { key: 'cum_goals', matchKey: 'match_goals', label: 'Goals Scored', shortLabel: 'GF', color: '#0ea5e9', unit: 'goals' },
  { key: 'cum_conceded', matchKey: 'match_conceded', label: 'Goals Conceded', shortLabel: 'GA', color: '#f59e0b', unit: 'goals' },
  { key: 'cum_points', matchKey: 'match_points', label: 'Points', shortLabel: 'PTS', color: '#8b5cf6', unit: 'pts' },
  { key: 'cum_shots_total', matchKey: 'match_shots_total', label: 'Total Shots', shortLabel: 'Shots', color: '#64748b', unit: 'shots' },
  { key: 'cum_shots_on_target', matchKey: 'match_shots_on_target', label: 'Shots on Target', shortLabel: 'SOT', color: '#06b6d4', unit: 'shots' },
  { key: 'cum_corners', matchKey: 'match_corners', label: 'Corners', shortLabel: 'Corners', color: '#eab308', unit: 'corners' },
  { key: 'cum_fouls', matchKey: 'match_fouls', label: 'Fouls', shortLabel: 'Fouls', color: '#a855f7', unit: 'fouls' },
];

export const DEFAULT_ACTIVE_METRICS: TeamMetricKey[] = ['cum_xg', 'cum_axg', 'cum_goals', 'cum_points'];

export function deriveSeasonPairFromDate(now: Date = new Date()): SeasonPair {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12
  const startYear = month >= 7 ? year : year - 1;
  return {
    currentSeason: `${startYear}/${startYear + 1}`,
    previousSeason: `${startYear - 1}/${startYear}`,
  };
}

export async function getSeasonPair(supabase?: SupabaseClient): Promise<SeasonPair> {
  if (supabase) {
    const { data: rawStatRow } = await supabase
      .from('match_raw_stats')
      .select('season')
      .not('season', 'is', null)
      .order('season', { ascending: false })
      .limit(1)
      .maybeSingle();

    const seasonStr = rawStatRow?.season;
    if (seasonStr && typeof seasonStr === 'string' && seasonStr.includes('/')) {
      const startYear = parseInt(seasonStr.split('/')[0], 10);
      if (!Number.isNaN(startYear)) {
        return {
          currentSeason: `${startYear}/${startYear + 1}`,
          previousSeason: `${startYear - 1}/${startYear}`,
        };
      }
    }

    const { data: fixtureRow } = await supabase
      .from('fixtures')
      .select('season')
      .not('season', 'is', null)
      .order('season', { ascending: false })
      .limit(1)
      .maybeSingle();

    const fixSeasonStr = fixtureRow?.season;
    if (fixSeasonStr && typeof fixSeasonStr === 'string' && fixSeasonStr.includes('/')) {
      const startYear = parseInt(fixSeasonStr.split('/')[0], 10);
      if (!Number.isNaN(startYear)) {
        return {
          currentSeason: `${startYear}/${startYear + 1}`,
          previousSeason: `${startYear - 1}/${startYear}`,
        };
      }
    }
  }

  return deriveSeasonPairFromDate();
}

export function getCanonicalTeamName(rawName: string): string {
  if (!rawName) return '';
  const clean = rawName.trim();
  const map: Record<string, string> = {
    'Arsenal FC': 'Arsenal',
    'Aston Villa FC': 'Aston Villa',
    'AFC Bournemouth': 'Bournemouth',
    'Bournemouth': 'Bournemouth',
    'Brentford FC': 'Brentford',
    'Brighton & Hove Albion FC': 'Brighton & Hove Albion',
    'Brighton Hove': 'Brighton & Hove Albion',
    'Brighton and Hove Albion': 'Brighton & Hove Albion',
    'Burnley FC': 'Burnley',
    'Chelsea FC': 'Chelsea',
    'Coventry City FC': 'Coventry City',
    'Crystal Palace FC': 'Crystal Palace',
    'Everton FC': 'Everton',
    'Fulham FC': 'Fulham',
    'Hull City AFC': 'Hull City',
    'Ipswich Town FC': 'Ipswich Town',
    'Leeds United FC': 'Leeds United',
    'Liverpool FC': 'Liverpool',
    'Manchester City FC': 'Manchester City',
    'Man City': 'Manchester City',
    'Manchester United FC': 'Manchester United',
    'Man United': 'Manchester United',
    'Newcastle United FC': 'Newcastle United',
    'Nottingham Forest FC': 'Nottingham Forest',
    'Sunderland AFC': 'Sunderland',
    'Tottenham Hotspur FC': 'Tottenham Hotspur',
    'Spurs': 'Tottenham Hotspur',
    'West Ham United FC': 'West Ham United',
    'Wolverhampton Wanderers FC': 'Wolverhampton Wanderers',
    'Wolves': 'Wolverhampton Wanderers',
  };
  if (map[clean]) return map[clean];
  return clean.replace(/ (FC|AFC)$/, '').trim();
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

interface ParsedMatchMetrics {
  fixture_id: number;
  match_date: string;
  opponent_canonical: string;
  is_home: boolean;
  goals: number;
  conceded: number;
  xg: number | null;
  axg: number | null;
  points: number;
  shots_total: number | null;
  shots_on_target: number | null;
  corners: number | null;
  fouls: number | null;
  score_display: string;
}

interface CumulativeAccumulator {
  xg: number;
  axg: number;
  goals: number;
  conceded: number;
  points: number;
  shots_total: number;
  shots_on_target: number;
  corners: number;
  fouls: number;
  hasXg: boolean;
  hasAxg: boolean;
  hasShotsTotal: boolean;
  hasShotsOnTarget: boolean;
  hasCorners: boolean;
  hasFouls: boolean;
}

function createAccumulator(): CumulativeAccumulator {
  return {
    xg: 0,
    axg: 0,
    goals: 0,
    conceded: 0,
    points: 0,
    shots_total: 0,
    shots_on_target: 0,
    corners: 0,
    fouls: 0,
    hasXg: false,
    hasAxg: false,
    hasShotsTotal: false,
    hasShotsOnTarget: false,
    hasCorners: false,
    hasFouls: false,
  };
}

function addMatchToAccumulator(acc: CumulativeAccumulator, m: ParsedMatchMetrics): void {
  acc.goals += m.goals;
  acc.conceded += m.conceded;
  acc.points += m.points;
  if (m.xg !== null) {
    acc.xg = +(acc.xg + m.xg).toFixed(2);
    acc.hasXg = true;
  }
  if (m.axg !== null) {
    acc.axg = +(acc.axg + m.axg).toFixed(2);
    acc.hasAxg = true;
  }
  if (m.shots_total !== null) {
    acc.shots_total += m.shots_total;
    acc.hasShotsTotal = true;
  }
  if (m.shots_on_target !== null) {
    acc.shots_on_target += m.shots_on_target;
    acc.hasShotsOnTarget = true;
  }
  if (m.corners !== null) {
    acc.corners += m.corners;
    acc.hasCorners = true;
  }
  if (m.fouls !== null) {
    acc.fouls += m.fouls;
    acc.hasFouls = true;
  }
}

export async function fetchTeamMetrics(
  supabase: SupabaseClient,
  rawTeamName: string
): Promise<TeamMetricPoint[]> {
  const canonicalName = getCanonicalTeamName(rawTeamName);
  if (!canonicalName) return [];

  // 1. Dynamically derive currentSeason and previousSeason
  const { currentSeason, previousSeason } = await getSeasonPair(supabase);

  // 2. Fetch teams & relegated_replacements for currentSeason to build Equivalent Opponent map
  const [{ data: teamCatalog }, { data: replacementRows }] = await Promise.all([
    supabase.from('teams').select('id, name'),
    supabase
      .from('relegated_replacements')
      .select('promoted_team_id, relegated_team_id')
      .eq('season', currentSeason),
  ]);

  const idToCanonicalName = new Map<number, string>();
  let selectedTeamId: number | null = null;
  (teamCatalog || []).forEach((t: { id: number; name: string }) => {
    const cName = getCanonicalTeamName(t.name);
    idToCanonicalName.set(Number(t.id), cName);
    if (cName === canonicalName) {
      selectedTeamId = Number(t.id);
    }
  });

  // promoted canonical team name -> relegated canonical team name
  const promotedToRelegatedMap = new Map<string, string>();
  (replacementRows || []).forEach((r: { promoted_team_id: number; relegated_team_id: number }) => {
    const promotedName = idToCanonicalName.get(r.promoted_team_id);
    const relegatedName = idToCanonicalName.get(r.relegated_team_id);
    if (promotedName && relegatedName) {
      promotedToRelegatedMap.set(promotedName, relegatedName);
    }
  });

  const isSelectedClubPromoted = promotedToRelegatedMap.has(canonicalName);

  // 3. Fetch team's match_raw_stats (strictly Spec 010 free-contract columns) + confirmed FINISHED fixtures
  const rawStatsSelect =
    'fixture_id, season, match_date, team_id, opponent_team_id, team_name, opponent_name, is_home, goals, expected_goals, expected_goals_conceded, shots_total, shots_on_target, corners, fouls, xg_source, stats_source';

  const rawStatsQuery =
    selectedTeamId !== null
      ? supabase
          .from('match_raw_stats')
          .select(rawStatsSelect)
          .eq('team_id', selectedTeamId)
          .order('match_date', { ascending: true })
      : supabase
          .from('match_raw_stats')
          .select(rawStatsSelect)
          .eq('team_name', canonicalName)
          .order('match_date', { ascending: true });

  const [rawStatsRes, confirmedFixturesRes] = await Promise.all([
    rawStatsQuery,
    selectedTeamId !== null
      ? supabase
          .from('fixtures')
          .select('id, season, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score')
          .in('season', [currentSeason, previousSeason])
          .eq('status', 'FINISHED')
          .or(`home_team_id.eq.${selectedTeamId},away_team_id.eq.${selectedTeamId}`)
          .order('kickoff', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const teamRows = rawStatsRes.data || [];
  const confirmedFixtures = confirmedFixturesRes.data || [];

  // Return [] cleanly when match_raw_stats has no rows for this club
  if (teamRows.length === 0) {
    return [];
  }

  // 4. Fetch opponent match_raw_stats to extract conceded goals (and fallback opponent xG if xGA is NULL)
  const fixtureIds = Array.from(
    new Set([
      ...teamRows.map((r: { fixture_id: number }) => Number(r.fixture_id)),
      ...confirmedFixtures.map((f: { id: number }) => Number(f.id)),
    ])
  );

  const oppQuery =
    fixtureIds.length > 0
      ? selectedTeamId !== null
        ? supabase
            .from('match_raw_stats')
            .select('fixture_id, team_id, team_name, goals, expected_goals')
            .in('fixture_id', fixtureIds)
            .neq('team_id', selectedTeamId)
        : supabase
            .from('match_raw_stats')
            .select('fixture_id, team_id, team_name, goals, expected_goals')
            .in('fixture_id', fixtureIds)
            .neq('team_name', canonicalName)
      : Promise.resolve({ data: [] });

  const { data: oppRows } = await oppQuery;

  const oppMap = new Map<number, { team_name?: string; goals?: number | null; expected_goals?: number | null }>();
  if (oppRows) {
    oppRows.forEach((o: { fixture_id: number; team_name?: string; goals?: number | null; expected_goals?: number | null }) => {
      oppMap.set(Number(o.fixture_id), o);
    });
  }

  const inferSeason = (dateStr: string | null | undefined): string => {
    if (!dateStr) return currentSeason;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return currentSeason;
    const yr = d.getUTCFullYear();
    const mo = d.getUTCMonth() + 1;
    const startYr = mo >= 7 ? yr : yr - 1;
    return `${startYr}/${startYr + 1}`;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parseRow = (r: any): ParsedMatchMetrics => {
    const opp = oppMap.get(Number(r.fixture_id));
    const mGoals = Number(r.goals) || 0;
    const mConceded = Number(opp?.goals) || 0;
    const mXg = toNullableNumber(r.expected_goals);
    // Prefer exact 90-min FPL expected_goals_conceded; fallback to opponent expected_goals if null
    const mAxg = toNullableNumber(r.expected_goals_conceded) ?? toNullableNumber(opp?.expected_goals);
    const mPts = mGoals > mConceded ? 3 : mGoals === mConceded ? 1 : 0;
    const mShotsTotal = toNullableNumber(r.shots_total);
    const mSot = toNullableNumber(r.shots_on_target);
    const mCorners = toNullableNumber(r.corners);
    const mFouls = toNullableNumber(r.fouls);

    const oppName = getCanonicalTeamName(r.opponent_name || opp?.team_name || 'Opponent');
    const isHome = Boolean(r.is_home);
    const venue = isHome ? 'H' : 'A';
    const scoreDisplay = `${mGoals}-${mConceded} vs ${oppName} (${venue})`;

    return {
      fixture_id: Number(r.fixture_id),
      match_date: r.match_date,
      opponent_canonical: oppName,
      is_home: isHome,
      goals: mGoals,
      conceded: mConceded,
      xg: mXg,
      axg: mAxg,
      points: mPts,
      shots_total: mShotsTotal,
      shots_on_target: mSot,
      corners: mCorners,
      fouls: mFouls,
      score_display: scoreDisplay,
    };
  };

  const currentMap = new Map<number, ParsedMatchMetrics>();
  const previousMap = new Map<number, ParsedMatchMetrics>();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  teamRows.forEach((r: any) => {
    const rowSeason = r.season || inferSeason(r.match_date);
    if (rowSeason === currentSeason) {
      currentMap.set(Number(r.fixture_id), parseRow(r));
    } else if (rowSeason === previousSeason) {
      previousMap.set(Number(r.fixture_id), parseRow(r));
    }
  });

  // Backfill confirmed FINISHED fixtures missing raw telemetry — keep telemetry fields strictly NULL (never 0!)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  confirmedFixtures.forEach((f: any) => {
    const fid = Number(f.id);
    if (f.home_score === null || f.away_score === null || selectedTeamId === null) return;
    const targetMap =
      f.season === currentSeason
        ? currentMap
        : f.season === previousSeason
        ? previousMap
        : null;
    if (!targetMap || targetMap.has(fid)) return;

    const isHome = Number(f.home_team_id) === selectedTeamId;
    const mGoals = Number(isHome ? f.home_score : f.away_score) || 0;
    const mConceded = Number(isHome ? f.away_score : f.home_score) || 0;
    const mPts = mGoals > mConceded ? 3 : mGoals === mConceded ? 1 : 0;
    const oppId = Number(isHome ? f.away_team_id : f.home_team_id);
    const oppName = idToCanonicalName.get(oppId) || 'Opponent';
    const venue = isHome ? 'H' : 'A';

    targetMap.set(fid, {
      fixture_id: fid,
      match_date: f.kickoff,
      opponent_canonical: oppName,
      is_home: isHome,
      goals: mGoals,
      conceded: mConceded,
      xg: null,
      axg: null,
      points: mPts,
      shots_total: null,
      shots_on_target: null,
      corners: null,
      fouls: null,
      score_display: `${mGoals}-${mConceded} vs ${oppName} (${venue})`,
    });
  });

  const currentMatches: ParsedMatchMetrics[] = Array.from(currentMap.values()).sort((a, b) =>
    String(a.match_date || '').localeCompare(String(b.match_date || ''))
  );
  const previousMatches: ParsedMatchMetrics[] = Array.from(previousMap.values()).sort((a, b) =>
    String(a.match_date || '').localeCompare(String(b.match_date || ''))
  );

  // 5. Build running cumulative series across up to 38 gameweeks with honest NULL propagation
  const totalSlots = Math.max(currentMatches.length, previousMatches.length);
  if (totalSlots === 0) return [];

  const curAcc = createAccumulator();
  const baseAcc = createAccumulator();
  const eqAcc = createAccumulator();

  const hasPreviousSeason = !isSelectedClubPromoted && previousMatches.length > 0;
  const usedPrevFixtureIds = new Set<number>();

  const points: TeamMetricPoint[] = [];

  for (let i = 0; i < totalSlots; i++) {
    const cur = currentMatches[i];
    const prev = hasPreviousSeason ? previousMatches[i] : undefined;

    if (cur) {
      addMatchToAccumulator(curAcc, cur);
    }

    if (prev) {
      addMatchToAccumulator(baseAcc, prev);
    }

    let matchedEq: ParsedMatchMetrics | undefined;
    if (cur && hasPreviousSeason) {
      const targetOpponent =
        promotedToRelegatedMap.get(cur.opponent_canonical) || cur.opponent_canonical;

      matchedEq =
        previousMatches.find(
          (m) =>
            m.opponent_canonical === targetOpponent &&
            m.is_home === cur.is_home &&
            !usedPrevFixtureIds.has(m.fixture_id)
        ) ||
        previousMatches.find(
          (m) => m.opponent_canonical === targetOpponent && m.is_home === cur.is_home
        ) ||
        previousMatches.find((m) => m.opponent_canonical === targetOpponent);

      if (matchedEq) {
        usedPrevFixtureIds.add(matchedEq.fixture_id);
        addMatchToAccumulator(eqAcc, matchedEq);
      }
    }

    const hasCur = Boolean(cur);
    const hasBase = Boolean(prev);
    const hasEq = Boolean(cur && hasPreviousSeason && matchedEq);

    // Emit NULL whenever a match's underlying source metric is NULL (honest lag — never plot 0)
    points.push({
      gameweek: i + 1,
      is_completed: hasCur,
      match_date: cur?.match_date ?? prev?.match_date ?? null,
      opponent_name: cur?.opponent_canonical ?? null,
      is_home: cur ? cur.is_home : null,
      score_display: cur?.score_display ?? null,
      baseline_score_display: prev?.score_display ?? null,
      same_opp_score_display: matchedEq?.score_display ?? null,
      match_goals: cur ? cur.goals : null,
      match_conceded: cur ? cur.conceded : null,
      match_xg: cur ? cur.xg : null,
      match_axg: cur ? cur.axg : null,
      match_points: cur ? cur.points : null,
      match_shots_total: cur ? cur.shots_total : null,
      match_shots_on_target: cur ? cur.shots_on_target : null,
      match_corners: cur ? cur.corners : null,
      match_fouls: cur ? cur.fouls : null,
      // Current Progress
      cum_xg: hasCur && cur?.xg !== null && curAcc.hasXg ? curAcc.xg : null,
      cum_axg: hasCur && cur?.axg !== null && curAcc.hasAxg ? curAcc.axg : null,
      cum_goals: hasCur ? curAcc.goals : null,
      cum_conceded: hasCur ? curAcc.conceded : null,
      cum_points: hasCur ? curAcc.points : null,
      cum_shots_total: hasCur && cur?.shots_total !== null && curAcc.hasShotsTotal ? curAcc.shots_total : null,
      cum_shots_on_target:
        hasCur && cur?.shots_on_target !== null && curAcc.hasShotsOnTarget ? curAcc.shots_on_target : null,
      cum_corners: hasCur && cur?.corners !== null && curAcc.hasCorners ? curAcc.corners : null,
      cum_fouls: hasCur && cur?.fouls !== null && curAcc.hasFouls ? curAcc.fouls : null,
      // Last Year's Pace
      cum_xg_baseline: hasBase && prev?.xg !== null && baseAcc.hasXg ? baseAcc.xg : null,
      cum_axg_baseline: hasBase && prev?.axg !== null && baseAcc.hasAxg ? baseAcc.axg : null,
      cum_goals_baseline: hasBase ? baseAcc.goals : null,
      cum_conceded_baseline: hasBase ? baseAcc.conceded : null,
      cum_points_baseline: hasBase ? baseAcc.points : null,
      cum_shots_total_baseline:
        hasBase && prev?.shots_total !== null && baseAcc.hasShotsTotal ? baseAcc.shots_total : null,
      cum_shots_on_target_baseline:
        hasBase && prev?.shots_on_target !== null && baseAcc.hasShotsOnTarget ? baseAcc.shots_on_target : null,
      cum_corners_baseline:
        hasBase && prev?.corners !== null && baseAcc.hasCorners ? baseAcc.corners : null,
      cum_fouls_baseline:
        hasBase && prev?.fouls !== null && baseAcc.hasFouls ? baseAcc.fouls : null,
      // Same Opponents
      cum_xg_same_opp: hasEq && matchedEq?.xg !== null && eqAcc.hasXg ? eqAcc.xg : null,
      cum_axg_same_opp: hasEq && matchedEq?.axg !== null && eqAcc.hasAxg ? eqAcc.axg : null,
      cum_goals_same_opp: hasEq ? eqAcc.goals : null,
      cum_conceded_same_opp: hasEq ? eqAcc.conceded : null,
      cum_points_same_opp: hasEq ? eqAcc.points : null,
      cum_shots_total_same_opp:
        hasEq && matchedEq?.shots_total !== null && eqAcc.hasShotsTotal ? eqAcc.shots_total : null,
      cum_shots_on_target_same_opp:
        hasEq && matchedEq?.shots_on_target !== null && eqAcc.hasShotsOnTarget ? eqAcc.shots_on_target : null,
      cum_corners_same_opp:
        hasEq && matchedEq?.corners !== null && eqAcc.hasCorners ? eqAcc.corners : null,
      cum_fouls_same_opp:
        hasEq && matchedEq?.fouls !== null && eqAcc.hasFouls ? eqAcc.fouls : null,
    });
  }

  return points;
}
