import { createClient } from '@supabase/supabase-js';

export type RecommendationCategory = 'rise' | 'decline' | 'long_shot';
export type PriceTier = 'cheap' | 'mid' | 'expensive';
export type FplPosition = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface UpcomingFixtureChip {
  gw: number;
  opponent_team_id?: number;
  opponent_tla: string;
  opponent_name: string;
  is_home: boolean;
  team_xg: number;
  opp_xg: number;
  cs_prob: number;
  difficulty: number;
}

export interface FplRecommendationRow {
  id: string;
  season: string;
  as_of_gw: number;
  fpl_player_id: number;
  web_name: string;
  full_name: string;
  team_id: number;
  team_tla: string;
  team_name: string;
  element_type: number;
  position: FplPosition;
  price_m: number;
  price_tier: PriceTier;
  selected_by_percent: number;
  status: string;
  chance_of_playing_next_round: number | null;
  news: string;
  category: RecommendationCategory;
  rank_in_bucket: number;
  composite_score: number;
  projected_xpts_next5: number;
  rolling_xgi_p90: number;
  baseline_xgi_p90: number;
  xgi_trend_delta: number;
  rolling_minutes_avg: number;
  rolling_starts_5: number;
  rolling_defcon_hit_rate: number;
  rolling_bps_avg: number;
  goals_minus_xg: number;
  fixture_ease_score: number;
  upcoming_fixtures_json: UpcomingFixtureChip[];
  risk_tag: string | null;
  rationale: string;
  model_version: string;
  generated_at: string;
  total_points: number;
  saves_per_gw: number | null;
}

export interface FplRecommendationsPayload {
  season: string;
  status: 'ready' | 'empty' | 'pending_migration' | 'error';
  asOfGw: number | null;
  generatedAt: string | null;
  modelVersion: string | null;
  recommendations: FplRecommendationRow[];
  errorMessage: string | null;
}

export const PRICE_TIER_LABELS: Record<PriceTier, string> = {
  cheap: 'Budget',
  mid: 'Mid-Price',
  expensive: 'Premium',
};

export function formatDefBonusFraction(hitRate: number): string {
  const safeRate = Number.isFinite(hitRate) ? Math.min(1, Math.max(0, hitRate)) : 0;
  return `${Math.round(safeRate * 5)}/5`;
}

export const POSITION_PRICE_BANDS: Record<
  FplPosition,
  { cheap: string; mid: string; expensive: string }
> = {
  GK: { cheap: '≤ £4.6m', mid: '£4.7–£5.1m', expensive: '≥ £5.2m' },
  DEF: { cheap: '≤ £4.6m', mid: '£4.7–£5.5m', expensive: '≥ £5.6m' },
  MID: { cheap: '≤ £5.6m', mid: '£5.7–£7.4m', expensive: '≥ £7.5m' },
  FWD: { cheap: '≤ £5.9m', mid: '£6.0–£7.5m', expensive: '≥ £7.6m' },
};

const DEFAULT_SEASON = '2026/2027';

export function safeNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function safeFixed(value: unknown, digits = 1, fallback = '0.0'): string {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : fallback;
}

function normalizeFixtures(raw: unknown): UpcomingFixtureChip[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((fx) => ({
      gw: Math.max(1, Math.round(safeNum(fx.gw, 1))),
      opponent_team_id:
        fx.opponent_team_id !== undefined ? Math.round(safeNum(fx.opponent_team_id)) : undefined,
      opponent_tla: typeof fx.opponent_tla === 'string' && fx.opponent_tla.trim() ? fx.opponent_tla.trim() : 'TBD',
      opponent_name: typeof fx.opponent_name === 'string' && fx.opponent_name.trim() ? fx.opponent_name.trim() : 'Opponent',
      is_home: Boolean(fx.is_home),
      team_xg: safeNum(fx.team_xg, 1.2),
      opp_xg: safeNum(fx.opp_xg, 1.2),
      cs_prob: safeNum(fx.cs_prob, 0.25),
      difficulty: Math.min(5, Math.max(1, Math.round(safeNum(fx.difficulty, 3)))),
    }));
}

function isValidCategory(v: unknown): v is RecommendationCategory {
  return v === 'rise' || v === 'decline' || v === 'long_shot';
}

function isValidTier(v: unknown): v is PriceTier {
  return v === 'cheap' || v === 'mid' || v === 'expensive';
}

function isValidPos(v: unknown): v is FplPosition {
  return v === 'GK' || v === 'DEF' || v === 'MID' || v === 'FWD';
}

