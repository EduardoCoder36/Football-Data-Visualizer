import { createClient } from '@supabase/supabase-js';
import { FixtureRow, TeamRow, TeamTrajectoryRow } from '@/types/database';
import { getSeasonPair } from '@/services/teamMetricsService';
import { getPlayersList } from '@/lib/queries/players';
import { resolveCanonicalTla } from '@/components/analytics/GenericTeamCrest';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  db: { schema: 'public' },
});

interface RawTacticalProfileRow {
  id: number | string;
  season: string;
  team: string;
  matches_played: number | null;
  possession: number | null;
  goals_scored: number | null;
  tackles_won: number | null;
  interceptions: number | null;
  crosses: number | null;
  fouls: number | null;
  yellow_cards: number | null;
  tkl_int_p90: number | null;
  crosses_p90: number | null;
  fouls_p90: number | null;
  score_control: number | null;
  score_transition: number | null;
  score_direct: number | null;
  archetype: string | null;
  chaos_index: number | null;
  floor: number | null;
  ceiling: number | null;
}

interface RawTacticalProfileV2Row {
  team: string;
  season: string;
  matches_played: number | null;
  possession_proxy: number | null;
  atk_box_aerial: number | null;
  atk_central_penetration: number | null;
  atk_transition_speed: number | null;
  atk_perimeter_chaos: number | null;
  def_box_aerial_suppression: number | null;
  def_central_space_denial: number | null;
  def_rest_defense: number | null;
  def_perimeter_suppression: number | null;
  floor: number | null;
  ceiling: number | null;
  chaos_index: number | null;
}

interface RawMatchPredictionV2Row {
  id: string;
  match_id: number;
  matchday: number;
  home_team: string;
  away_team: string;
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  tactical_delta: number;
  chaos_rating: number;
  home_floor: number;
  home_ceiling: number;
  away_floor: number;
  away_ceiling: number;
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
  possession: number | null;
  goals_scored: number | null;
  tackles_won: number | null;
  interceptions: number | null;
  crosses: number | null;
  fouls: number | null;
  yellow_cards: number | null;
  tkl_int_p90: number | null;
  crosses_p90: number | null;
  fouls_p90: number | null;
  score_control: number | null;
  score_transition: number | null;
  score_direct: number | null;
  archetype: string | null;
  chaos_index: number | null;
  floor: number | null;
  ceiling: number | null;
}

export interface MatchSquadFmSummary {
  avgRating: number | null;
  topRating: number | null;
  topPlayerName: string | null;
  playerCount: number;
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
  squadFm: MatchSquadFmSummary;
}

