import { createClient } from '@supabase/supabase-js';
import { FixtureRow, TeamRow, TeamTrajectoryRow } from '@/types/database';
import { getSeasonPair } from '@/services/teamMetricsService';
import { resolveCanonicalTla } from '@/components/analytics/GenericTeamCrest';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: 'public' },
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
  },
});

interface RawTacticalProfileV2Row {
  team_id: number | null;
  team: string;
  season: string;
  matches_played: number | null;
  xg_matches_played: number | null;
  csv_matches_played: number | null;
  // 5 contract-verified 0–100 pillars
  idx_attacking_threat: number | null;
  idx_finishing_accuracy: number | null;
  idx_territorial_pressure: number | null;
  idx_defensive_solidity: number | null;
  idx_discipline: number | null;
  // Defensive clash counterparts
  idx_shot_suppression: number | null;
  idx_territory_resistance: number | null;
  // Core model ratings
  dc_attack: number | null;
  dc_defense: number | null;
  form_score: number | null;
  floor: number | null;
  ceiling: number | null;
  chaos_index: number | null;
  // Verified per-90 raw rates
  xg_p90: number | null;
  xga_p90: number | null;
  goals_p90: number | null;
  goals_against_p90: number | null;
  saves_p90: number | null;
  shots_p90: number | null;
  sot_p90: number | null;
  corners_p90: number | null;
  fouls_p90: number | null;
  yellows_p90: number | null;
  reds_p90: number | null;
  opp_shots_p90: number | null;
  opp_sot_p90: number | null;
  opp_corners_p90: number | null;
  // Archetype & provenance
  archetype: string | null;
  model_version: string | null;
  data_as_of: string | null;
}

interface RawMatchPredictionV2Row {
  id: string;
  match_id: number;
  matchday: number;
  season: string | null;
  model_version: string | null;
  home_team_id: number | null;
  away_team_id: number | null;
  home_team: string;
  away_team: string;
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  tactical_delta: number;
  chaos_rating: number;
  home_floor: number | null;
  home_ceiling: number | null;
  away_floor: number | null;
  away_ceiling: number | null;
  lambda_home: number | null;
  lambda_away: number | null;
  rho_param: number | null;
  home_form: number | null;
  away_form: number | null;
  home_rest_days: number | null;
  away_rest_days: number | null;
  home_fatigued: boolean | null;
  away_fatigued: boolean | null;
  rest_scope: string | null;
  home_avail_share: number | null;
  away_avail_share: number | null;
  clash_chance_delta: number | null;
  clash_finish_delta: number | null;
  clash_territory_delta: number | null;
  clash_discipline_delta: number | null;
  is_cold_start: boolean | null;
  generated_at: string | null;
}

interface RawAvailabilitySnapshotRow {
  team_id: number;
  fpl_event: number;
  squad_total_players: number;
  available_players: number;
  doubtful_players: number;
  unavailable_players: number;
  available_minutes_share: number;
  synced_at: string;
}

interface RawMatchStatsRow {
  fixture_id: number;
  team_id: number;
  opponent_team_id: number | null;
  season: string;
  match_date: string | null;
  expected_goals: number | null;
  expected_goals_conceded: number | null;
  shots_total: number | null;
  shots_on_target: number | null;
  goalkeeper_saves: number | null;
  corners: number | null;
  fouls: number | null;
  yellow_cards: number | null;
  red_cards: number | null;
}

export interface MatchRawStatsSummary {
  expected_goals: number | null;
  expected_goals_conceded: number | null;
  shots_total: number | null;
  shots_on_target: number | null;
  goalkeeper_saves: number | null;
  corners: number | null;
  fouls: number | null;
  yellow_cards: number | null;
  red_cards: number | null;
}

export interface LastFiveXgPoint {
  fixture_id: number;
  matchday: number;
  opponent_tla: string;
  venue: 'H' | 'A';
  kickoff: string;
  goals_for: number | null;
  goals_against: number | null;
  xg: number | null;
  xga: number | null;
}

export interface LastTenCumulativePoint {
  fixture_id: number;
  matchday: number;
  opponent_tla: string;
  venue: 'H' | 'A';
  kickoff: string;
  cum_goals_for: number | null;
  cum_xg: number | null;
  cum_goals_against: number | null;
  cum_xga: number | null;
}

export interface VenueSplitSummary {
  venue: 'H' | 'A';
  games_played: number;
  points: number;
  ppg: number | null;
  goals_for: number;
  goals_against: number;
  xg_games: number;
  xg_total: number | null;
  xga_total: number | null;
  xg_p90: number | null;
  xga_p90: number | null;
  goals_p90: number | null;
  goals_against_p90: number | null;
}

export interface SeasonXgTotals {
  games_with_xg: number;
  xg_total: number | null;
  xga_total: number | null;
}

export interface SeasonRawAverages {
  games_with_xg: number;
  xg_avg: number | null;
  games_with_shots: number;
  shots_avg: number | null;
}

export interface MatchTeamInfo {
  id: number;
  name: string;
  short_name: string;
  tla: string;
  crest_url: string | null;
  is_promoted: boolean;
}

export interface MatchTacticalMetrics {
  matches_played: number | null;
  xg_matches_played: number | null;
  csv_matches_played: number | null;
  // 5 contract-verified 0–100 pillars
  idx_attacking_threat: number | null;
  idx_finishing_accuracy: number | null;
  idx_territorial_pressure: number | null;
  idx_defensive_solidity: number | null;
  idx_discipline: number | null;
  // Defensive clash counterparts
  idx_shot_suppression: number | null;
  idx_territory_resistance: number | null;
  // Core model ratings
  dc_attack: number | null;
  dc_defense: number | null;
  form_score: number | null;
  floor: number | null;
  ceiling: number | null;
  chaos_index: number | null;
  // Verified per-90 raw rates
  xg_p90: number | null;
  xga_p90: number | null;
  goals_p90: number | null;
  goals_against_p90: number | null;
  saves_p90: number | null;
  shots_p90: number | null;
  sot_p90: number | null;
  corners_p90: number | null;
  fouls_p90: number | null;
  yellows_p90: number | null;
  reds_p90: number | null;
  opp_shots_p90: number | null;
  opp_sot_p90: number | null;
  opp_corners_p90: number | null;
  // Metadata
  archetype: string | null;
  model_version: string | null;
}