function normalizeRow(raw: Record<string, unknown>): FplRecommendationRow | null {
  if (!isValidCategory(raw.category) || !isValidTier(raw.price_tier) || !isValidPos(raw.position)) {
    return null;
  }
  const fplPlayerId = Math.round(safeNum(raw.fpl_player_id, 0));
  if (fplPlayerId <= 0) return null;

  return {
    id: typeof raw.id === 'string' ? raw.id : `${DEFAULT_SEASON}_${raw.category}_${fplPlayerId}`,
    season: typeof raw.season === 'string' ? raw.season : DEFAULT_SEASON,
    as_of_gw: Math.max(1, Math.round(safeNum(raw.as_of_gw, 1))),
    fpl_player_id: fplPlayerId,
    web_name: typeof raw.web_name === 'string' && raw.web_name.trim() ? raw.web_name.trim() : `Player ${fplPlayerId}`,
    full_name: typeof raw.full_name === 'string' && raw.full_name.trim() ? raw.full_name.trim() : (typeof raw.web_name === 'string' ? raw.web_name : `Player ${fplPlayerId}`),
    team_id: Math.round(safeNum(raw.team_id, 0)),
    team_tla: typeof raw.team_tla === 'string' && raw.team_tla.trim() ? raw.team_tla.trim() : 'PL',
    team_name: typeof raw.team_name === 'string' && raw.team_name.trim() ? raw.team_name.trim() : 'Premier League Club',
    element_type: Math.min(4, Math.max(1, Math.round(safeNum(raw.element_type, 3)))),
    position: raw.position,
    price_m: safeNum(raw.price_m, 4.5),
    price_tier: raw.price_tier,
    selected_by_percent: safeNum(raw.selected_by_percent, 0),
    status: typeof raw.status === 'string' && raw.status.trim() ? raw.status.trim() : 'a',
    chance_of_playing_next_round:
      raw.chance_of_playing_next_round === null || raw.chance_of_playing_next_round === undefined
        ? null
        : Math.min(100, Math.max(0, Math.round(safeNum(raw.chance_of_playing_next_round, 100)))),
    news: typeof raw.news === 'string' ? raw.news.trim() : '',
    category: raw.category,
    rank_in_bucket: Math.max(1, Math.round(safeNum(raw.rank_in_bucket, 1))),
    composite_score: safeNum(raw.composite_score, 0),
    projected_xpts_next5: safeNum(raw.projected_xpts_next5, 0),
    rolling_xgi_p90: safeNum(raw.rolling_xgi_p90, 0),
    baseline_xgi_p90: safeNum(raw.baseline_xgi_p90, 0),
    xgi_trend_delta: safeNum(raw.xgi_trend_delta, 0),
    rolling_minutes_avg: safeNum(raw.rolling_minutes_avg, 0),
    rolling_starts_5: Math.max(0, Math.round(safeNum(raw.rolling_starts_5, 0))),
    rolling_defcon_hit_rate: Math.min(1, Math.max(0, safeNum(raw.rolling_defcon_hit_rate, 0))),
    rolling_bps_avg: safeNum(raw.rolling_bps_avg, 0),
    goals_minus_xg: safeNum(raw.goals_minus_xg, 0),
    fixture_ease_score: Math.min(100, Math.max(0, safeNum(raw.fixture_ease_score, 50))),
    upcoming_fixtures_json: normalizeFixtures(raw.upcoming_fixtures_json),
    risk_tag: typeof raw.risk_tag === 'string' && raw.risk_tag.trim() ? raw.risk_tag.trim() : null,
    rationale: typeof raw.rationale === 'string' && raw.rationale.trim() ? raw.rationale.trim() : 'Selected based on recent form, minutes, and upcoming match difficulty.',
    model_version: typeof raw.model_version === 'string' ? raw.model_version : 'fpl-rec-v1.0-2627',
    generated_at: typeof raw.generated_at === 'string' ? raw.generated_at : '',
    total_points: Math.round(safeNum(raw.total_points, 0)),
    saves_per_gw: raw.position === 'GK' ? 0 : null,
  };
}

