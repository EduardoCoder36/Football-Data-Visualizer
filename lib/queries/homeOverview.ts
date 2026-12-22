import { createClient } from '@supabase/supabase-js';
import { getSeasonPair } from '@/services/teamMetricsService';
import { resolveCanonicalTla } from '@/components/analytics/GenericTeamCrest';
import { resolveDefaultMatchday } from './matches';
import {
  FplPosition,
  FplRecommendationRow,
  PriceTier,
  RecommendationCategory,
  UpcomingFixtureChip,
  getFplRecommendationsData,
} from './fplRecommendations';
import { FplModelTeamPayload, getFplModelTeamData } from './fplModelTeam';

const MODEL_VERSION = 'v2.2-dc-free';

export interface HomeFormMatch {
  fixtureId: number;
  result: 'W' | 'D' | 'L';
  scoreline: string;
  opponentTla: string;
  venue: 'H' | 'A';
}

export interface HomeBigGameTeam {
  id: number;
  name: string;
  shortName: string;
  tla: string;
  rank: number;
  points: number;
  goalDiff: number;
  gamesPlayed: number;
  form: HomeFormMatch[];
  last5GoalsFor: number;
  last5GoalsAgainst: number;
  last5AvgXg: number | null;
  last5AvgXga: number | null;
  formScore: number | null;
}

export interface HomeBigGameData {
  fixtureId: number;
  matchday: number;
  kickoff: string;
  home: HomeBigGameTeam;
  away: HomeBigGameTeam;
  probHome: number | null;
  probDraw: number | null;
  probAway: number | null;
  projectedHomeXg: number | null;
  projectedAwayXg: number | null;
  favored: 'Home' | 'Draw' | 'Away' | null;
}

export interface HomePredictionsAccuracy {
  total: number;
  hits: number;
  hitRate: number;
  doubleChanceHits: number;
  dcRate: number;
  nextGw: number;
}

export interface HomeFplSpotlightPick {
  id: string;
  category: RecommendationCategory;
  webName: string;
  teamId: number;
  teamName: string;
  teamTla: string;
  position: FplPosition;
  priceM: number;
  priceTier: PriceTier;
  selectedByPercent: number;
  projectedPtsNext5: number;
  riskTag: string | null;
  rationale: string;
  upcomingFixtures: UpcomingFixtureChip[];
}

export interface HomeOverviewPayload {
  season: string;
  upcomingGw: number;
  bigGame: HomeBigGameData | null;
  predictionsAccuracy: HomePredictionsAccuracy | null;
  fplAsOfGw: number | null;
  fplSpotlight: HomeFplSpotlightPick[];
  modelTeam: FplModelTeamPayload;
}

interface RawFixtureRow {
  id: number;
  matchday: number;
  kickoff: string;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
}

interface RawTeamRow {
  id: number;
  name: string;
  short_name: string | null;
  tla: string | null;
}

interface RawMatchStatsXgRow {
  fixture_id: number;
  team_id: number;
  expected_goals: number | null;
  expected_goals_conceded: number | null;
}

interface RawPredV2Row {
  match_id: number;
  matchday: number;
  model_version: string;
  status: string | null;
  home_score: number | null;
  away_score: number | null;
  prob_home: number;
  prob_draw: number;
  prob_away: number;
  lambda_home: number | null;
  lambda_away: number | null;
  home_form: number | null;
  away_form: number | null;
}

interface RawProfileFormRow {
  team_id: number | null;
  form_score: number | null;
}

