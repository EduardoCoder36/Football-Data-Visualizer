-- =============================================================================
-- SplitPitch — Spec 010, Slice 2: Model V2 Profiles & Predictions Migration
-- Status: REVIEWABLE ONLY — DO NOT AUTO-EXECUTE
--
-- Scope:
--   1. Additive columns & bounds checks on public.team_tactical_profiles_v2
--      (5 contract-verified 0-100 pillars, defensive clash counterparts,
--       honest-denominator match counts, real-variance floor/ceiling/chaos,
--       Dixon-Coles latent parameters, verified per-90 rates).
--   2. Additive columns & bounds checks on public.match_predictions_v2
--      (model_version, rest_scope, projected xG lambdas, bounded rest &
--       availability modifiers, 4 honest clash deltas, cold-start flag).
--
-- Guardrails:
--   - Strictly additive & idempotent (safe to run once reviewed).
--   - NO DROP, NO TRUNCATE, NO mutations to existing rows.
--   - Does NOT touch public.teams, public.fixtures, public.team_trajectories,
--     public.all_fixtures_schedule, public.match_raw_stats,
--     public.team_availability_snapshots, public.match_market_odds, or dev.*.
--   - Legacy columns remain nullable so frontend cutover can happen cleanly
--     in Slice 3 without downtime.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Additive updates to public.team_tactical_profiles_v2
-- -----------------------------------------------------------------------------
-- Retired Understat/API-Football columns remain nullable and are no longer
-- populated by compute_tactical_profiles_v2.py (free £0/month contract only).

ALTER TABLE public.team_tactical_profiles_v2
  ADD COLUMN IF NOT EXISTS team_id integer REFERENCES public.teams(id),
  ADD COLUMN IF NOT EXISTS xg_matches_played integer,
  ADD COLUMN IF NOT EXISTS csv_matches_played integer,
  -- 5 contract-verified 0-100 tactical pillars
  ADD COLUMN IF NOT EXISTS idx_attacking_threat numeric(5,2),
  ADD COLUMN IF NOT EXISTS idx_finishing_accuracy numeric(5,2),
  ADD COLUMN IF NOT EXISTS idx_territorial_pressure numeric(5,2),
  ADD COLUMN IF NOT EXISTS idx_defensive_solidity numeric(5,2),
  ADD COLUMN IF NOT EXISTS idx_discipline numeric(5,2),
  -- Defensive clash counterparts for Clashes 2 & 3
  ADD COLUMN IF NOT EXISTS idx_shot_suppression numeric(5,2),
  ADD COLUMN IF NOT EXISTS idx_territory_resistance numeric(5,2),
  -- Core model ratings (Dixon-Coles + form + real-variance floor/ceiling/chaos)
  ADD COLUMN IF NOT EXISTS dc_attack numeric(7,4),
  ADD COLUMN IF NOT EXISTS dc_defense numeric(7,4),
  ADD COLUMN IF NOT EXISTS form_score numeric(5,2),
  ADD COLUMN IF NOT EXISTS floor numeric(5,2),
  ADD COLUMN IF NOT EXISTS ceiling numeric(5,2),
  ADD COLUMN IF NOT EXISTS chaos_index numeric(5,2),
  -- Verified per-90 raw rates (honest denominators: xg_matches_played / csv_matches_played)
  ADD COLUMN IF NOT EXISTS xg_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS xga_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS goals_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS goals_against_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS saves_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS shots_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS sot_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS corners_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS fouls_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS yellows_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS reds_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS opp_shots_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS opp_sot_p90 numeric(6,3),
  ADD COLUMN IF NOT EXISTS opp_corners_p90 numeric(6,3),
  -- Honest archetype tag & provenance
  ADD COLUMN IF NOT EXISTS archetype text,
  ADD COLUMN IF NOT EXISTS model_version text,
  ADD COLUMN IF NOT EXISTS data_as_of timestamptz;