export interface MatchAvailabilitySummary {
  fpl_event: number | null;
  squad_total_players: number | null;
  available_players: number | null;
  doubtful_players: number | null;
  unavailable_players: number | null;
  available_minutes_share: number | null;
  synced_at: string | null;
}

export interface MatchTrajectoryPoint {
  games_played: number;
  home_points: number | null;
  away_points: number | null;
  home_baseline_points: number | null;
  away_baseline_points: number | null;
  home_gf: number | null;
  home_ga: number | null;
  away_gf: number | null;
  away_ga: number | null;
}

export interface PreKickoffSeasonTotals {
  games_played: number;
  points: number;
  goals_for: number;
  goals_against: number;
  xg_games: number;
  xg_total: number | null;
  xga_total: number | null;
}

export interface MatchTeamSnapshot {
  team: MatchTeamInfo;
  tactical: MatchTacticalMetrics | null;
  trajectoryAtMatchday: {
    games_played: number;
    cumulative_points: number;
    cumulative_goals_for: number;
    cumulative_goals_against: number;
    baseline_points: number | null;
    baseline_goals_for: number | null;
    baseline_goals_against: number | null;
    same_opponent_points: number | null;
    same_opponent_goals_for: number | null;
    same_opponent_goals_against: number | null;
  } | null;
  latestTrajectory: {
    games_played: number;
    cumulative_points: number;
    cumulative_goals_for: number;
    cumulative_goals_against: number;
    baseline_points: number | null;
  } | null;
  availability: MatchAvailabilitySummary;
  rawStats: MatchRawStatsSummary | null;
  seasonXgTotals: SeasonXgTotals;
  preKickoffTotals: PreKickoffSeasonTotals;
  seasonRawAverages: SeasonRawAverages;
  lastFiveXg: LastFiveXgPoint[];
  lastTenCumulative: LastTenCumulativePoint[];
  venueSplit: VenueSplitSummary;
}

export interface MatchModelProbabilities {
  model_version: string | null;
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  lambda_home: number | null;
  lambda_away: number | null;
  tactical_delta: number;
  chaos_rating: number;
  home_form: number | null;
  away_form: number | null;
  home_rest_days: number | null;
  away_rest_days: number | null;
  home_fatigued: boolean | null;
  away_fatigued: boolean | null;
  rest_scope: string | null;
  home_avail_share: number | null;
  away_avail_share: number | null;
  clash_chance_delta: number | null;
  clash_finish_delta: number | null;
  clash_territory_delta: number | null;
  clash_discipline_delta: number | null;
  is_cold_start: boolean;
  favored: 'Home' | 'Draw' | 'Away';
}

export interface LastSeasonMeeting {
  season: string;
  homeTeam: MatchTeamInfo;
  awayTeam: MatchTeamInfo;
  homeScore: number;
  awayScore: number;
  isProxy: boolean;
  proxyNote: string | null;
}

export interface MatchTelemetryData {
  id: number;
  season: string;
  matchday: number;
  status: FixtureRow['status'];
  kickoff: string;
  home_score: number | null;
  away_score: number | null;
  half_time_home_score: number | null;
  half_time_away_score: number | null;
  prior_home_score: number | null;
  prior_away_score: number | null;
  is_promoted_replacement: boolean;
  lastSeasonMeeting: LastSeasonMeeting | null;
  home: MatchTeamSnapshot;
  away: MatchTeamSnapshot;
  predictionV2: MatchModelProbabilities | null;
  trajectorySeries: MatchTrajectoryPoint[];
  spotlightTag?: string;
}

export interface MatchesExplorerPayload {
  season: string;
  defaultMatchday: number;
  availableMatchdays: number[];
  matches: MatchTelemetryData[];
}

export interface FeaturedMatchesPayload {
  season: string;
  matchday: number;
  featured: MatchTelemetryData[];
}

function getTeamJoinKey(team: { id?: number | null; name?: string | null; tla?: string | null }): string {
  const nameLower = (team.name || '').toLowerCase().trim();
  if (nameLower.includes('hull')) return 'HUL';
  if (nameLower.includes('coventry')) return 'COV';
  if (nameLower.includes('ipswich')) return 'IPS';
  if (nameLower.includes('leicester')) return 'LEI';
  if (nameLower.includes('southampton')) return 'SOU';
  return resolveCanonicalTla(team);
}

function deriveFavored(pHome: number, pDraw: number, pAway: number): 'Home' | 'Draw' | 'Away' {
  if (pHome >= pDraw && pHome >= pAway) return 'Home';
  if (pAway >= pDraw && pAway >= pHome) return 'Away';
  return 'Draw';
}

function toNumOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function buildTacticalMetrics(
  v2: RawTacticalProfileV2Row | undefined
): MatchTacticalMetrics | null {
  if (!v2) return null;

  return {
    matches_played: toNumOrNull(v2.matches_played),
    xg_matches_played: toNumOrNull(v2.xg_matches_played),
    csv_matches_played: toNumOrNull(v2.csv_matches_played),
    idx_attacking_threat: toNumOrNull(v2.idx_attacking_threat),
    idx_finishing_accuracy: toNumOrNull(v2.idx_finishing_accuracy),
    idx_territorial_pressure: toNumOrNull(v2.idx_territorial_pressure),
    idx_defensive_solidity: toNumOrNull(v2.idx_defensive_solidity),
    idx_discipline: toNumOrNull(v2.idx_discipline),
    idx_shot_suppression: toNumOrNull(v2.idx_shot_suppression),
    idx_territory_resistance: toNumOrNull(v2.idx_territory_resistance),
    dc_attack: toNumOrNull(v2.dc_attack),
    dc_defense: toNumOrNull(v2.dc_defense),
    form_score: toNumOrNull(v2.form_score),
    floor: toNumOrNull(v2.floor),
    ceiling: toNumOrNull(v2.ceiling),
    chaos_index: toNumOrNull(v2.chaos_index),
    xg_p90: toNumOrNull(v2.xg_p90),
    xga_p90: toNumOrNull(v2.xga_p90),
    goals_p90: toNumOrNull(v2.goals_p90),
    goals_against_p90: toNumOrNull(v2.goals_against_p90),
    saves_p90: toNumOrNull(v2.saves_p90),
    shots_p90: toNumOrNull(v2.shots_p90),
    sot_p90: toNumOrNull(v2.sot_p90),
    corners_p90: toNumOrNull(v2.corners_p90),
    fouls_p90: toNumOrNull(v2.fouls_p90),
    yellows_p90: toNumOrNull(v2.yellows_p90),
    reds_p90: toNumOrNull(v2.reds_p90),
    opp_shots_p90: toNumOrNull(v2.opp_shots_p90),
    opp_sot_p90: toNumOrNull(v2.opp_sot_p90),
    opp_corners_p90: toNumOrNull(v2.opp_corners_p90),
    archetype: v2.archetype ?? null,
    model_version: v2.model_version ?? null,
  };
}

