import { createServerSupabaseClient } from '@/lib/supabase/server';
import type {
  TeamTacticalProfileV2,
  V2MatchPrediction,
} from '@/components/models/V2MatchCard';

export const ADMIN_V2_MODEL_VERSION = 'v2.2-dc-free';

/**
 * Reuses the exact column contract from `app/v2/page.tsx` (`V2_PREDICTION_SELECT`),
 * plus `updated_at` as verified in Spec 013 technical notes.
 */
export const V2_PREDICTION_SELECT =
  'id, match_id, season, model_version, home_team_id, away_team_id, home_team, away_team, matchday, utc_date, status, home_score, away_score, prob_home, prob_draw, prob_away, lambda_home, lambda_away, rho_param, tactical_delta, chaos_rating, home_floor, home_ceiling, away_floor, away_ceiling, home_form, away_form, home_rest_days, away_rest_days, home_fatigued, away_fatigued, rest_scope, rest_mod_home_atk, rest_mod_away_atk, home_avail_share, away_avail_share, avail_mod_home_atk, avail_mod_away_atk, clash_chance_delta, clash_finish_delta, clash_territory_delta, clash_discipline_delta, is_cold_start, generated_at, updated_at';

/**
 * Reuses the exact column contract from `app/v2/page.tsx` (`V2_PROFILE_SELECT`).
 */
export const V2_PROFILE_SELECT =
  'team_id, team, season, matches_played, xg_matches_played, csv_matches_played, idx_attacking_threat, idx_finishing_accuracy, idx_territorial_pressure, idx_defensive_solidity, idx_discipline, idx_shot_suppression, idx_territory_resistance, dc_attack, dc_defense, form_score, floor, ceiling, chaos_index, archetype, model_version';

export interface AdminV2PredictionRow extends V2MatchPrediction {
  updated_at?: string | null;
  live_status_source?: 'fixtures' | 'prediction';
}

export interface AdminFixtureOverlayRow {
  id: number;
  season: string;
  matchday: number;
  kickoff: string;
  status: string;
  home_team_id: number;
  away_team_id: number;
  home_score: number | null;
  away_score: number | null;
}

export interface PredictionWorkingsPayload {
  predictions: AdminV2PredictionRow[];
  profilesById: Record<number, TeamTacticalProfileV2>;
  profilesByName: Record<string, TeamTacticalProfileV2>;
  error: string | null;
}

export async function fetchPredictionWorkingsData(): Promise<PredictionWorkingsPayload> {
  const supabase = await createServerSupabaseClient();

  try {
    const [predsRes, fixturesRes, profilesRes] = await Promise.all([
      supabase
        .from('match_predictions_v2')
        .select(V2_PREDICTION_SELECT)
        .eq('model_version', ADMIN_V2_MODEL_VERSION)
        .order('matchday', { ascending: true })
        .order('utc_date', { ascending: true }),
      supabase
        .from('fixtures')
        .select(
          'id, season, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score'
        )
        .order('kickoff', { ascending: true }),
      supabase
        .from('team_tactical_profiles_v2')
        .select(V2_PROFILE_SELECT)
        .eq('model_version', ADMIN_V2_MODEL_VERSION),
    ]);

    if (predsRes.error) {
      return {
        predictions: [],
        profilesById: {},
        profilesByName: {},
        error: `match_predictions_v2 query failed: ${predsRes.error.message}`,
      };
    }

    const rawPredictions = (predsRes.data ?? []) as unknown as AdminV2PredictionRow[];
    const fixtures = (fixturesRes.data ?? []) as unknown as AdminFixtureOverlayRow[];
    const profiles = (profilesRes.data ?? []) as unknown as TeamTacticalProfileV2[];

    const fixtureById = new Map<number, AdminFixtureOverlayRow>();
    fixtures.forEach((f) => {
      fixtureById.set(Number(f.id), f);
    });

    const predictions: AdminV2PredictionRow[] = rawPredictions.map((p) => {
      const liveFixture = fixtureById.get(Number(p.match_id));
      if (!liveFixture) {
        return { ...p, live_status_source: 'prediction' };
      }
      return {
        ...p,
        status: liveFixture.status,
        home_score: liveFixture.home_score,
        away_score: liveFixture.away_score,
        live_status_source: 'fixtures',
      };
    });

    const profilesById: Record<number, TeamTacticalProfileV2> = {};
    const profilesByName: Record<string, TeamTacticalProfileV2> = {};
    profiles.forEach((profile) => {
      if (profile.team_id !== null && profile.team_id !== undefined) {
        profilesById[Number(profile.team_id)] = profile;
      }
      if (profile.team) {
        profilesByName[profile.team.trim().toLowerCase()] = profile;
      }
    });

    const warnings: string[] = [];
    if (fixturesRes.error) {
      warnings.push(`fixtures overlay unavailable: ${fixturesRes.error.message}`);
    }
    if (profilesRes.error) {
      warnings.push(
        `team_tactical_profiles_v2 unavailable: ${profilesRes.error.message}`
      );
    }

    return {
      predictions,
      profilesById,
      profilesByName,
      error: warnings.length > 0 ? warnings.join(' | ') : null,
    };
  } catch (err) {
    return {
      predictions: [],
      profilesById: {},
      profilesByName: {},
      error:
        err instanceof Error
          ? err.message
          : 'Failed to load prediction workings data.',
    };
  }
}
