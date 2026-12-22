import { createClient } from '@supabase/supabase-js';
import { getSeasonPair } from '@/services/teamMetricsService';

export interface LeagueShotQualityPoint {
  gw: number;
  cumXg: number;
  cumShots: number;
  cumMatches: number;
  avgChanceXg: number;
  shotsPerMatch: number;
  gwAvgChanceXg: number | null;
  prevCumXg: number | null;
  prevCumShots: number | null;
  prevCumMatches: number;
  prevAvgChanceXg: number | null;
  prevShotsPerMatch: number | null;
  prevGwAvgChanceXg: number | null;
}

export interface LeagueShotQualityPayload {
  status: 'ready' | 'empty' | 'error';
  currentSeason: string;
  previousSeason: string;
  latestGw: number;
  totalMatches: number;
  prevTotalMatches: number;
  currentAvgChanceXg: number;
  previousAvgChanceXg: number | null;
  chanceXgDiff: number | null;
  chanceXgPctDiff: number | null;
  currentShotsPerMatch: number;
  previousShotsPerMatch: number | null;
  shotsPerMatchDiff: number | null;
  hasPreviousSeasonCoverage: boolean;
  previousSeasonSource: 'public' | 'dev' | 'none';
  yDomainMin: number;
  yDomainMax: number;
  points: LeagueShotQualityPoint[];
  errorMessage: string | null;
}

interface RawFixtureBasicRow {
  id: number;
  matchday: number;
  home_team_id: number;
  away_team_id: number;
}

interface RawTeamBasicRow {
  id: number;
  name: string;
}

interface RawPublicStatRow {
  fixture_id: number;
  team_id: number;
  expected_goals: number | null;
  shots_total: number | null;
}

interface RawDevStatRow {
  fixture_id: number;
  team_name: string | null;
  opponent_name: string | null;
  is_home: boolean | null;
  expected_goals: number | null;
  shots_total: number | null;
}

function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function roundTo(val: number, digits = 3): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function canonicalClubKey(name: string | null | undefined): string {
  const cleaned = (name || '')
    .toLowerCase()
    .trim()
    .replace(/\bfc\b|\bafc\b/g, '')
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.includes('brighton')) return 'brighton';
  if (cleaned.includes('wolverhampton') || cleaned.includes('wolves')) return 'wolves';
  if (cleaned.includes('tottenham') || cleaned.includes('spurs')) return 'tottenham';
  if (cleaned.includes('manchester city') || cleaned === 'man city') return 'man city';
  if (cleaned.includes('manchester united') || cleaned === 'man utd' || cleaned === 'man united') {
    return 'man united';
  }
  if (cleaned.includes('nottingham')) return 'nottingham forest';
  if (cleaned.includes('west ham')) return 'west ham';
  if (cleaned.includes('newcastle')) return 'newcastle';
  if (cleaned.includes('bournemouth')) return 'bournemouth';
  if (cleaned.includes('leeds')) return 'leeds';
  if (cleaned.includes('leicester')) return 'leicester';
  if (cleaned.includes('ipswich')) return 'ipswich';
  if (cleaned.includes('southampton')) return 'southampton';
  if (cleaned.includes('crystal palace')) return 'crystal palace';
  if (cleaned.includes('aston villa')) return 'aston villa';
  if (cleaned.includes('coventry')) return 'coventry';
  if (cleaned.includes('sunderland')) return 'sunderland';
  if (cleaned.includes('burnley')) return 'burnley';
  if (cleaned.includes('hull')) return 'hull';
  return cleaned;
}

function buildZoomedDomain(values: number[]): { min: number; max: number } {
  const finite = values.filter((v) => Number.isFinite(v) && v > 0);
  if (finite.length === 0) return { min: 0.08, max: 0.14 };

  const rawMin = Math.min(...finite);
  const rawMax = Math.max(...finite);
  const minVal = Math.max(0.05, Math.floor((rawMin - 0.005) / 0.005) * 0.005);
  const maxVal = Math.max(minVal + 0.015, Math.ceil((rawMax + 0.005) / 0.005) * 0.005);
  return { min: roundTo(minVal, 3), max: roundTo(maxVal, 3) };
}