const EMPTY_AVAILABILITY: MatchAvailabilitySummary = {
  fpl_event: null,
  squad_total_players: null,
  available_players: null,
  doubtful_players: null,
  unavailable_players: null,
  available_minutes_share: null,
  synced_at: null,
};

function toRawStatsSummary(row: RawMatchStatsRow | undefined): MatchRawStatsSummary | null {
  if (!row) return null;
  return {
    expected_goals: toNumOrNull(row.expected_goals),
    expected_goals_conceded: toNumOrNull(row.expected_goals_conceded),
    shots_total: toNumOrNull(row.shots_total),
    shots_on_target: toNumOrNull(row.shots_on_target),
    goalkeeper_saves: toNumOrNull(row.goalkeeper_saves),
    corners: toNumOrNull(row.corners),
    fouls: toNumOrNull(row.fouls),
    yellow_cards: toNumOrNull(row.yellow_cards),
    red_cards: toNumOrNull(row.red_cards),
  };
}

function roundTo(val: number, digits = 2): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

interface RawPrevFixtureRow {
  id: number;
  matchday: number;
  kickoff: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
}

interface RawReplacementRow {
  promoted_team_id: number;
  relegated_team_id: number;
}

export async function getMatchesExplorerData(): Promise<MatchesExplorerPayload> {
  const { currentSeason, previousSeason } = await getSeasonPair(supabasePublic);

  const [
    fixturesRes,
    prevFixturesRes,
    replacementsRes,
    teamsRes,
    trajectoriesRes,
    profilesV2Res,
    predsV2Res,
    availRes,
    rawStatsRes,
  ] = await Promise.all([
    supabasePublic
      .from('fixtures')
      .select('*')
      .eq('season', currentSeason)
      .order('matchday', { ascending: true })
      .order('kickoff', { ascending: true }),
    supabasePublic
      .from('fixtures')
      .select('id, matchday, kickoff, home_team_id, away_team_id, home_score, away_score')
      .eq('season', previousSeason)
      .eq('status', 'FINISHED')
      .limit(500),
    supabasePublic
      .from('relegated_replacements')
      .select('promoted_team_id, relegated_team_id')
      .eq('season', currentSeason),
    supabasePublic.from('teams').select('*').order('name', { ascending: true }),
    supabasePublic
      .from('team_trajectories')
      .select('*')
      .eq('season', currentSeason)
      .order('games_played', { ascending: true }),
    supabasePublic
      .from('team_tactical_profiles_v2')
      .select(
        'team_id, team, season, matches_played, xg_matches_played, csv_matches_played, idx_attacking_threat, idx_finishing_accuracy, idx_territorial_pressure, idx_defensive_solidity, idx_discipline, idx_shot_suppression, idx_territory_resistance, dc_attack, dc_defense, form_score, floor, ceiling, chaos_index, xg_p90, xga_p90, goals_p90, goals_against_p90, saves_p90, shots_p90, sot_p90, corners_p90, fouls_p90, yellows_p90, reds_p90, opp_shots_p90, opp_sot_p90, opp_corners_p90, archetype, model_version, data_as_of'
      )
      .eq('season', currentSeason),
    supabasePublic
      .from('match_predictions_v2')
      .select(
        'id, match_id, matchday, season, model_version, home_team_id, away_team_id, home_team, away_team, prob_home, prob_draw, prob_away, tactical_delta, chaos_rating, home_floor, home_ceiling, away_floor, away_ceiling, lambda_home, lambda_away, rho_param, home_form, away_form, home_rest_days, away_rest_days, home_fatigued, away_fatigued, rest_scope, home_avail_share, away_avail_share, clash_chance_delta, clash_finish_delta, clash_territory_delta, clash_discipline_delta, is_cold_start, generated_at'
      )
      .eq('season', currentSeason)
      .limit(1000),
    supabasePublic
      .from('team_availability_snapshots')
      .select(
        'team_id, fpl_event, squad_total_players, available_players, doubtful_players, unavailable_players, available_minutes_share, synced_at'
      )
      .eq('season', currentSeason)
      .order('synced_at', { ascending: false })
      .limit(100),
    supabasePublic
      .from('match_raw_stats')
      .select(
        'fixture_id, team_id, opponent_team_id, season, match_date, expected_goals, expected_goals_conceded, shots_total, shots_on_target, goalkeeper_saves, corners, fouls, yellow_cards, red_cards'
      )
      .eq('season', currentSeason)
      .limit(1000),
  ]);

  const fixtures = (fixturesRes.data || []) as FixtureRow[];
  const prevFixtures = (prevFixturesRes.data || []) as RawPrevFixtureRow[];
  const replacements = (replacementsRes.data || []) as RawReplacementRow[];
  const teams = (teamsRes.data || []) as TeamRow[];
  const trajectories = (trajectoriesRes.data || []) as TeamTrajectoryRow[];
  const profilesV2 = (profilesV2Res.data || []) as RawTacticalProfileV2Row[];
  const predsV2 = (predsV2Res.data || []) as RawMatchPredictionV2Row[];
  const availRows = (availRes.data || []) as RawAvailabilitySnapshotRow[];
  const rawStatsRows = (rawStatsRes.data || []) as RawMatchStatsRow[];

  const promotedToRelegatedMap = new Map<number, number>();
  replacements.forEach((r) => {
    promotedToRelegatedMap.set(Number(r.promoted_team_id), Number(r.relegated_team_id));
  });

  const prevFixtureByPair = new Map<string, RawPrevFixtureRow>();
  prevFixtures.forEach((pf) => {
    if (pf.home_score === null || pf.away_score === null) return;
    prevFixtureByPair.set(`${Number(pf.home_team_id)}_${Number(pf.away_team_id)}`, pf);
  });

  const teamById = new Map<number, MatchTeamInfo>();
  teams.forEach((t) => {
    teamById.set(t.id, {
      id: t.id,
      name: t.name,
      short_name: t.short_name,
      tla: resolveCanonicalTla({ id: t.id, name: t.name, tla: t.tla }),
      crest_url: null,
      is_promoted: t.is_promoted,
    });
  });

  // Group trajectories by team_id
  const trajByTeamId = new Map<number, TeamTrajectoryRow[]>();
  trajectories.forEach((row) => {
    const list = trajByTeamId.get(row.team_id) || [];
    list.push(row);
    trajByTeamId.set(row.team_id, list);
  });

  // Index V2 tactical profiles strictly by team_id first, then fallback TLA
  const v2ProfileByTeamId = new Map<number, RawTacticalProfileV2Row>();
  const v2ProfileByTla = new Map<string, RawTacticalProfileV2Row>();
  profilesV2.forEach((p) => {
    if (p.team_id !== null && p.team_id !== undefined) {
      v2ProfileByTeamId.set(Number(p.team_id), p);
    }
    v2ProfileByTla.set(getTeamJoinKey({ name: p.team }), p);
  });

  // Index V2 predictions by match_id and fallback key (matchday_homeTla_awayTla)
  const predByMatchId = new Map<number, RawMatchPredictionV2Row>();
  const predByComposite = new Map<string, RawMatchPredictionV2Row>();
  predsV2.forEach((p) => {
    predByMatchId.set(Number(p.match_id), p);
    const key = `${p.matchday}_${getTeamJoinKey({ name: p.home_team })}_${getTeamJoinKey({
      name: p.away_team,
    })}`;
    predByComposite.set(key, p);
  });

  // Index latest squad availability snapshot by team_id
  const availByTeamId = new Map<number, MatchAvailabilitySummary>();
  availRows.forEach((row) => {
    const tid = Number(row.team_id);
    if (availByTeamId.has(tid)) return;
    availByTeamId.set(tid, {
      fpl_event: toNumOrNull(row.fpl_event),
      squad_total_players: toNumOrNull(row.squad_total_players),
      available_players: toNumOrNull(row.available_players),
      doubtful_players: toNumOrNull(row.doubtful_players),
      unavailable_players: toNumOrNull(row.unavailable_players),
      available_minutes_share: toNumOrNull(row.available_minutes_share),
      synced_at: row.synced_at ?? null,
    });
  });

  // Index raw match stats by `${fixture_id}_${team_id}` and compute season xG/xGA totals & raw averages per team
  const rawStatsByKey = new Map<string, RawMatchStatsRow>();
  const seasonXgByTeamId = new Map<number, { games: number; xg: number; xga: number; hasXg: boolean; hasXga: boolean }>();
  const seasonRawByTeamId = new Map<
    number,
    { gamesWithXg: number; xgSum: number; gamesWithShots: number; shotsSum: number }
  >();
  rawStatsRows.forEach((row) => {
    const fid = Number(row.fixture_id);
    const tid = Number(row.team_id);
    rawStatsByKey.set(`${fid}_${tid}`, row);

    const xg = toNumOrNull(row.expected_goals);
    const xga = toNumOrNull(row.expected_goals_conceded);
    const shots = toNumOrNull(row.shots_total);
    if (xg !== null || xga !== null) {
      const curr = seasonXgByTeamId.get(tid) || { games: 0, xg: 0, xga: 0, hasXg: false, hasXga: false };
      curr.games += 1;
      if (xg !== null) {
        curr.xg += xg;
        curr.hasXg = true;
      }
      if (xga !== null) {
        curr.xga += xga;
        curr.hasXga = true;
      }
      seasonXgByTeamId.set(tid, curr);
    }
    if (xg !== null || shots !== null) {
      const rawCurr = seasonRawByTeamId.get(tid) || {
        gamesWithXg: 0,
        xgSum: 0,
        gamesWithShots: 0,
        shotsSum: 0,
      };
      if (xg !== null) {
        rawCurr.gamesWithXg += 1;
        rawCurr.xgSum += xg;
      }
      if (shots !== null) {
        rawCurr.gamesWithShots += 1;
        rawCurr.shotsSum += shots;
      }
      seasonRawByTeamId.set(tid, rawCurr);
    }
  });

  // Pre-group finished fixtures sorted chronologically ascending by kickoff
  const finishedByTeamId = new Map<number, Array<{ fixture: FixtureRow; kickoffMs: number }>>();
  fixtures.forEach((fx) => {
    if (fx.status !== 'FINISHED') return;
    const ms = new Date(fx.kickoff).getTime();
    if (Number.isNaN(ms)) return;

    const homeList = finishedByTeamId.get(fx.home_team_id) || [];
    homeList.push({ fixture: fx, kickoffMs: ms });
    finishedByTeamId.set(fx.home_team_id, homeList);

    const awayList = finishedByTeamId.get(fx.away_team_id) || [];
    awayList.push({ fixture: fx, kickoffMs: ms });
    finishedByTeamId.set(fx.away_team_id, awayList);
  });
  finishedByTeamId.forEach((list) => {
    list.sort((a, b) => a.kickoffMs - b.kickoffMs);
  });

  const makeTeamFallback = (id: number): MatchTeamInfo => ({
    id,
    name: `Club #${id}`,
    short_name: `Club ${id}`,
    tla: 'CLB',
    crest_url: null,
    is_promoted: false,
  });

  const computeSeasonXgTotals = (
    teamId: number,
    tac: MatchTacticalMetrics | null
  ): SeasonXgTotals => {
    const agg = seasonXgByTeamId.get(teamId);
    if (agg && agg.games > 0) {
      return {
        games_with_xg: agg.games,
        xg_total: agg.hasXg ? roundTo(agg.xg, 2) : null,
        xga_total: agg.hasXga ? roundTo(agg.xga, 2) : null,
      };
    }
    const xgMatches = tac?.xg_matches_played ?? null;
    if (xgMatches !== null && xgMatches > 0) {
      return {
        games_with_xg: xgMatches,
        xg_total: tac?.xg_p90 !== null && tac?.xg_p90 !== undefined ? roundTo(tac.xg_p90 * xgMatches, 2) : null,
        xga_total: tac?.xga_p90 !== null && tac?.xga_p90 !== undefined ? roundTo(tac.xga_p90 * xgMatches, 2) : null,
      };
    }
    return { games_with_xg: 0, xg_total: null, xga_total: null };
  };

  const computePreKickoffTotals = (
    teamId: number,
    cutoffMs: number
  ): PreKickoffSeasonTotals => {
    const history = finishedByTeamId.get(teamId) || [];
    const prior = Number.isNaN(cutoffMs)
      ? history
      : history.filter((item) => item.kickoffMs < cutoffMs);

    let gp = 0;
    let pts = 0;
    let gf = 0;
    let ga = 0;
    let xgGames = 0;
    let xgSum = 0;
    let xgaSum = 0;
    let hasXg = false;
    let hasXga = false;

    prior.forEach(({ fixture }) => {
      const isHome = fixture.home_team_id === teamId;
      const teamScore = isHome ? fixture.home_score : fixture.away_score;
      const oppScore = isHome ? fixture.away_score : fixture.home_score;
      if (teamScore !== null && oppScore !== null) {
        gp += 1;
        gf += teamScore;
        ga += oppScore;
        if (teamScore > oppScore) pts += 3;
        else if (teamScore === oppScore) pts += 1;
      }

      const raw = rawStatsByKey.get(`${fixture.id}_${teamId}`);
      const xg = toNumOrNull(raw?.expected_goals);
      const xga = toNumOrNull(raw?.expected_goals_conceded);
      if (xg !== null || xga !== null) {
        xgGames += 1;
        if (xg !== null) {
          xgSum += xg;
          hasXg = true;
        }
        if (xga !== null) {
          xgaSum += xga;
          hasXga = true;
        }
      }
    });

    return {
      games_played: gp,
      points: pts,
      goals_for: gf,
      goals_against: ga,
      xg_games: xgGames,
      xg_total: hasXg ? roundTo(xgSum, 2) : null,
      xga_total: hasXga ? roundTo(xgaSum, 2) : null,
    };
  };

  const computeSeasonRawAverages = (teamId: number): SeasonRawAverages => {
    const agg = seasonRawByTeamId.get(teamId);
    if (!agg) {
      return { games_with_xg: 0, xg_avg: null, games_with_shots: 0, shots_avg: null };
    }
    return {
      games_with_xg: agg.gamesWithXg,
      xg_avg: agg.gamesWithXg > 0 ? roundTo(agg.xgSum / agg.gamesWithXg, 2) : null,
      games_with_shots: agg.gamesWithShots,
      shots_avg: agg.gamesWithShots > 0 ? roundTo(agg.shotsSum / agg.gamesWithShots, 2) : null,
    };
  };

  const computeLastFiveXg = (teamId: number, cutoffMs: number): LastFiveXgPoint[] => {
    const history = finishedByTeamId.get(teamId) || [];
    const prior = Number.isNaN(cutoffMs)
      ? history
      : history.filter((item) => item.kickoffMs < cutoffMs);
    return prior.slice(-5).map(({ fixture }) => {
      const isHome = fixture.home_team_id === teamId;
      const oppId = isHome ? fixture.away_team_id : fixture.home_team_id;
      const oppTeam = teamById.get(oppId);
      const raw = rawStatsByKey.get(`${fixture.id}_${teamId}`);
      return {
        fixture_id: fixture.id,
        matchday: fixture.matchday,
        opponent_tla: oppTeam?.tla || `C${oppId}`,
        venue: isHome ? 'H' : 'A',
        kickoff: fixture.kickoff,
        goals_for: isHome ? fixture.home_score : fixture.away_score,
        goals_against: isHome ? fixture.away_score : fixture.home_score,
        xg: toNumOrNull(raw?.expected_goals),
        xga: toNumOrNull(raw?.expected_goals_conceded),
      };
    });
  };

  const computeLastTenCumulative = (teamId: number, cutoffMs: number): LastTenCumulativePoint[] => {
    const history = finishedByTeamId.get(teamId) || [];
    const prior = Number.isNaN(cutoffMs)
      ? history
      : history.filter((item) => item.kickoffMs < cutoffMs);
    const window = prior.slice(-10);

    let cumGf = 0;
    let cumXg = 0;
    let cumGa = 0;
    let cumXga = 0;
    let hasGf = false;
    let hasXg = false;
    let hasGa = false;
    let hasXga = false;

    return window.map(({ fixture }) => {
      const isHome = fixture.home_team_id === teamId;
      const oppId = isHome ? fixture.away_team_id : fixture.home_team_id;
      const oppTeam = teamById.get(oppId);
      const raw = rawStatsByKey.get(`${fixture.id}_${teamId}`);

      const gf = isHome ? fixture.home_score : fixture.away_score;
      const ga = isHome ? fixture.away_score : fixture.home_score;
      const xg = toNumOrNull(raw?.expected_goals);
      const xga = toNumOrNull(raw?.expected_goals_conceded);

      if (gf !== null && gf !== undefined) {
        cumGf += gf;
        hasGf = true;
      }
      if (ga !== null && ga !== undefined) {
        cumGa += ga;
        hasGa = true;
      }
      if (xg !== null) {
        cumXg += xg;
        hasXg = true;
      }
      if (xga !== null) {
        cumXga += xga;
        hasXga = true;
      }

      return {
        fixture_id: fixture.id,
        matchday: fixture.matchday,
        opponent_tla: oppTeam?.tla || `C${oppId}`,
        venue: isHome ? 'H' : 'A',
        kickoff: fixture.kickoff,
        cum_goals_for: hasGf ? cumGf : null,
        cum_xg: hasXg ? roundTo(cumXg, 2) : null,
        cum_goals_against: hasGa ? cumGa : null,
        cum_xga: hasXga ? roundTo(cumXga, 2) : null,
      };
    });
  };

  const computeVenueSplit = (
    teamId: number,
    venue: 'H' | 'A',
    cutoffMs: number
  ): VenueSplitSummary => {
    const history = finishedByTeamId.get(teamId) || [];
    const priorVenue = history.filter(({ fixture, kickoffMs }) => {
      if (!Number.isNaN(cutoffMs) && kickoffMs >= cutoffMs) return false;
      return venue === 'H' ? fixture.home_team_id === teamId : fixture.away_team_id === teamId;
    });

    let games = 0;
    let points = 0;
    let gf = 0;
    let ga = 0;
    let xgGames = 0;
    let xgCount = 0;
    let xgaCount = 0;
    let xgSum = 0;
    let xgaSum = 0;
    let hasXg = false;
    let hasXga = false;

    priorVenue.forEach(({ fixture }) => {
      const teamScore = venue === 'H' ? fixture.home_score : fixture.away_score;
      const oppScore = venue === 'H' ? fixture.away_score : fixture.home_score;
      if (teamScore !== null && oppScore !== null) {
        games += 1;
        gf += teamScore;
        ga += oppScore;
        if (teamScore > oppScore) points += 3;
        else if (teamScore === oppScore) points += 1;
      }

      const raw = rawStatsByKey.get(`${fixture.id}_${teamId}`);
      const xg = toNumOrNull(raw?.expected_goals);
      const xga = toNumOrNull(raw?.expected_goals_conceded);
      if (xg !== null || xga !== null) {
        xgGames += 1;
        if (xg !== null) {
          xgSum += xg;
          xgCount += 1;
          hasXg = true;
        }
        if (xga !== null) {
          xgaSum += xga;
          xgaCount += 1;
          hasXga = true;
        }
      }
    });

    return {
      venue,
      games_played: games,
      points,
      ppg: games > 0 ? roundTo(points / games, 2) : null,
      goals_for: gf,
      goals_against: ga,
      xg_games: xgGames,
      xg_total: hasXg ? roundTo(xgSum, 2) : null,
      xga_total: hasXga ? roundTo(xgaSum, 2) : null,
      xg_p90: xgCount > 0 ? roundTo(xgSum / xgCount, 2) : null,
      xga_p90: xgaCount > 0 ? roundTo(xgaSum / xgaCount, 2) : null,
      goals_p90: games > 0 ? roundTo(gf / games, 2) : null,
      goals_against_p90: games > 0 ? roundTo(ga / games, 2) : null,
    };
  };

  const matchTelemetry: MatchTelemetryData[] = fixtures.map((f) => {
    const homeTeam = teamById.get(f.home_team_id) || makeTeamFallback(f.home_team_id);
    const awayTeam = teamById.get(f.away_team_id) || makeTeamFallback(f.away_team_id);

    const homeKey = getTeamJoinKey(homeTeam);
    const awayKey = getTeamJoinKey(awayTeam);

    const homeTac = buildTacticalMetrics(
      v2ProfileByTeamId.get(f.home_team_id) || v2ProfileByTla.get(homeKey)
    );
    const awayTac = buildTacticalMetrics(
      v2ProfileByTeamId.get(f.away_team_id) || v2ProfileByTla.get(awayKey)
    );

    const homeTrajRows = trajByTeamId.get(f.home_team_id) || [];
    const awayTrajRows = trajByTeamId.get(f.away_team_id) || [];

    const homeAtGw =
      homeTrajRows.find((r) => r.games_played === f.matchday) ||
      homeTrajRows.filter((r) => r.games_played <= f.matchday).slice(-1)[0] ||
      null;
    const awayAtGw =
      awayTrajRows.find((r) => r.games_played === f.matchday) ||
      awayTrajRows.filter((r) => r.games_played <= f.matchday).slice(-1)[0] ||
      null;

    const homeLatest = homeTrajRows.slice(-1)[0] || null;
    const awayLatest = awayTrajRows.slice(-1)[0] || null;

    const maxSeriesGw = Math.max(
      f.matchday,
      homeLatest?.games_played || 0,
      awayLatest?.games_played || 0
    );
    const cappedGw = Math.min(38, Math.max(1, maxSeriesGw));
    const homeByGw = new Map(homeTrajRows.map((r) => [r.games_played, r]));
    const awayByGw = new Map(awayTrajRows.map((r) => [r.games_played, r]));

    const trajectorySeries: MatchTrajectoryPoint[] = [];
    for (let gw = 1; gw <= cappedGw; gw++) {
      const hr = homeByGw.get(gw);
      const ar = awayByGw.get(gw);
      if (!hr && !ar) continue;
      trajectorySeries.push({
        games_played: gw,
        home_points: hr?.cumulative_points ?? null,
        away_points: ar?.cumulative_points ?? null,
        home_baseline_points: hr?.baseline_points ?? null,
        away_baseline_points: ar?.baseline_points ?? null,
        home_gf: hr?.cumulative_goals_for ?? null,
        home_ga: hr?.cumulative_goals_against ?? null,
        away_gf: ar?.cumulative_goals_for ?? null,
        away_ga: ar?.cumulative_goals_against ?? null,
      });
    }

    const predRow =
      predByMatchId.get(f.id) ||
      predByComposite.get(`${f.matchday}_${homeKey}_${awayKey}`);

    const predictionV2: MatchModelProbabilities | null = predRow
      ? {
          model_version: predRow.model_version ?? null,
          prob_home: Number(predRow.prob_home),
          prob_draw: Number(predRow.prob_draw),
          prob_away: Number(predRow.prob_away),
          lambda_home: toNumOrNull(predRow.lambda_home),
          lambda_away: toNumOrNull(predRow.lambda_away),
          tactical_delta: Number(predRow.tactical_delta),
          chaos_rating: Number(predRow.chaos_rating),
          home_form: toNumOrNull(predRow.home_form),
          away_form: toNumOrNull(predRow.away_form),
          home_rest_days: toNumOrNull(predRow.home_rest_days),
          away_rest_days: toNumOrNull(predRow.away_rest_days),
          home_fatigued: predRow.home_fatigued ?? null,
          away_fatigued: predRow.away_fatigued ?? null,
          rest_scope: predRow.rest_scope ?? null,
          home_avail_share: toNumOrNull(predRow.home_avail_share),
          away_avail_share: toNumOrNull(predRow.away_avail_share),
          clash_chance_delta: toNumOrNull(predRow.clash_chance_delta),
          clash_finish_delta: toNumOrNull(predRow.clash_finish_delta),
          clash_territory_delta: toNumOrNull(predRow.clash_territory_delta),
          clash_discipline_delta: toNumOrNull(predRow.clash_discipline_delta),
          is_cold_start: Boolean(predRow.is_cold_start),
          favored: deriveFavored(
            Number(predRow.prob_home),
            Number(predRow.prob_draw),
            Number(predRow.prob_away)
          ),
        }
      : null;

    const kickoffMs = new Date(f.kickoff).getTime();

    const homeReplaced = promotedToRelegatedMap.has(Number(f.home_team_id));
    const awayReplaced = promotedToRelegatedMap.has(Number(f.away_team_id));
    const lookupHomeId = promotedToRelegatedMap.get(Number(f.home_team_id)) ?? Number(f.home_team_id);
    const lookupAwayId = promotedToRelegatedMap.get(Number(f.away_team_id)) ?? Number(f.away_team_id);
    const prevMatch = prevFixtureByPair.get(`${lookupHomeId}_${lookupAwayId}`);

    let lastSeasonMeeting: LastSeasonMeeting | null = null;
    if (prevMatch && prevMatch.home_score !== null && prevMatch.away_score !== null) {
      const prevHomeTeam =
        teamById.get(Number(prevMatch.home_team_id)) || makeTeamFallback(Number(prevMatch.home_team_id));
      const prevAwayTeam =
        teamById.get(Number(prevMatch.away_team_id)) || makeTeamFallback(Number(prevMatch.away_team_id));
      const isProxy = homeReplaced || awayReplaced;
      let proxyNote: string | null = null;
      if (homeReplaced && awayReplaced) {
        proxyNote = `Proxy: ${prevHomeTeam.tla} & ${prevAwayTeam.tla}`;
      } else if (homeReplaced) {
        proxyNote = `Proxy: ${prevHomeTeam.tla} for ${homeTeam.tla}`;
      } else if (awayReplaced) {
        proxyNote = `Proxy: ${prevAwayTeam.tla} for ${awayTeam.tla}`;
      }

      lastSeasonMeeting = {
        season: previousSeason,
        homeTeam: prevHomeTeam,
        awayTeam: prevAwayTeam,
        homeScore: Number(prevMatch.home_score),
        awayScore: Number(prevMatch.away_score),
        isProxy,
        proxyNote,
      };
    }

    return {
      id: f.id,
      season: f.season,
      matchday: f.matchday,
      status: f.status,
      kickoff: f.kickoff,
      home_score: f.home_score,
      away_score: f.away_score,
      half_time_home_score: f.half_time_home_score,
      half_time_away_score: f.half_time_away_score,
      prior_home_score: f.prior_home_score,
      prior_away_score: f.prior_away_score,
      is_promoted_replacement: f.is_promoted_replacement,
      lastSeasonMeeting,
      home: {
        team: homeTeam,
        tactical: homeTac,
        trajectoryAtMatchday: homeAtGw
          ? {
              games_played: homeAtGw.games_played,
              cumulative_points: homeAtGw.cumulative_points,
              cumulative_goals_for: homeAtGw.cumulative_goals_for,
              cumulative_goals_against: homeAtGw.cumulative_goals_against,
              baseline_points: homeAtGw.baseline_points,
              baseline_goals_for: homeAtGw.baseline_goals_for,
              baseline_goals_against: homeAtGw.baseline_goals_against,
              same_opponent_points: homeAtGw.same_opponent_points,
              same_opponent_goals_for: homeAtGw.same_opponent_goals_for,
              same_opponent_goals_against: homeAtGw.same_opponent_goals_against,
            }
          : null,
        latestTrajectory: homeLatest
          ? {
              games_played: homeLatest.games_played,
              cumulative_points: homeLatest.cumulative_points,
              cumulative_goals_for: homeLatest.cumulative_goals_for,
              cumulative_goals_against: homeLatest.cumulative_goals_against,
              baseline_points: homeLatest.baseline_points,
            }
          : null,
        availability: availByTeamId.get(f.home_team_id) || EMPTY_AVAILABILITY,
        rawStats: toRawStatsSummary(rawStatsByKey.get(`${f.id}_${f.home_team_id}`)),
        seasonXgTotals: computeSeasonXgTotals(f.home_team_id, homeTac),
        preKickoffTotals: computePreKickoffTotals(f.home_team_id, kickoffMs),
        seasonRawAverages: computeSeasonRawAverages(f.home_team_id),
        lastFiveXg: computeLastFiveXg(f.home_team_id, kickoffMs),
        lastTenCumulative: computeLastTenCumulative(f.home_team_id, kickoffMs),
        venueSplit: computeVenueSplit(f.home_team_id, 'H', kickoffMs),
      },
      away: {
        team: awayTeam,
        tactical: awayTac,
        trajectoryAtMatchday: awayAtGw
          ? {
              games_played: awayAtGw.games_played,
              cumulative_points: awayAtGw.cumulative_points,
              cumulative_goals_for: awayAtGw.cumulative_goals_for,
              cumulative_goals_against: awayAtGw.cumulative_goals_against,
              baseline_points: awayAtGw.baseline_points,
              baseline_goals_for: awayAtGw.baseline_goals_for,
              baseline_goals_against: awayAtGw.baseline_goals_against,
              same_opponent_points: awayAtGw.same_opponent_points,
              same_opponent_goals_for: awayAtGw.same_opponent_goals_for,
              same_opponent_goals_against: awayAtGw.same_opponent_goals_against,
            }
          : null,
        latestTrajectory: awayLatest
          ? {
              games_played: awayLatest.games_played,
              cumulative_points: awayLatest.cumulative_points,
              cumulative_goals_for: awayLatest.cumulative_goals_for,
              cumulative_goals_against: awayLatest.cumulative_goals_against,
              baseline_points: awayLatest.baseline_points,
            }
          : null,
        availability: availByTeamId.get(f.away_team_id) || EMPTY_AVAILABILITY,
        rawStats: toRawStatsSummary(rawStatsByKey.get(`${f.id}_${f.away_team_id}`)),
        seasonXgTotals: computeSeasonXgTotals(f.away_team_id, awayTac),
        preKickoffTotals: computePreKickoffTotals(f.away_team_id, kickoffMs),
        seasonRawAverages: computeSeasonRawAverages(f.away_team_id),
        lastFiveXg: computeLastFiveXg(f.away_team_id, kickoffMs),
        lastTenCumulative: computeLastTenCumulative(f.away_team_id, kickoffMs),
        venueSplit: computeVenueSplit(f.away_team_id, 'A', kickoffMs),
      },
      predictionV2,
      trajectorySeries,
    };
  });

  const matchdaySet = new Set<number>();
  matchTelemetry.forEach((m) => matchdaySet.add(m.matchday));
  const availableMatchdays =
    matchdaySet.size > 0
      ? Array.from(matchdaySet).sort((a, b) => a - b)
      : Array.from({ length: 38 }, (_, i) => i + 1);

  const defaultMatchday = resolveDefaultMatchday(matchTelemetry, availableMatchdays);

  return {
    season: currentSeason,
    defaultMatchday,
    availableMatchdays,
    matches: matchTelemetry,
  };
}

