import { createClient } from '@supabase/supabase-js';
import { FplPosition, safeNum } from './fplRecommendations';

export type ModelTeamWeekStatus = 'upcoming' | 'locked' | 'scored';

export interface FplModelTeamWeek {
  id: string;
  season: string;
  gw: number;
  launch_gw: number;
  status: ModelTeamWeekStatus;
  formation: string;
  squad_cost_m: number;
  bank_m: number;
  free_transfers_before: number;
  transfers_made: number;
  transfer_hit_pts: number;
  free_transfers_after: number;
  projected_xi_pts: number;
  gw_points: number | null;
  gw_gross_points: number | null;
  cumulative_points: number;
  fpl_average_points: number | null;
  cumulative_fpl_average: number;
  captain_player_id: number;
  vice_captain_player_id: number;
  rationale: string;
  model_version: string;
  locked_at: string | null;
  scored_at: string | null;
  updated_at: string;
}

export interface FplModelTeamPick {
  id: string;
  season: string;
  gw: number;
  fpl_player_id: number;
  web_name: string;
  team_id: number;
  team_tla: string;
  team_name: string;
  element_type: number;
  position: FplPosition;
  squad_slot: number;
  is_starter: boolean;
  bench_order: number | null;
  is_captain: boolean;
  is_vice_captain: boolean;
  purchase_price_m: number;
  current_price_m: number;
  selling_price_m: number;
  projected_next_gw_pts: number;
  projected_next5_pts: number;
  next_opponent_tla: string;
  next_is_home: boolean;
  next_fixture_difficulty: number;
  gw_minutes: number | null;
  gw_points: number | null;
  applied_points: number | null;
  auto_subbed_in: boolean;
  auto_subbed_out: boolean;
}

export interface FplModelTeamTransfer {
  id: string;
  season: string;
  gw: number;
  transfer_index: number;
  out_player_id: number;
  out_web_name: string;
  out_team_tla: string;
  out_position: FplPosition;
  out_selling_price_m: number;
  in_player_id: number;
  in_web_name: string;
  in_team_tla: string;
  in_position: FplPosition;
  in_price_m: number;
  projected_gain_5gw: number;
  is_hit: boolean;
  reason: string;
}

export interface FplModelTeamPayload {
  season: string;
  status: 'ready' | 'empty' | 'pending_migration' | 'error';
  activeWeek: FplModelTeamWeek | null;
  weeks: FplModelTeamWeek[];
  picks: FplModelTeamPick[];
  transfers: FplModelTeamTransfer[];
  errorMessage: string | null;
}

const DEFAULT_SEASON = '2026/2027';

function isValidStatus(v: unknown): v is ModelTeamWeekStatus {
  return v === 'upcoming' || v === 'locked' || v === 'scored';
}

function isValidPos(v: unknown): v is FplPosition {
  return v === 'GK' || v === 'DEF' || v === 'MID' || v === 'FWD';
}

