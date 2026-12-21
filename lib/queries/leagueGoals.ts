import { createClient } from '@supabase/supabase-js';
import { getSeasonPair } from '@/services/teamMetricsService';

export interface LeagueGoalsPoint {
  gw: number;
  gwGoals: number;
  gwMatches: number;
  cumGoals: number;
  prevGwGoals: number | null;
  prevGwMatches: number;
  prevCumGoals: number | null;
  paceDiff: number | null;
  gwXg: number | null;
  gwXgMatches: number;
  cumXg: number | null;
  goalsMinusXg: number | null;
}

export interface LeagueGoalsSnapshotPayload {
  status: 'ready' | 'empty' | 'error';
  currentSeason: string;
  previousSeason: string;
  latestGw: number;
  latestGwMatches: number;
  totalGoals: number;
  totalMatches: number;
  goalsPerMatch: number;
  prevTotalGoals: number | null;
  prevTotalMatches: number;
  prevGoalsPerMatch: number | null;
  paceDiff: number | null;
  totalXg: number | null;
  totalMatchesWithXg: number;
  isXgPartial: boolean;
  goalsMinusXg: number | null;
  points: LeagueGoalsPoint[];
  errorMessage: string | null;
}

interface RawFixtureRow {
  id: number;
  matchday: number;
  home_score: number | null;
  away_score: number | null;
  status: string;
}

interface RawXgRow {
  fixture_id: number;
  expected_goals: number | null;
}

function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function roundTo(val: number, digits = 2): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