function makeEmptyPayload(
  status: 'empty' | 'error',
  errorMessage: string | null,
  currentSeason = '2026/2027',
  previousSeason = '2025/2026'
): LeagueShotQualityPayload {
  return {
    status,
    currentSeason,
    previousSeason,
    latestGw: 0,
    totalMatches: 0,
    prevTotalMatches: 0,
    currentAvgChanceXg: 0,
    previousAvgChanceXg: null,
    chanceXgDiff: null,
    chanceXgPctDiff: null,
    currentShotsPerMatch: 0,
    previousShotsPerMatch: null,
    shotsPerMatchDiff: null,
    hasPreviousSeasonCoverage: false,
    previousSeasonSource: 'none',
    yDomainMin: 0.08,
    yDomainMax: 0.14,
    points: [],
    errorMessage,
  };
}

export async function getLeagueShotQualitySnapshot(): Promise<LeagueShotQualityPayload> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return makeEmptyPayload('error', 'Supabase environment variables are not configured.');
  }

  try {
    const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' });

    const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
      db: { schema: 'public' },
      global: { fetch: noStoreFetch },
    });

    const supabaseDev = createClient(supabaseUrl, supabaseAnonKey, {
      db: { schema: 'dev' },
      global: { fetch: noStoreFetch },
    });

    const { currentSeason, previousSeason } = await getSeasonPair(supabasePublic);

    const [curFxRes, prevFxRes, teamsRes, curStatsRes, prevPubStatsRes] = await Promise.all([
      supabasePublic
        .from('fixtures')
        .select('id, matchday, home_team_id, away_team_id')
        .eq('season', currentSeason)
        .eq('status', 'FINISHED')
        .order('matchday', { ascending: true })
        .limit(500),
      supabasePublic
        .from('fixtures')
        .select('id, matchday, home_team_id, away_team_id')
        .eq('season', previousSeason)
        .eq('status', 'FINISHED')
        .order('matchday', { ascending: true })
        .limit(500),
      supabasePublic.from('teams').select('id, name').limit(100),
      supabasePublic
        .from('match_raw_stats')
        .select('fixture_id, team_id, expected_goals, shots_total')
        .eq('season', currentSeason)
        .limit(1000),
      supabasePublic
        .from('match_raw_stats')
        .select('fixture_id, expected_goals, shots_total')
        .eq('season', previousSeason)
        .limit(1000),
    ]);

    if (curFxRes.error) {
      throw new Error(curFxRes.error.message || 'Unable to load current season fixtures.');
    }

    const curFixtures = (curFxRes.data || []) as RawFixtureBasicRow[];
    const curStats = (curStatsRes.data || []) as RawPublicStatRow[];
    if (curFixtures.length === 0 || curStats.length === 0) {
      return makeEmptyPayload('empty', null, currentSeason, previousSeason);
    }

    const curGwByFixtureId = new Map<number, number>();
    curFixtures.forEach((f) => {
      const fid = toFiniteNumber(f.id);
      const gw = toFiniteNumber(f.matchday);
      if (fid !== null && gw !== null && gw >= 1) {
        curGwByFixtureId.set(fid, Math.round(gw));
      }
    });

    // Group current-season stats by fixture_id to require both clubs' shot & xG totals
    const curByFixture = new Map<number, { xg: number; shots: number; rows: number }>();
    curStats.forEach((row) => {
      const fid = toFiniteNumber(row.fixture_id);
      const xg = toFiniteNumber(row.expected_goals);
      const shots = toFiniteNumber(row.shots_total);
      if (fid === null || xg === null || shots === null || !curGwByFixtureId.has(fid)) return;

      const entry = curByFixture.get(fid) || { xg: 0, shots: 0, rows: 0 };
      entry.xg += xg;
      entry.shots += shots;
      entry.rows += 1;
      curByFixture.set(fid, entry);
    });

    const curByGw = new Map<number, { xg: number; shots: number; matches: number }>();
    let latestGw = 0;

    curByFixture.forEach((entry, fid) => {
      if (entry.rows < 2 || entry.shots <= 0) return;
      const gw = curGwByFixtureId.get(fid)!;
      const bucket = curByGw.get(gw) || { xg: 0, shots: 0, matches: 0 };
      bucket.xg += entry.xg;
      bucket.shots += entry.shots;
      bucket.matches += 1;
      curByGw.set(gw, bucket);
      if (gw > latestGw) latestGw = gw;
    });

    if (latestGw === 0) {
      return makeEmptyPayload('empty', null, currentSeason, previousSeason);
    }

    // Build previous-season fixture lookup maps (by id and by canonical home|away name pair)
    const teamCanonById = new Map<number, string>();
    ((teamsRes.data || []) as RawTeamBasicRow[]).forEach((t) => {
      teamCanonById.set(Number(t.id), canonicalClubKey(t.name));
    });

    const prevFixtures = (prevFxRes.data || []) as RawFixtureBasicRow[];
    const prevGwByFixtureId = new Map<number, number>();
    const prevGwByPairKey = new Map<string, number>();

    prevFixtures.forEach((f) => {
      const fid = toFiniteNumber(f.id);
      const gw = toFiniteNumber(f.matchday);
      if (fid === null || gw === null || gw < 1) return;
      const roundedGw = Math.round(gw);
      prevGwByFixtureId.set(fid, roundedGw);

      const hName = teamCanonById.get(Number(f.home_team_id));
      const aName = teamCanonById.get(Number(f.away_team_id));
      if (hName && aName) {
        prevGwByPairKey.set(`${hName}|${aName}`, roundedGw);
      }
    });

    // Previous season stats: prefer public.match_raw_stats; fall back to dev.match_raw_stats
    const prevByGw = new Map<number, { xg: number; shots: number; matches: number }>();
    let previousSeasonSource: 'public' | 'dev' | 'none' = 'none';

    const prevPubStats = (prevPubStatsRes.data || []) as Array<{
      fixture_id: number;
      expected_goals: number | null;
      shots_total: number | null;
    }>;

    if (prevPubStats.length > 0) {
      const grouped = new Map<number, { xg: number; shots: number; rows: number }>();
      prevPubStats.forEach((r) => {
        const fid = toFiniteNumber(r.fixture_id);
        const xg = toFiniteNumber(r.expected_goals);
        const shots = toFiniteNumber(r.shots_total);
        if (fid === null || xg === null || shots === null || !prevGwByFixtureId.has(fid)) return;
        const entry = grouped.get(fid) || { xg: 0, shots: 0, rows: 0 };
        entry.xg += xg;
        entry.shots += shots;
        entry.rows += 1;
        grouped.set(fid, entry);
      });
      grouped.forEach((entry, fid) => {
        if (entry.rows < 2 || entry.shots <= 0) return;
        const gw = prevGwByFixtureId.get(fid)!;
        if (gw > latestGw) return;
        const bucket = prevByGw.get(gw) || { xg: 0, shots: 0, matches: 0 };
        bucket.xg += entry.xg;
        bucket.shots += entry.shots;
        bucket.matches += 1;
        prevByGw.set(gw, bucket);
      });
      if (prevByGw.size > 0) previousSeasonSource = 'public';
    } else {
      const devRes = await supabaseDev
        .from('match_raw_stats')
        .select('fixture_id, team_name, opponent_name, is_home, expected_goals, shots_total')
        .eq('season', previousSeason)
        .limit(1000);

      if (!devRes.error && Array.isArray(devRes.data) && devRes.data.length > 0) {
        const grouped = new Map<
          number,
          { xg: number; shots: number; rows: number; home: string | null; away: string | null }
        >();

        (devRes.data as RawDevStatRow[]).forEach((r) => {
          const fid = toFiniteNumber(r.fixture_id);
          const xg = toFiniteNumber(r.expected_goals);
          const shots = toFiniteNumber(r.shots_total);
          if (fid === null || xg === null || shots === null) return;

          const entry = grouped.get(fid) || {
            xg: 0,
            shots: 0,
            rows: 0,
            home: null,
            away: null,
          };
          entry.xg += xg;
          entry.shots += shots;
          entry.rows += 1;
          if (r.is_home) {
            entry.home = canonicalClubKey(r.team_name);
            entry.away = canonicalClubKey(r.opponent_name);
          }
          grouped.set(fid, entry);
        });

        grouped.forEach((entry, fid) => {
          if (entry.rows < 2 || entry.shots <= 0) return;
          const gw =
            prevGwByFixtureId.get(fid) ??
            (entry.home && entry.away
              ? prevGwByPairKey.get(`${entry.home}|${entry.away}`)
              : undefined);
          if (!gw || gw > latestGw) return;
          const bucket = prevByGw.get(gw) || { xg: 0, shots: 0, matches: 0 };
          bucket.xg += entry.xg;
          bucket.shots += entry.shots;
          bucket.matches += 1;
          prevByGw.set(gw, bucket);
        });

        if (prevByGw.size > 0) previousSeasonSource = 'dev';
      }
    }

    const hasPreviousSeasonCoverage = prevByGw.size > 0;

    let cumXg = 0;
    let cumShots = 0;
    let cumMatches = 0;
    let prevCumXg = 0;
    let prevCumShots = 0;
    let prevCumMatches = 0;

    const points: LeagueShotQualityPoint[] = [];
    const plottedValues: number[] = [];

    for (let gw = 1; gw <= latestGw; gw += 1) {
      const cur = curByGw.get(gw);
      if (cur) {
        cumXg += cur.xg;
        cumShots += cur.shots;
        cumMatches += cur.matches;
      }

      const prev = prevByGw.get(gw);
      if (prev) {
        prevCumXg += prev.xg;
        prevCumShots += prev.shots;
        prevCumMatches += prev.matches;
      }

      const avgChanceXg = cumShots > 0 ? roundTo(cumXg / cumShots, 4) : 0;
      const shotsPerMatch = cumMatches > 0 ? roundTo(cumShots / cumMatches, 2) : 0;
      const gwAvgChanceXg = cur && cur.shots > 0 ? roundTo(cur.xg / cur.shots, 4) : null;

      const prevAvgChanceXg =
        hasPreviousSeasonCoverage && prevCumShots > 0
          ? roundTo(prevCumXg / prevCumShots, 4)
          : null;
      const prevShotsPerMatch =
        hasPreviousSeasonCoverage && prevCumMatches > 0
          ? roundTo(prevCumShots / prevCumMatches, 2)
          : null;
      const prevGwAvgChanceXg =
        hasPreviousSeasonCoverage && prev && prev.shots > 0
          ? roundTo(prev.xg / prev.shots, 4)
          : null;

      if (cumShots > 0) plottedValues.push(avgChanceXg);
      if (prevAvgChanceXg !== null) plottedValues.push(prevAvgChanceXg);

      points.push({
        gw,
        cumXg: roundTo(cumXg, 2),
        cumShots,
        cumMatches,
        avgChanceXg,
        shotsPerMatch,
        gwAvgChanceXg,
        prevCumXg: hasPreviousSeasonCoverage ? roundTo(prevCumXg, 2) : null,
        prevCumShots: hasPreviousSeasonCoverage ? prevCumShots : null,
        prevCumMatches,
        prevAvgChanceXg,
        prevShotsPerMatch,
        prevGwAvgChanceXg,
      });
    }

    const currentAvgChanceXg = cumShots > 0 ? roundTo(cumXg / cumShots, 3) : 0;
    const previousAvgChanceXg =
      hasPreviousSeasonCoverage && prevCumShots > 0
        ? roundTo(prevCumXg / prevCumShots, 3)
        : null;
    const chanceXgDiff =
      previousAvgChanceXg !== null ? roundTo(currentAvgChanceXg - previousAvgChanceXg, 3) : null;
    const chanceXgPctDiff =
      previousAvgChanceXg !== null && previousAvgChanceXg > 0
        ? roundTo(((currentAvgChanceXg - previousAvgChanceXg) / previousAvgChanceXg) * 100, 1)
        : null;

    const currentShotsPerMatch = cumMatches > 0 ? roundTo(cumShots / cumMatches, 1) : 0;
    const previousShotsPerMatch =
      hasPreviousSeasonCoverage && prevCumMatches > 0
        ? roundTo(prevCumShots / prevCumMatches, 1)
        : null;
    const shotsPerMatchDiff =
      previousShotsPerMatch !== null
        ? roundTo(currentShotsPerMatch - previousShotsPerMatch, 1)
        : null;

    const { min: yDomainMin, max: yDomainMax } = buildZoomedDomain(plottedValues);

    return {
      status: 'ready',
      currentSeason,
      previousSeason,
      latestGw,
      totalMatches: cumMatches,
      prevTotalMatches: prevCumMatches,
      currentAvgChanceXg,
      previousAvgChanceXg,
      chanceXgDiff,
      chanceXgPctDiff,
      currentShotsPerMatch,
      previousShotsPerMatch,
      shotsPerMatchDiff,
      hasPreviousSeasonCoverage,
      previousSeasonSource,
      yDomainMin,
      yDomainMax,
      points,
      errorMessage: null,
    };
  } catch (err) {
    return makeEmptyPayload(
      'error',
      err instanceof Error ? err.message : 'Unable to load league shot quality data.'
    );
  }
}