-- Bounds & consistency checks (NULL-safe for legacy rows)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'team_tactical_profiles_v2_pillars_bounds_check'
  ) THEN
    ALTER TABLE public.team_tactical_profiles_v2
      ADD CONSTRAINT team_tactical_profiles_v2_pillars_bounds_check
      CHECK (
        (idx_attacking_threat IS NULL OR (idx_attacking_threat >= 0 AND idx_attacking_threat <= 100))
        AND (idx_finishing_accuracy IS NULL OR (idx_finishing_accuracy >= 0 AND idx_finishing_accuracy <= 100))
        AND (idx_territorial_pressure IS NULL OR (idx_territorial_pressure >= 0 AND idx_territorial_pressure <= 100))
        AND (idx_defensive_solidity IS NULL OR (idx_defensive_solidity >= 0 AND idx_defensive_solidity <= 100))
        AND (idx_shot_suppression IS NULL OR (idx_shot_suppression >= 0 AND idx_shot_suppression <= 100))
        AND (idx_territory_resistance IS NULL OR (idx_territory_resistance >= 0 AND idx_territory_resistance <= 100))
        AND (idx_discipline IS NULL OR (idx_discipline >= 0 AND idx_discipline <= 100))
        AND (form_score IS NULL OR (form_score >= 0 AND form_score <= 100))
        AND (chaos_index IS NULL OR (chaos_index >= 0 AND chaos_index <= 100))
        AND (floor IS NULL OR (floor >= 50 AND floor <= 100))
        AND (ceiling IS NULL OR (ceiling >= 50 AND ceiling <= 100))
        AND (floor IS NULL OR ceiling IS NULL OR floor <= ceiling)
        AND (xg_matches_played IS NULL OR xg_matches_played >= 0)
        AND (csv_matches_played IS NULL OR csv_matches_played >= 0)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_team_tactical_profiles_v2_season_team_id
  ON public.team_tactical_profiles_v2 (season, team_id);

-- -----------------------------------------------------------------------------
-- 2. Additive updates to public.match_predictions_v2
-- -----------------------------------------------------------------------------

ALTER TABLE public.match_predictions_v2
  ADD COLUMN IF NOT EXISTS model_version text,
  ADD COLUMN IF NOT EXISTS season text,
  ADD COLUMN IF NOT EXISTS home_team_id integer REFERENCES public.teams(id),
  ADD COLUMN IF NOT EXISTS away_team_id integer REFERENCES public.teams(id),
  -- Projected expected goals & Dixon-Coles low-score correlation
  ADD COLUMN IF NOT EXISTS lambda_home numeric(6,4),
  ADD COLUMN IF NOT EXISTS lambda_away numeric(6,4),
  ADD COLUMN IF NOT EXISTS rho_param numeric(6,4),
  -- Form diagnostics
  ADD COLUMN IF NOT EXISTS home_form numeric(5,2),
  ADD COLUMN IF NOT EXISTS away_form numeric(5,2),
  -- PL + CL Rest / Fatigue modifier (honest coverage label)
  ADD COLUMN IF NOT EXISTS home_rest_days numeric(5,2),
  ADD COLUMN IF NOT EXISTS away_rest_days numeric(5,2),
  ADD COLUMN IF NOT EXISTS home_fatigued boolean,
  ADD COLUMN IF NOT EXISTS away_fatigued boolean,
  ADD COLUMN IF NOT EXISTS rest_scope text,
  ADD COLUMN IF NOT EXISTS rest_mod_home_atk numeric(6,4),
  ADD COLUMN IF NOT EXISTS rest_mod_away_atk numeric(6,4),
  -- Squad availability modifier (team_availability_snapshots)
  ADD COLUMN IF NOT EXISTS home_avail_share numeric(5,4),
  ADD COLUMN IF NOT EXISTS away_avail_share numeric(5,4),
  ADD COLUMN IF NOT EXISTS avail_mod_home_atk numeric(6,4),
  ADD COLUMN IF NOT EXISTS avail_mod_away_atk numeric(6,4),
  -- 4 honest directional tactical clash deltas (positive favors Home)
  ADD COLUMN IF NOT EXISTS clash_chance_delta numeric(6,2),
  ADD COLUMN IF NOT EXISTS clash_finish_delta numeric(6,2),
  ADD COLUMN IF NOT EXISTS clash_territory_delta numeric(6,2),
  ADD COLUMN IF NOT EXISTS clash_discipline_delta numeric(6,2),
  -- Transparency flags & timestamp
  ADD COLUMN IF NOT EXISTS is_cold_start boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS generated_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'match_predictions_v2_rest_scope_check'
  ) THEN
    ALTER TABLE public.match_predictions_v2
      ADD CONSTRAINT match_predictions_v2_rest_scope_check
      CHECK (rest_scope IS NULL OR rest_scope IN ('PL_CL', 'PL_ONLY'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'match_predictions_v2_output_bounds_check'
  ) THEN
    ALTER TABLE public.match_predictions_v2
      ADD CONSTRAINT match_predictions_v2_output_bounds_check
      CHECK (
        (prob_home IS NULL OR (prob_home >= 0 AND prob_home <= 1))
        AND (prob_draw IS NULL OR (prob_draw >= 0 AND prob_draw <= 1))
        AND (prob_away IS NULL OR (prob_away >= 0 AND prob_away <= 1))
        AND (
          prob_home IS NULL OR prob_draw IS NULL OR prob_away IS NULL
          OR abs((prob_home + prob_draw + prob_away) - 1.0) <= 0.002
        )
        AND (lambda_home IS NULL OR (lambda_home >= 0 AND lambda_home <= 8.0))
        AND (lambda_away IS NULL OR (lambda_away >= 0 AND lambda_away <= 8.0))
        AND (home_form IS NULL OR (home_form >= 0 AND home_form <= 100))
        AND (away_form IS NULL OR (away_form >= 0 AND away_form <= 100))
        AND (home_avail_share IS NULL OR (home_avail_share >= 0.0 AND home_avail_share <= 1.0))
        AND (away_avail_share IS NULL OR (away_avail_share >= 0.0 AND away_avail_share <= 1.0))
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_match_predictions_v2_season_matchday
  ON public.match_predictions_v2 (season, matchday);

CREATE INDEX IF NOT EXISTS idx_match_predictions_v2_model_version
  ON public.match_predictions_v2 (model_version);

COMMIT;

-- =============================================================================
-- Post-Migration Verification Queries (Run manually after executing above)
-- =============================================================================
-- SELECT table_name, column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN ('team_tactical_profiles_v2', 'match_predictions_v2')
-- ORDER BY table_name, ordinal_position;