export interface MatchModelProbabilities {
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  tactical_delta: number;
  chaos_rating: number;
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

function computeFallbackPredictionV2(
  homeTac: MatchTacticalMetrics | null,
  awayTac: MatchTacticalMetrics | null
): MatchModelProbabilities {
  const hFloor = homeTac?.floor ?? 55;
  const hCeil = homeTac?.ceiling ?? 72;
  const aFloor = awayTac?.floor ?? 55;
  const aCeil = awayTac?.ceiling ?? 72;
  const hChaos = homeTac?.chaos_index ?? 40;
  const aChaos = awayTac?.chaos_index ?? 40;

  const dControl = (homeTac?.score_control ?? 50) - (awayTac?.score_control ?? 50);
  const dTransition = (homeTac?.score_transition ?? 50) - (awayTac?.score_transition ?? 50);
  const dDirect = (homeTac?.score_direct ?? 50) - (awayTac?.score_direct ?? 50);
  const dTactical = 0.4 * dControl + 0.35 * dTransition + 0.25 * dDirect;

  const dQuality = hFloor + hCeil - (aFloor + aCeil);
  const ratingEdge = dQuality + 0.5 * dTactical + 8.0;
  const chaos = (hChaos + aChaos) / 2.0;
  const temp = 35.0 + 0.25 * chaos;

  const expH = Math.exp(ratingEdge / temp);
  const expD = Math.exp(-0.27 - (0.8 * Math.abs(ratingEdge)) / temp);
  const expA = Math.exp(-ratingEdge / temp);
  const denom = expH + expD + expA;

  const prob_home = Number((expH / denom).toFixed(4));
  const prob_draw = Number((expD / denom).toFixed(4));
  const prob_away = Number((expA / denom).toFixed(4));

  return {
    prob_home,
    prob_draw,
    prob_away,
    tactical_delta: Number(dTactical.toFixed(2)),
    chaos_rating: Number(chaos.toFixed(2)),
    favored: deriveFavored(prob_home, prob_draw, prob_away),
  };
}

function buildTacticalMetrics(
  legacy: RawTacticalProfileRow | undefined,
  v2: RawTacticalProfileV2Row | undefined
): MatchTacticalMetrics | null {
  if (!legacy && !v2) return null;

  const v2Control =
    v2 && v2.atk_central_penetration !== null && v2.def_central_space_denial !== null
      ? Number(((v2.atk_central_penetration + v2.def_central_space_denial) / 2).toFixed(1))
      : null;
  const v2Transition =
    v2 && v2.atk_transition_speed !== null && v2.def_rest_defense !== null
      ? Number(((v2.atk_transition_speed + v2.def_rest_defense) / 2).toFixed(1))
      : null;
  const v2Direct =
    v2 && v2.atk_box_aerial !== null && v2.def_box_aerial_suppression !== null
      ? Number(((v2.atk_box_aerial + v2.def_box_aerial_suppression) / 2).toFixed(1))
      : null;

  return {
    matches_played: v2?.matches_played ?? legacy?.matches_played ?? null,
    possession:
      legacy?.possession ??
      (v2?.possession_proxy !== null && v2?.possession_proxy !== undefined
        ? Number((v2.possession_proxy * 100).toFixed(1))
        : null),
    goals_scored: legacy?.goals_scored ?? null,
    tackles_won: legacy?.tackles_won ?? null,
    interceptions: legacy?.interceptions ?? null,
    crosses: legacy?.crosses ?? null,
    fouls: legacy?.fouls ?? null,
    yellow_cards: legacy?.yellow_cards ?? null,
    tkl_int_p90: legacy?.tkl_int_p90 ?? null,
    crosses_p90: legacy?.crosses_p90 ?? null,
    fouls_p90: legacy?.fouls_p90 ?? null,
    score_control: legacy?.score_control ?? v2Control,
    score_transition: legacy?.score_transition ?? v2Transition,
    score_direct: legacy?.score_direct ?? v2Direct,
    archetype: legacy?.archetype ?? null,
    chaos_index: v2?.chaos_index ?? legacy?.chaos_index ?? null,
    floor: v2?.floor ?? legacy?.floor ?? null,
    ceiling: v2?.ceiling ?? legacy?.ceiling ?? null,
  };
}

export async function getMatchesExplorerData(): Promise<MatchesExplorerPayload> {
  const { currentSeason } = await getSeasonPair(supabasePublic);

  const [fixturesRes, teamsRes, trajectoriesRes, profilesRes, profilesV2Res, predsV2Res, playersData] =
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
      supabasePublic.from('team_tactical_profiles').select('*'),
      supabasePublic.from('team_tactical_profiles_v2').select('*'),
      supabasePublic.from('match_predictions_v2').select('*').limit(1000),
      getPlayersList({ limit: 1000 }),
    ]);

  const fixtures = (fixturesRes.data || []) as FixtureRow[];
  const teams = (teamsRes.data || []) as TeamRow[];
  const trajectories = (trajectoriesRes.data || []) as TeamTrajectoryRow[];
  const profiles = (profilesRes.data || []) as RawTacticalProfileRow[];
  const profilesV2 = (profilesV2Res.data || []) as RawTacticalProfileV2Row[];
  const predsV2 = (predsV2Res.data || []) as RawMatchPredictionV2Row[];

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

  // Index tactical profiles by canonical TLA
  const legacyProfileByTla = new Map<string, RawTacticalProfileRow>();
  profiles.forEach((p) => {
    legacyProfileByTla.set(getTeamJoinKey({ name: p.team }), p);
  });

  const v2ProfileByTla = new Map<string, RawTacticalProfileV2Row>();
  profilesV2.forEach((p) => {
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

  // Aggregate squad FM ratings by team_id
  const fmByTeamId = new Map<number, MatchSquadFmSummary>();
  const playersByTeam = new Map<number, { name: string; ovr: number }[]>();
  playersData.players.forEach((pl) => {
    if (!pl.team_id) return;
    const arr = playersByTeam.get(pl.team_id) || [];
    arr.push({ name: pl.web_name, ovr: pl.overall_rating });
    playersByTeam.set(pl.team_id, arr);
  });
  playersByTeam.forEach((arr, teamId) => {
    const sorted = [...arr].sort((a, b) => b.ovr - a.ovr);
    const sum = sorted.reduce((acc, p) => acc + p.ovr, 0);
    fmByTeamId.set(teamId, {
      avgRating: sorted.length > 0 ? Number((sum / sorted.length).toFixed(1)) : null,
      topRating: sorted[0]?.ovr ?? null,
      topPlayerName: sorted[0]?.name ?? null,
      playerCount: sorted.length,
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
      legacyProfileByTla.get(homeKey),
      v2ProfileByTla.get(homeKey)
    );
    const awayTac = buildTacticalMetrics(
      legacyProfileByTla.get(awayKey),
      v2ProfileByTla.get(awayKey)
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

    // Build trajectory chart series up to max(matchday, available completed games)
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
          prob_home: predRow.prob_home,
          prob_draw: predRow.prob_draw,
          prob_away: predRow.prob_away,
          tactical_delta: predRow.tactical_delta,
          chaos_rating: predRow.chaos_rating,
          favored: deriveFavored(predRow.prob_home, predRow.prob_draw, predRow.prob_away),
        }
      : computeFallbackPredictionV2(homeTac, awayTac);

    const emptyFm: MatchSquadFmSummary = {
      avgRating: null,
      topRating: null,
      topPlayerName: null,
      playerCount: 0,
    };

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
        squadFm: fmByTeamId.get(f.home_team_id) || emptyFm,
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
        squadFm: fmByTeamId.get(f.away_team_id) || emptyFm,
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

  // Default to the latest active/completed matchday, or earliest scheduled if none active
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
    // Pick the latest matchweek that has at least 2 completed/live matches (or the latest matchday with any active match)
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

  // 3. Tightest tactical clash (smallest |tactical_delta| or highest combined FM rating)
  const byTightClash = [...pool].sort((a, b) => {
    const dA = Math.abs(a.predictionV2?.tactical_delta ?? 50);
    const dB = Math.abs(b.predictionV2?.tactical_delta ?? 50);
    return dA - dB;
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