/**
 * Resolves the default active/upcoming matchday safely:
 * 1. Earliest LIVE / IN_PLAY / PAUSED matchday if any game is live.
 * 2. Earliest matchday with a future-dated SCHEDULED / TIMED fixture (guards against old postponed games pinning the view).
 * 3. Fallback: earliest SCHEDULED/TIMED fixture, else latest FINISHED fixture, else last available matchday.
 */
export function resolveDefaultMatchday(
  matches: Array<{ matchday: number; status: string; kickoff: string }>,
  availableMatchdays: number[],
  nowMs: number = Date.now()
): number {
  const live = matches.filter(
    (m) => m.status === 'LIVE' || m.status === 'IN_PLAY' || m.status === 'PAUSED'
  );
  if (live.length > 0) {
    return Math.min(...live.map((m) => Number(m.matchday)));
  }

  const upcoming = matches.filter((m) => {
    const status = String(m.status || '').toUpperCase();
    return status === 'SCHEDULED' || status === 'TIMED';
  });

  const cutoffMs = nowMs - 3 * 60 * 60 * 1000;
  const futureUpcoming = upcoming
    .map((m) => ({ matchday: Number(m.matchday), kickoffMs: Date.parse(m.kickoff) }))
    .filter((item) => Number.isFinite(item.kickoffMs) && item.kickoffMs >= cutoffMs)
    .sort((a, b) => a.kickoffMs - b.kickoffMs || b.matchday - a.matchday);

  if (futureUpcoming.length > 0) {
    return futureUpcoming[0].matchday;
  }

  if (upcoming.length > 0) {
    return Math.min(...upcoming.map((m) => Number(m.matchday)));
  }

  const finished = matches.filter((m) => m.status === 'FINISHED');
  if (finished.length > 0) {
    return Math.max(...finished.map((m) => Number(m.matchday)));
  }

  return availableMatchdays[availableMatchdays.length - 1] || 1;
}