function toFinite(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function roundTo(val: number, digits = 2): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function sanitizePlainEnglish(text: string): string {
  return text
    .replace(/\bDixon-Coles\b/gi, 'match model')
    .replace(/\bDefCon\b/gi, 'defensive bonus')
    .replace(/\bCBIT\b|\bCBIRT\b/gi, 'defensive actions')
    .replace(/\bxPts\b/gi, 'projected points')
    .replace(/\bBPS\b/gi, 'bonus potential')
    .replace(/\bEASE\b/g, 'fixture comfort')
    .replace(/\brelegated_replacements\b/gi, 'promoted-club matchups')
    .trim();
}

function deriveFavored(pHome: number, pDraw: number, pAway: number): 'Home' | 'Draw' | 'Away' {
  if (pHome >= pDraw && pHome >= pAway) return 'Home';
  if (pAway >= pDraw && pAway >= pHome) return 'Away';
  return 'Draw';
}

function pickTopForCategory(
  rows: FplRecommendationRow[],
  category: RecommendationCategory
): HomeFplSpotlightPick | null {
  const sorted = rows
    .filter((r) => r.category === category)
    .sort(
      (a, b) =>
        a.rank_in_bucket - b.rank_in_bucket ||
        b.composite_score - a.composite_score ||
        a.fpl_player_id - b.fpl_player_id
    );

  const pick = sorted[0];
  if (!pick) return null;

  return {
    id: pick.id,
    category: pick.category,
    webName: pick.web_name,
    teamId: pick.team_id,
    teamName: pick.team_name,
    teamTla: resolveCanonicalTla({
      id: pick.team_id,
      name: pick.team_name,
      tla: pick.team_tla,
    }),
    position: pick.position,
    priceM: pick.price_m,
    priceTier: pick.price_tier,
    selectedByPercent: pick.selected_by_percent,
    projectedPtsNext5: pick.projected_xpts_next5,
    riskTag: pick.risk_tag ? sanitizePlainEnglish(pick.risk_tag) : null,
    rationale: sanitizePlainEnglish(pick.rationale),
    upcomingFixtures: pick.upcoming_fixtures_json.slice(0, 3).map((fx) => ({
      ...fx,
      opponent_tla: resolveCanonicalTla({
        id: fx.opponent_team_id,
        name: fx.opponent_name,
        tla: fx.opponent_tla,
      }),
    })),
  };
}

export async function getHomeOverviewData(): Promise<HomeOverviewPayload> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  const fallbackModelTeam: FplModelTeamPayload = {
    season: '2026/2027',
    status: 'error',
    activeWeek: null,
    weeks: [],
    picks: [],
    transfers: [],
    errorMessage: 'Supabase environment variables are not configured.',
  };

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      season: '2026/2027',
      upcomingGw: 1,
      bigGame: null,
      predictionsAccuracy: null,
      fplAsOfGw: null,
      fplSpotlight: [],
      modelTeam: fallbackModelTeam,
    };
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    db: { schema: 'public' },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });

  const { currentSeason } = await getSeasonPair(supabase);

  const [fxRes, teamsRes, rawRes, predsRes, profilesRes, fplRecs, modelTeam] = await Promise.all([
    supabase
      .from('fixtures')
      .select('id, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score')
      .eq('season', currentSeason)
      .order('matchday', { ascending: true })
      .order('kickoff', { ascending: true })
      .limit(500),
    supabase.from('teams').select('id, name, short_name, tla').limit(100),
    supabase
      .from('match_raw_stats')
      .select('fixture_id, team_id, expected_goals, expected_goals_conceded')
      .eq('season', currentSeason)
      .limit(1000),
    supabase
      .from('match_predictions_v2')
      .select(
        'match_id, matchday, model_version, status, home_score, away_score, prob_home, prob_draw, prob_away, lambda_home, lambda_away, home_form, away_form'
      )
      .eq('model_version', MODEL_VERSION)
      .order('matchday', { ascending: true })
      .order('utc_date', { ascending: true })
      .limit(500),
    supabase
      .from('team_tactical_profiles_v2')
      .select('team_id, form_score')
      .eq('season', currentSeason)
      .limit(100),
    getFplRecommendationsData(currentSeason),
    getFplModelTeamData(currentSeason),
  ]);

  const fixtures = (fxRes.data || []) as RawFixtureRow[];
  const teams = (teamsRes.data || []) as RawTeamRow[];
  const rawStats = (rawRes.data || []) as RawMatchStatsXgRow[];
  const preds = (predsRes.data || []) as RawPredV2Row[];
  const profileForms = (profilesRes.data || []) as RawProfileFormRow[];

  const profileFormByTeamId = new Map<number, number>();
  profileForms.forEach((pf) => {
    const tid = toFinite(pf.team_id);
    const fs = toFinite(pf.form_score);
    if (tid !== null && fs !== null) {
      profileFormByTeamId.set(tid, fs);
    }
  });

  const teamInfoById = new Map<number, { id: number; name: string; shortName: string; tla: string }>();
  teams.forEach((t) => {
    const id = Number(t.id);
    teamInfoById.set(id, {
      id,
      name: t.name,
      shortName: t.short_name || t.name.replace(/ (FC|AFC)$/, ''),
      tla: resolveCanonicalTla({ id, name: t.name, tla: t.tla }),
    });
  });

  const fixtureById = new Map<number, RawFixtureRow>();
  fixtures.forEach((f) => fixtureById.set(Number(f.id), f));

  const rawByKey = new Map<string, { xg: number | null; xga: number | null }>();
  rawStats.forEach((r) => {
    rawByKey.set(`${Number(r.fixture_id)}_${Number(r.team_id)}`, {
      xg: toFinite(r.expected_goals),
      xga: toFinite(r.expected_goals_conceded),
    });
  });

  // Compute league standings from all FINISHED fixtures
  interface StandingRow {
    id: number;
    shortName: string;
    gp: number;
    pts: number;
    gf: number;
    ga: number;
    gd: number;
    rank: number;
  }

  const standingMap = new Map<number, StandingRow>();
  const ensureStanding = (id: number): StandingRow => {
    const existing = standingMap.get(id);
    if (existing) return existing;
    const info = teamInfoById.get(id);
    const created: StandingRow = {
      id,
      shortName: info?.shortName || `Club ${id}`,
      gp: 0,
      pts: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      rank: 20,
    };
    standingMap.set(id, created);
    return created;
  };

  const finishedByTeamId = new Map<number, Array<{ fx: RawFixtureRow; kickoffMs: number }>>();

  fixtures.forEach((fx) => {
    if (fx.status !== 'FINISHED' || fx.home_score === null || fx.away_score === null) return;
    const hId = Number(fx.home_team_id);
    const aId = Number(fx.away_team_id);
    const hs = Number(fx.home_score);
    const as = Number(fx.away_score);

    const h = ensureStanding(hId);
    const a = ensureStanding(aId);
    h.gp += 1;
    a.gp += 1;
    h.gf += hs;
    h.ga += as;
    h.gd = h.gf - h.ga;
    a.gf += as;
    a.ga += hs;
    a.gd = a.gf - a.ga;

    if (hs > as) {
      h.pts += 3;
    } else if (hs < as) {
      a.pts += 3;
    } else {
      h.pts += 1;
      a.pts += 1;
    }

    const kickoffMs = Date.parse(fx.kickoff);
    if (Number.isFinite(kickoffMs)) {
      const hList = finishedByTeamId.get(hId) || [];
      hList.push({ fx, kickoffMs });
      finishedByTeamId.set(hId, hList);

      const aList = finishedByTeamId.get(aId) || [];
      aList.push({ fx, kickoffMs });
      finishedByTeamId.set(aId, aList);
    }
  });

  finishedByTeamId.forEach((list) => list.sort((a, b) => a.kickoffMs - b.kickoffMs));

  const sortedStandings = Array.from(standingMap.values()).sort(
    (a, b) =>
      b.pts - a.pts ||
      b.gd - a.gd ||
      b.gf - a.gf ||
      a.shortName.localeCompare(b.shortName)
  );
  sortedStandings.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  const availableMatchdays = Array.from(new Set(fixtures.map((f) => Number(f.matchday)))).sort(
    (a, b) => a - b
  );
  const upcomingGw = resolveDefaultMatchday(fixtures, availableMatchdays);

  // Build predictions map and live accuracy stats (exact parity with app/v2/page.tsx)
  const predByMatchId = new Map<number, RawPredV2Row>();
  let evalTotal = 0;
  let evalHits = 0;
  let evalDcHits = 0;

  preds.forEach((p) => {
    const mid = Number(p.match_id);
    predByMatchId.set(mid, p);

    const liveFx = fixtureById.get(mid);
    const status = liveFx ? liveFx.status : p.status;
    const hs = liveFx ? liveFx.home_score : p.home_score;
    const as = liveFx ? liveFx.away_score : p.away_score;

    if (status === 'FINISHED' && hs !== null && as !== null) {
      evalTotal += 1;
      const actual = hs > as ? 'H' : hs === as ? 'D' : 'A';
      const maxP = Math.max(Number(p.prob_home), Number(p.prob_draw), Number(p.prob_away));
      const topPick =
        maxP === Number(p.prob_home) ? 'H' : maxP === Number(p.prob_away) ? 'A' : 'D';

      const isHit = topPick === actual;
      const isDc =
        isHit ||
        (topPick === 'H' && actual === 'D') ||
        (topPick === 'A' && actual === 'D') ||
        (topPick === 'D' && (actual === 'H' || actual === 'A'));

      if (isHit) evalHits += 1;
      if (isDc) evalDcHits += 1;
    }
  });

  const predictionsAccuracy: HomePredictionsAccuracy | null =
    evalTotal > 0
      ? {
          total: evalTotal,
          hits: evalHits,
          hitRate: Math.round((evalHits / evalTotal) * 100),
          doubleChanceHits: evalDcHits,
          dcRate: Math.round((evalDcHits / evalTotal) * 100),
          nextGw: upcomingGw,
        }
      : null;

  // Deterministic Featured "Big Game" from the upcoming GW:
  // 1. Lowest combined current league position (home_rank + away_rank)
  // 2. Tie-breaker 1: lowest min(home_rank, away_rank)
  // 3. Tie-breaker 2: earliest kickoff time
  const upcomingCandidates = fixtures.filter(
    (f) =>
      Number(f.matchday) === upcomingGw &&
      f.status !== 'FINISHED' &&
      f.status !== 'POSTPONED' &&
      f.status !== 'CANCELLED'
  );
  const candidatePool =
    upcomingCandidates.length > 0
      ? upcomingCandidates
      : fixtures.filter((f) => Number(f.matchday) === upcomingGw);

  const rankedCandidates = [...candidatePool].sort((a, b) => {
    const aHomeRank = standingMap.get(Number(a.home_team_id))?.rank ?? 20;
    const aAwayRank = standingMap.get(Number(a.away_team_id))?.rank ?? 20;
    const bHomeRank = standingMap.get(Number(b.home_team_id))?.rank ?? 20;
    const bAwayRank = standingMap.get(Number(b.away_team_id))?.rank ?? 20;

    const sumDiff = aHomeRank + aAwayRank - (bHomeRank + bAwayRank);
    if (sumDiff !== 0) return sumDiff;

    const minDiff = Math.min(aHomeRank, aAwayRank) - Math.min(bHomeRank, bAwayRank);
    if (minDiff !== 0) return minDiff;

    return Date.parse(a.kickoff) - Date.parse(b.kickoff);
  });

  const buildBigGameTeam = (
    teamId: number,
    cutoffMs: number,
    formScore: number | null
  ): HomeBigGameTeam => {
    const info = teamInfoById.get(teamId) || {
      id: teamId,
      name: `Club ${teamId}`,
      shortName: `Club ${teamId}`,
      tla: 'PL',
    };
    const standing = standingMap.get(teamId) || ensureStanding(teamId);
    const history = (finishedByTeamId.get(teamId) || []).filter(
      (item) => !Number.isFinite(cutoffMs) || item.kickoffMs < cutoffMs
    );
    const recent5 = history.slice(-5);

    let last5Gf = 0;
    let last5Ga = 0;
    let xgSum = 0;
    let xgCount = 0;
    let xgaSum = 0;
    let xgaCount = 0;

    const form: HomeFormMatch[] = recent5.map(({ fx }) => {
      const isHome = Number(fx.home_team_id) === teamId;
      const gf = Number(isHome ? fx.home_score : fx.away_score) || 0;
      const ga = Number(isHome ? fx.away_score : fx.home_score) || 0;
      const oppId = Number(isHome ? fx.away_team_id : fx.home_team_id);
      const oppInfo = teamInfoById.get(oppId);

      last5Gf += gf;
      last5Ga += ga;

      const raw = rawByKey.get(`${Number(fx.id)}_${teamId}`);
      if (raw?.xg !== null && raw?.xg !== undefined) {
        xgSum += raw.xg;
        xgCount += 1;
      }
      if (raw?.xga !== null && raw?.xga !== undefined) {
        xgaSum += raw.xga;
        xgaCount += 1;
      }

      const result: 'W' | 'D' | 'L' = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      return {
        fixtureId: Number(fx.id),
        result,
        scoreline: `${gf}–${ga}`,
        opponentTla: oppInfo?.tla || 'PL',
        venue: isHome ? 'H' : 'A',
      };
    });

    return {
      id: teamId,
      name: info.name,
      shortName: info.shortName,
      tla: info.tla,
      rank: standing.rank,
      points: standing.pts,
      goalDiff: standing.gd,
      gamesPlayed: standing.gp,
      form,
      last5GoalsFor: last5Gf,
      last5GoalsAgainst: last5Ga,
      last5AvgXg: xgCount > 0 ? roundTo(xgSum / xgCount, 2) : null,
      last5AvgXga: xgaCount > 0 ? roundTo(xgaSum / xgaCount, 2) : null,
      formScore,
    };
  };

  let bigGame: HomeBigGameData | null = null;
  const headline = rankedCandidates[0];
  if (headline) {
    const cutoffMs = Date.parse(headline.kickoff);
    const pred = predByMatchId.get(Number(headline.id));
    const pHome = pred ? Number(pred.prob_home) : null;
    const pDraw = pred ? Number(pred.prob_draw) : null;
    const pAway = pred ? Number(pred.prob_away) : null;
    const homeTeamId = Number(headline.home_team_id);
    const awayTeamId = Number(headline.away_team_id);
    const homeFormScore = toFinite(pred?.home_form) ?? profileFormByTeamId.get(homeTeamId) ?? null;
    const awayFormScore = toFinite(pred?.away_form) ?? profileFormByTeamId.get(awayTeamId) ?? null;

    bigGame = {
      fixtureId: Number(headline.id),
      matchday: Number(headline.matchday),
      kickoff: headline.kickoff,
      home: buildBigGameTeam(homeTeamId, cutoffMs, homeFormScore),
      away: buildBigGameTeam(awayTeamId, cutoffMs, awayFormScore),
      probHome: pHome,
      probDraw: pDraw,
      probAway: pAway,
      projectedHomeXg: pred ? toFinite(pred.lambda_home) : null,
      projectedAwayXg: pred ? toFinite(pred.lambda_away) : null,
      favored:
        pHome !== null && pDraw !== null && pAway !== null
          ? deriveFavored(pHome, pDraw, pAway)
          : null,
    };
  }

  // Top 3 FPL spotlight picks (1 On the Rise, 1 In Decline, 1 Long Shot)
  const fplSpotlight: HomeFplSpotlightPick[] = [];
  if (fplRecs.status === 'ready') {
    const rise = pickTopForCategory(fplRecs.recommendations, 'rise');
    const decline = pickTopForCategory(fplRecs.recommendations, 'decline');
    const longShot = pickTopForCategory(fplRecs.recommendations, 'long_shot');
    if (rise) fplSpotlight.push(rise);
    if (decline) fplSpotlight.push(decline);
    if (longShot) fplSpotlight.push(longShot);
  }

  return {
    season: currentSeason,
    upcomingGw,
    bigGame,
    predictionsAccuracy,
    fplAsOfGw: fplRecs.asOfGw,
    fplSpotlight,
    modelTeam,
  };
}
