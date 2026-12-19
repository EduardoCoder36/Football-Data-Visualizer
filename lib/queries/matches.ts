import { createClient } from '@supabase/supabase-js';
import { FixtureRow, TeamRow, TeamTrajectoryRow } from '@/types/database';
import { getSeasonPair } from '@/services/teamMetricsService';
import { resolveCanonicalTla } from '@/components/analytics/GenericTeamCrest';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: 'public' },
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

export async function getMatchesExplorerData(): Promise<MatchesExplorerPayload> {
  const { currentSeason } = await getSeasonPair(supabasePublic);

  const [fixturesRes, teamsRes, trajectoriesRes, profilesV2Res, predsV2Res, availRes] =
    await Promise.all([
      supabasePublic
        .from('fixtures')
        .select('*')
        .eq('season', currentSeason)
        .order('matchday', { ascending: true })
        .order('kickoff', { ascending: true }),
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
    ]);

  const fixtures = (fixturesRes.data || []) as FixtureRow[];
  const teams = (teamsRes.data || []) as TeamRow[];
  const trajectories = (trajectoriesRes.data || []) as TeamTrajectoryRow[];
  const profilesV2 = (profilesV2Res.data || []) as RawTacticalProfileV2Row[];
  const predsV2 = (predsV2Res.data || []) as RawMatchPredictionV2Row[];
  const availRows = (availRes.data || []) as RawAvailabilitySnapshotRow[];

  const teamById = new Map<number, MatchTeamInfo>();
  teams.forEach((t) => {
    teamById.set(t.id, {
      id: t.id,
      name: t.name,
      short_name: t.short_name,
      tla: t.tla,
      crest_url: t.crest_url,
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

  const makeTeamFallback = (id: number): MatchTeamInfo => ({
    id,
    name: `Club #${id}`,
    short_name: `Club ${id}`,
    tla: 'CLB',
    crest_url: null,
    is_promoted: false,
  });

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

  const liveOrFinished = matchTelemetry.filter(
    (m) => m.status === 'LIVE' || m.status === 'IN_PLAY' || m.status === 'PAUSED' || m.status === 'FINISHED'
  );
  const defaultMatchday =
    liveOrFinished.length > 0
      ? Math.max(...liveOrFinished.map((m) => m.matchday))
      : availableMatchdays[0] || 1;

  return {
    season: currentSeason,
    defaultMatchday,
    availableMatchdays,
    matches: matchTelemetry,
  };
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