function safeNullableInt(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function normalizeWeek(raw: Record<string, unknown>): FplModelTeamWeek | null {
  const gw = Math.round(safeNum(raw.gw, 0));
  if (gw < 1 || !isValidStatus(raw.status)) return null;
  return {
    id: typeof raw.id === 'string' ? raw.id : `${DEFAULT_SEASON}_gw${gw}`,
    season: typeof raw.season === 'string' ? raw.season : DEFAULT_SEASON,
    gw,
    launch_gw: Math.max(1, Math.round(safeNum(raw.launch_gw, gw))),
    status: raw.status,
    formation: typeof raw.formation === 'string' && raw.formation.trim() ? raw.formation.trim() : '3-5-2',
    squad_cost_m: safeNum(raw.squad_cost_m, 100),
    bank_m: Math.max(0, safeNum(raw.bank_m, 0)),
    free_transfers_before: Math.max(0, Math.round(safeNum(raw.free_transfers_before, 0))),
    transfers_made: Math.max(0, Math.round(safeNum(raw.transfers_made, 0))),
    transfer_hit_pts: Math.max(0, Math.round(safeNum(raw.transfer_hit_pts, 0))),
    free_transfers_after: Math.max(0, Math.round(safeNum(raw.free_transfers_after, 0))),
    projected_xi_pts: safeNum(raw.projected_xi_pts, 0),
    gw_points: safeNullableInt(raw.gw_points),
    gw_gross_points: safeNullableInt(raw.gw_gross_points),
    cumulative_points: Math.round(safeNum(raw.cumulative_points, 0)),
    fpl_average_points: safeNullableInt(raw.fpl_average_points),
    cumulative_fpl_average: Math.round(safeNum(raw.cumulative_fpl_average, 0)),
    captain_player_id: Math.round(safeNum(raw.captain_player_id, 0)),
    vice_captain_player_id: Math.round(safeNum(raw.vice_captain_player_id, 0)),
    rationale: typeof raw.rationale === 'string' ? raw.rationale.trim() : '',
    model_version: typeof raw.model_version === 'string' ? raw.model_version : 'splitpitch-xi-v1.0-2627',
    locked_at: typeof raw.locked_at === 'string' ? raw.locked_at : null,
    scored_at: typeof raw.scored_at === 'string' ? raw.scored_at : null,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : '',
  };
}

function normalizePick(raw: Record<string, unknown>): FplModelTeamPick | null {
  const pid = Math.round(safeNum(raw.fpl_player_id, 0));
  if (pid <= 0 || !isValidPos(raw.position)) return null;
  const isStarter = Boolean(raw.is_starter);
  return {
    id: typeof raw.id === 'string' ? raw.id : `${DEFAULT_SEASON}_${pid}`,
    season: typeof raw.season === 'string' ? raw.season : DEFAULT_SEASON,
    gw: Math.max(1, Math.round(safeNum(raw.gw, 1))),
    fpl_player_id: pid,
    web_name: typeof raw.web_name === 'string' && raw.web_name.trim() ? raw.web_name.trim() : `Player ${pid}`,
    team_id: Math.round(safeNum(raw.team_id, 0)),
    team_tla: typeof raw.team_tla === 'string' && raw.team_tla.trim() ? raw.team_tla.trim() : 'PL',
    team_name: typeof raw.team_name === 'string' ? raw.team_name : 'Premier League Club',
    element_type: Math.min(4, Math.max(1, Math.round(safeNum(raw.element_type, 3)))),
    position: raw.position,
    squad_slot: Math.min(15, Math.max(1, Math.round(safeNum(raw.squad_slot, 1)))),
    is_starter: isStarter,
    bench_order: isStarter ? null : Math.min(4, Math.max(1, Math.round(safeNum(raw.bench_order, 1)))),
    is_captain: Boolean(raw.is_captain),
    is_vice_captain: Boolean(raw.is_vice_captain),
    purchase_price_m: safeNum(raw.purchase_price_m, 4.5),
    current_price_m: safeNum(raw.current_price_m, 4.5),
    selling_price_m: safeNum(raw.selling_price_m, 4.5),
    projected_next_gw_pts: safeNum(raw.projected_next_gw_pts, 0),
    projected_next5_pts: safeNum(raw.projected_next5_pts, 0),
    next_opponent_tla:
      typeof raw.next_opponent_tla === 'string' && raw.next_opponent_tla.trim()
        ? raw.next_opponent_tla.trim()
        : 'TBD',
    next_is_home: Boolean(raw.next_is_home),
    next_fixture_difficulty: Math.min(5, Math.max(1, Math.round(safeNum(raw.next_fixture_difficulty, 3)))),
    gw_minutes: safeNullableInt(raw.gw_minutes),
    gw_points: safeNullableInt(raw.gw_points),
    applied_points: safeNullableInt(raw.applied_points),
    auto_subbed_in: Boolean(raw.auto_subbed_in),
    auto_subbed_out: Boolean(raw.auto_subbed_out),
  };
}

function normalizeTransfer(raw: Record<string, unknown>): FplModelTeamTransfer | null {
  const outPos = isValidPos(raw.out_position) ? raw.out_position : null;
  const inPos = isValidPos(raw.in_position) ? raw.in_position : null;
  if (!outPos || !inPos) return null;
  return {
    id: typeof raw.id === 'string' ? raw.id : `${DEFAULT_SEASON}_tx_${safeNum(raw.transfer_index, 1)}`,
    season: typeof raw.season === 'string' ? raw.season : DEFAULT_SEASON,
    gw: Math.max(1, Math.round(safeNum(raw.gw, 1))),
    transfer_index: Math.max(1, Math.round(safeNum(raw.transfer_index, 1))),
    out_player_id: Math.round(safeNum(raw.out_player_id, 0)),
    out_web_name: typeof raw.out_web_name === 'string' ? raw.out_web_name : 'Player',
    out_team_tla: typeof raw.out_team_tla === 'string' ? raw.out_team_tla : 'PL',
    out_position: outPos,
    out_selling_price_m: safeNum(raw.out_selling_price_m, 4.5),
    in_player_id: Math.round(safeNum(raw.in_player_id, 0)),
    in_web_name: typeof raw.in_web_name === 'string' ? raw.in_web_name : 'Player',
    in_team_tla: typeof raw.in_team_tla === 'string' ? raw.in_team_tla : 'PL',
    in_position: inPos,
    in_price_m: safeNum(raw.in_price_m, 4.5),
    projected_gain_5gw: safeNum(raw.projected_gain_5gw, 0),
    is_hit: Boolean(raw.is_hit),
    reason: typeof raw.reason === 'string' ? raw.reason : '',
  };
}

function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code || '';
  const msg = error.message || '';
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function getFplModelTeamData(
  season: string = DEFAULT_SEASON
): Promise<FplModelTeamPayload> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      season,
      status: 'error',
      activeWeek: null,
      weeks: [],
      picks: [],
      transfers: [],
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

    const { data: weeksData, error: weeksErr } = await supabase
      .from('fpl_model_team_weeks')
      .select('*')
      .eq('season', season)
      .order('gw', { ascending: true });

    if (weeksErr) {
      if (isMissingTableError(weeksErr)) {
        return {
          season,
          status: 'pending_migration',
          activeWeek: null,
          weeks: [],
          picks: [],
          transfers: [],
          errorMessage: 'SplitPitch XI tables are awaiting initial schema migration and launch sync.',
        };
      }
      return {
        season,
        status: 'error',
        activeWeek: null,
        weeks: [],
        picks: [],
        transfers: [],
        errorMessage: weeksErr.message || 'Unable to load SplitPitch XI data.',
      };
    }

    const weeks = (Array.isArray(weeksData) ? weeksData : [])
      .map((item) => normalizeWeek(item as Record<string, unknown>))
      .filter((w): w is FplModelTeamWeek => w !== null);

    if (weeks.length === 0) {
      return {
        season,
        status: 'empty',
        activeWeek: null,
        weeks: [],
        picks: [],
        transfers: [],
        errorMessage: null,
      };
    }

    const activeWeek = weeks[weeks.length - 1];

    const [picksRes, txRes] = await Promise.all([
      supabase
        .from('fpl_model_team_picks')
        .select('*')
        .eq('season', season)
        .eq('gw', activeWeek.gw)
        .order('squad_slot', { ascending: true }),
      supabase
        .from('fpl_model_team_transfers')
        .select('*')
        .eq('season', season)
        .eq('gw', activeWeek.gw)
        .order('transfer_index', { ascending: true }),
    ]);

    const picks = (Array.isArray(picksRes.data) ? picksRes.data : [])
      .map((item) => normalizePick(item as Record<string, unknown>))
      .filter((p): p is FplModelTeamPick => p !== null);

    const transfers = (Array.isArray(txRes.data) ? txRes.data : [])
      .map((item) => normalizeTransfer(item as Record<string, unknown>))
      .filter((t): t is FplModelTeamTransfer => t !== null);

    return {
      season,
      status: 'ready',
      activeWeek,
      weeks,
      picks,
      transfers,
      errorMessage: null,
    };
  } catch (err) {
    return {
      season,
      status: 'error',
      activeWeek: null,
      weeks: [],
      picks: [],
      transfers: [],
      errorMessage: err instanceof Error ? err.message : 'Unexpected error loading SplitPitch XI.',
    };
  }
}