export async function getFeaturedMatchesData(): Promise<FeaturedMatchesPayload> {
  const explorer = await getMatchesExplorerData();
  const { season, matches, availableMatchdays } = explorer;

  const activeMatches = matches.filter(
    (m) => m.status === 'FINISHED' || m.status === 'LIVE' || m.status === 'IN_PLAY' || m.status === 'PAUSED'
  );

  let targetMatchday = availableMatchdays[0] || 1;
  let pool: MatchTelemetryData[] = [];

  if (activeMatches.length > 0) {
    const countsByGw = new Map<number, MatchTelemetryData[]>();
    activeMatches.forEach((m) => {
      const list = countsByGw.get(m.matchday) || [];
      list.push(m);
      countsByGw.set(m.matchday, list);
    });
    const sortedGws = Array.from(countsByGw.keys()).sort((a, b) => b - a);
    const fullGw = sortedGws.find((gw) => (countsByGw.get(gw)?.length || 0) >= 2);
    targetMatchday = fullGw ?? sortedGws[0];
    pool = countsByGw.get(targetMatchday) || [];
  } else {
    targetMatchday = availableMatchdays[0] || 1;
    pool = matches.filter((m) => m.matchday === targetMatchday);
  }

  if (pool.length === 0) {
    return { season, matchday: targetMatchday, featured: [] };
  }

  const chosen = new Map<number, MatchTelemetryData>();

  // 1. Highest-scoring / biggest goal margin match
  const byGoals = [...pool].sort((a, b) => {
    const gA = (a.home_score ?? 0) + (a.away_score ?? 0);
    const gB = (b.home_score ?? 0) + (b.away_score ?? 0);
    return gB - gA;
  });
  if (byGoals[0]) {
    chosen.set(byGoals[0].id, { ...byGoals[0], spotlightTag: 'Goal Thriller' });
  }

  // 2. Biggest pace swing vs baseline
  const bySwing = [...pool].sort((a, b) => {
    const swingA = Math.max(
      Math.abs(
        (a.home.trajectoryAtMatchday?.cumulative_points ?? 0) -
          (a.home.trajectoryAtMatchday?.baseline_points ?? 0)
      ),
      Math.abs(
        (a.away.trajectoryAtMatchday?.cumulative_points ?? 0) -
          (a.away.trajectoryAtMatchday?.baseline_points ?? 0)
      )
    );
    const swingB = Math.max(
      Math.abs(
        (b.home.trajectoryAtMatchday?.cumulative_points ?? 0) -
          (b.home.trajectoryAtMatchday?.baseline_points ?? 0)
      ),
      Math.abs(
        (b.away.trajectoryAtMatchday?.cumulative_points ?? 0) -
          (b.away.trajectoryAtMatchday?.baseline_points ?? 0)
      )
    );
    return swingB - swingA;
  });
  const swingPick = bySwing.find((m) => !chosen.has(m.id)) || bySwing[0];
  if (swingPick && !chosen.has(swingPick.id)) {
    chosen.set(swingPick.id, { ...swingPick, spotlightTag: 'Biggest Pace Swing' });
  }

  // 3. Tightest tactical clash (smallest |tactical_delta| when V2 exists, else highest combined attacking threat)
  const byTightClash = [...pool].sort((a, b) => {
    const hasA = a.predictionV2 !== null;
    const hasB = b.predictionV2 !== null;
    if (hasA && hasB) {
      return (
        Math.abs(a.predictionV2!.tactical_delta) - Math.abs(b.predictionV2!.tactical_delta)
      );
    }
    if (hasA !== hasB) return hasA ? -1 : 1;
    const threatA =
      (a.home.tactical?.idx_attacking_threat ?? 0) + (a.away.tactical?.idx_attacking_threat ?? 0);
    const threatB =
      (b.home.tactical?.idx_attacking_threat ?? 0) + (b.away.tactical?.idx_attacking_threat ?? 0);
    return threatB - threatA;
  });
  const clashPick = byTightClash.find((m) => !chosen.has(m.id)) || byTightClash[0];
  if (clashPick && !chosen.has(clashPick.id)) {
    chosen.set(clashPick.id, { ...clashPick, spotlightTag: 'Tactical Clash' });
  }

  return {
    season,
    matchday: targetMatchday,
    featured: Array.from(chosen.values()).slice(0, 3),
  };
}