export async function getFplRecommendationsData(
  season: string = DEFAULT_SEASON
): Promise<FplRecommendationsPayload> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      season,
      status: 'error',
      asOfGw: null,
      generatedAt: null,
      modelVersion: null,
      recommendations: [],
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

    const { data, error } = await supabase
      .from('fpl_recommendations')
      .select('*')
      .eq('season', season)
      .order('category', { ascending: true })
      .order('price_tier', { ascending: true })
      .order('rank_in_bucket', { ascending: true });

    if (error) {
      const code = (error as { code?: string }).code || '';
      const msg = error.message || '';
      if (
        code === 'PGRST205' ||
        code === '42P01' ||
        msg.includes('Could not find the table') ||
        msg.includes('does not exist')
      ) {
        return {
          season,
          status: 'pending_migration',
          asOfGw: null,
          generatedAt: null,
          modelVersion: null,
          recommendations: [],
          errorMessage: 'FPL recommendations table is awaiting initial schema migration and backfill.',
        };
      }
      return {
        season,
        status: 'error',
        asOfGw: null,
        generatedAt: null,
        modelVersion: null,
        recommendations: [],
        errorMessage: msg || 'Unable to load FPL recommendations.',
      };
    }

    const rows = (Array.isArray(data) ? data : [])
      .map((item) => normalizeRow(item as Record<string, unknown>))
      .filter((row): row is FplRecommendationRow => row !== null);

    if (rows.length === 0) {
      return {
        season,
        status: 'empty',
        asOfGw: null,
        generatedAt: null,
        modelVersion: null,
        recommendations: [],
        errorMessage: null,
      };
    }

    const asOfGw = Math.max(...rows.map((r) => r.as_of_gw));
    const latestGen = rows
      .map((r) => r.generated_at)
      .filter(Boolean)
      .sort()
      .pop() || null;

    // Enrich with season total_points from fpl_player_snapshots and recent saves/GW for GKs
    const playerIds = rows.map((r) => r.fpl_player_id);
    const gkIds = rows.filter((r) => r.position === 'GK').map((r) => r.fpl_player_id);

    const [snapshotRes, gkLogsRes] = await Promise.all([
      supabase
        .from('fpl_player_snapshots')
        .select('fpl_player_id,total_points,saves,starts,minutes,as_of_gw')
        .eq('season', season)
        .in('fpl_player_id', playerIds),
      gkIds.length > 0
        ? supabase
            .from('fpl_player_gw_logs')
            .select('fpl_player_id,saves,minutes,gw')
            .eq('season', season)
            .in('fpl_player_id', gkIds)
            .gt('gw', asOfGw - 5)
        : Promise.resolve({ data: null, error: null }),
    ]);

    const snapshotByPlayer = new Map<
      number,
      { total_points: number; saves: number; starts: number; as_of_gw: number }
    >();
    if (Array.isArray(snapshotRes.data)) {
      for (const s of snapshotRes.data as Array<Record<string, unknown>>) {
        const pid = Math.round(safeNum(s.fpl_player_id, 0));
        if (pid > 0) {
          snapshotByPlayer.set(pid, {
            total_points: Math.round(safeNum(s.total_points, 0)),
            saves: Math.round(safeNum(s.saves, 0)),
            starts: Math.round(safeNum(s.starts, 0)),
            as_of_gw: Math.max(1, Math.round(safeNum(s.as_of_gw, asOfGw))),
          });
        }
      }
    }

    const gkRecentStats = new Map<number, { saves: number; apps: number }>();
    if (Array.isArray(gkLogsRes.data)) {
      for (const log of gkLogsRes.data as Array<Record<string, unknown>>) {
        const pid = Math.round(safeNum(log.fpl_player_id, 0));
        const mins = Math.round(safeNum(log.minutes, 0));
        if (pid <= 0 || mins <= 0) continue;
        const prev = gkRecentStats.get(pid) ?? { saves: 0, apps: 0 };
        prev.saves += Math.round(safeNum(log.saves, 0));
        prev.apps += 1;
        gkRecentStats.set(pid, prev);
      }
    }

    const enrichedRows: FplRecommendationRow[] = rows.map((row) => {
      const snap = snapshotByPlayer.get(row.fpl_player_id);
      const totalPoints = snap ? snap.total_points : row.total_points;
      let savesPerGw: number | null = null;
      if (row.position === 'GK') {
        const recent = gkRecentStats.get(row.fpl_player_id);
        if (recent && recent.apps > 0) {
          savesPerGw = recent.saves / recent.apps;
        } else if (snap) {
          savesPerGw = snap.saves / Math.max(1, snap.starts || snap.as_of_gw);
        } else {
          savesPerGw = 0;
        }
      }
      return {
        ...row,
        total_points: totalPoints,
        saves_per_gw: savesPerGw,
      };
    });

    return {
      season,
      status: 'ready',
      asOfGw,
      generatedAt: latestGen,
      modelVersion: rows[0]?.model_version || null,
      recommendations: enrichedRows,
      errorMessage: null,
    };
  } catch (err) {
    return {
      season,
      status: 'error',
      asOfGw: null,
      generatedAt: null,
      modelVersion: null,
      recommendations: [],
      errorMessage: err instanceof Error ? err.message : 'Unexpected error loading FPL recommendations.',
    };
  }
}