export async function getLeagueGoalsSnapshot(): Promise<LeagueGoalsSnapshotPayload> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  const fallbackSeasonPair = {
    currentSeason: '2026/2027',
    previousSeason: '2025/2026',
  };

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      status: 'error',
      ...fallbackSeasonPair,
      latestGw: 0,
      latestGwMatches: 0,
      totalGoals: 0,
      totalMatches: 0,
      goalsPerMatch: 0,
      prevTotalGoals: null,
      prevTotalMatches: 0,
      prevGoalsPerMatch: null,
      paceDiff: null,
      totalXg: null,
      totalMatchesWithXg: 0,
      isXgPartial: false,
      goalsMinusXg: null,
      points: [],
      errorMessage: 'Supabase environment variables are not configured.',
    };
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      db: { schema: 'public' },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    });

    const { currentSeason, previousSeason } = await getSeasonPair(supabase);

    const [curRes, prevRes, xgRes] = await Promise.all([
      supabase
        .from('fixtures')
        .select('id, matchday, home_score, away_score, status')
        .eq('season', currentSeason)
        .eq('status', 'FINISHED')
        .order('matchday', { ascending: true })
        .limit(1000),
      supabase
        .from('fixtures')
        .select('id, matchday, home_score, away_score, status')
        .eq('season', previousSeason)
        .eq('status', 'FINISHED')
        .order('matchday', { ascending: true })
        .limit(1000),
      supabase
        .from('match_raw_stats')
        .select('fixture_id, expected_goals')
        .eq('season', currentSeason)
        .limit(1000),
    ]);

    if (curRes.error) {
      throw new Error(curRes.error.message || 'Unable to load current season fixtures.');
    }

    const curFixtures = ((curRes.data || []) as RawFixtureRow[]).filter((fx) => {
      const gw = toFiniteNumber(fx.matchday);
      const hs = toFiniteNumber(fx.home_score);
      const as = toFiniteNumber(fx.away_score);
      return gw !== null && gw >= 1 && hs !== null && as !== null;
    });

    if (curFixtures.length === 0) {
      return {
        status: 'empty',
        currentSeason,
        previousSeason,
        latestGw: 0,
        latestGwMatches: 0,
        totalGoals: 0,
        totalMatches: 0,
        goalsPerMatch: 0,
        prevTotalGoals: null,
        prevTotalMatches: 0,
        prevGoalsPerMatch: null,
        paceDiff: null,
        totalXg: null,
        totalMatchesWithXg: 0,
        isXgPartial: false,
        goalsMinusXg: null,
        points: [],
        errorMessage: null,
      };
    }

    const prevFixtures = ((prevRes.data || []) as RawFixtureRow[]).filter((fx) => {
      const gw = toFiniteNumber(fx.matchday);
      const hs = toFiniteNumber(fx.home_score);
      const as = toFiniteNumber(fx.away_score);
      return gw !== null && gw >= 1 && hs !== null && as !== null;
    });

    // Aggregate xG per finished current-season fixture (summing both clubs' expected_goals)
    const curFixtureIdSet = new Set<number>(curFixtures.map((f) => Number(f.id)));
    const xgByFixtureId = new Map<number, number>();
    const xgCountByFixtureId = new Map<number, number>();

    ((xgRes.data || []) as RawXgRow[]).forEach((row) => {
      const fid = Number(row.fixture_id);
      if (!curFixtureIdSet.has(fid)) return;
      const xg = toFiniteNumber(row.expected_goals);
      if (xg === null) return;
      xgByFixtureId.set(fid, (xgByFixtureId.get(fid) || 0) + xg);
      xgCountByFixtureId.set(fid, (xgCountByFixtureId.get(fid) || 0) + 1);
    });

    const curByGw = new Map<
      number,
      { goals: number; matches: number; xgSum: number; xgMatches: number; goalsInXgMatches: number }
    >();
    let latestGw = 0;

    curFixtures.forEach((fx) => {
      const gw = Math.round(Number(fx.matchday));
      const goals = Math.round(Number(fx.home_score)) + Math.round(Number(fx.away_score));
      const curr = curByGw.get(gw) || {
        goals: 0,
        matches: 0,
        xgSum: 0,
        xgMatches: 0,
        goalsInXgMatches: 0,
      };
      curr.goals += goals;
      curr.matches += 1;

      const fxXg = xgByFixtureId.get(Number(fx.id));
      const fxXgRows = xgCountByFixtureId.get(Number(fx.id)) || 0;
      if (fxXg !== undefined && fxXgRows >= 2) {
        curr.xgSum += fxXg;
        curr.xgMatches += 1;
        curr.goalsInXgMatches += goals;
      }

      curByGw.set(gw, curr);
      if (gw > latestGw) latestGw = gw;
    });

    const prevByGw = new Map<number, { goals: number; matches: number }>();
    prevFixtures.forEach((fx) => {
      const gw = Math.round(Number(fx.matchday));
      if (gw > latestGw) return;
      const goals = Math.round(Number(fx.home_score)) + Math.round(Number(fx.away_score));
      const curr = prevByGw.get(gw) || { goals: 0, matches: 0 };
      curr.goals += goals;
      curr.matches += 1;
      prevByGw.set(gw, curr);
    });

    const hasPrevSeasonData = prevByGw.size > 0;
    let cumGoals = 0;
    let totalMatches = 0;
    let prevCumGoals = 0;
    let prevTotalMatches = 0;
    let cumXg = 0;
    let cumXgMatches = 0;
    let cumGoalsInXgMatches = 0;
    let hasAnyXg = false;

    const points: LeagueGoalsPoint[] = [];

    for (let gw = 1; gw <= latestGw; gw += 1) {
      const cur = curByGw.get(gw) || {
        goals: 0,
        matches: 0,
        xgSum: 0,
        xgMatches: 0,
        goalsInXgMatches: 0,
      };
      cumGoals += cur.goals;
      totalMatches += cur.matches;

      const prev = prevByGw.get(gw) || { goals: 0, matches: 0 };
      if (hasPrevSeasonData) {
        prevCumGoals += prev.goals;
        prevTotalMatches += prev.matches;
      }

      if (cur.xgMatches > 0) {
        cumXg += cur.xgSum;
        cumXgMatches += cur.xgMatches;
        cumGoalsInXgMatches += cur.goalsInXgMatches;
        hasAnyXg = true;
      }

      const pointCumXg = cur.xgMatches > 0 ? roundTo(cumXg, 1) : null;
      const pointGoalsMinusXg =
        cur.xgMatches > 0 ? roundTo(cumGoalsInXgMatches - cumXg, 1) : null;

      points.push({
        gw,
        gwGoals: cur.goals,
        gwMatches: cur.matches,
        cumGoals,
        prevGwGoals: hasPrevSeasonData ? prev.goals : null,
        prevGwMatches: prev.matches,
        prevCumGoals: hasPrevSeasonData ? prevCumGoals : null,
        paceDiff: hasPrevSeasonData ? cumGoals - prevCumGoals : null,
        gwXg: cur.xgMatches > 0 ? roundTo(cur.xgSum, 1) : null,
        gwXgMatches: cur.xgMatches,
        cumXg: pointCumXg,
        goalsMinusXg: pointGoalsMinusXg,
      });
    }

    const latestEntry = curByGw.get(latestGw);
    const totalXg = hasAnyXg ? roundTo(cumXg, 1) : null;
    const goalsMinusXg = hasAnyXg ? roundTo(cumGoalsInXgMatches - cumXg, 1) : null;

    return {
      status: 'ready',
      currentSeason,
      previousSeason,
      latestGw,
      latestGwMatches: latestEntry?.matches ?? 0,
      totalGoals: cumGoals,
      totalMatches,
      goalsPerMatch: totalMatches > 0 ? roundTo(cumGoals / totalMatches, 2) : 0,
      prevTotalGoals: hasPrevSeasonData ? prevCumGoals : null,
      prevTotalMatches,
      prevGoalsPerMatch:
        hasPrevSeasonData && prevTotalMatches > 0 ? roundTo(prevCumGoals / prevTotalMatches, 2) : null,
      paceDiff: hasPrevSeasonData ? cumGoals - prevCumGoals : null,
      totalXg,
      totalMatchesWithXg: cumXgMatches,
      isXgPartial: hasAnyXg && cumXgMatches < totalMatches,
      goalsMinusXg,
      points,
      errorMessage: null,
    };
  } catch (err) {
    return {
      status: 'error',
      ...fallbackSeasonPair,
      latestGw: 0,
      latestGwMatches: 0,
      totalGoals: 0,
      totalMatches: 0,
      goalsPerMatch: 0,
      prevTotalGoals: null,
      prevTotalMatches: 0,
      prevGoalsPerMatch: null,
      paceDiff: null,
      totalXg: null,
      totalMatchesWithXg: 0,
      isXgPartial: false,
      goalsMinusXg: null,
      points: [],
      errorMessage: err instanceof Error ? err.message : 'Unable to load league goals snapshot.',
    };
  }
}
