-- =============================================================================
-- SplitPitch — Spec 016: FPL Recommendations Dual-Schema Migration
-- Target Schemas: public AND dev (kept strictly synchronized)
--
-- Scope:
--   1. public.fpl_player_snapshots  & dev.fpl_player_snapshots
--   2. public.fpl_player_gw_logs    & dev.fpl_player_gw_logs
--   3. public.fpl_recommendations   & dev.fpl_recommendations
--
-- Guardrails:
--   - Strictly additive & idempotent (safe to re-run).
--   - NO DROP, NO TRUNCATE, NO mutations to existing tables or rows.
--   - Enforces mutual exclusivity (UNIQUE season, fpl_player_id) and category
--     ownership/risk invariants directly at the database constraint level.
--   - RLS enabled with public SELECT read policies matching existing tables.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS dev;

-- -----------------------------------------------------------------------------
-- 1. public.fpl_player_snapshots & dev.fpl_player_snapshots
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_player_snapshots (
  id text PRIMARY KEY, -- "{season}_{fpl_player_id}"
  season text NOT NULL,
  fpl_player_id integer NOT NULL,
  fpl_code integer,
  web_name text NOT NULL,
  first_name text NOT NULL DEFAULT '',
  second_name text NOT NULL DEFAULT '',
  team_id integer NOT NULL REFERENCES public.teams(id),
  fpl_team_id integer NOT NULL,
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  now_cost integer NOT NULL CHECK (now_cost > 0),
  price_m numeric(5,2) NOT NULL CHECK (price_m > 0),
  price_tier text NOT NULL CHECK (price_tier IN ('cheap', 'mid', 'expensive')),
  selected_by_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (selected_by_percent >= 0 AND selected_by_percent <= 100),
  status text NOT NULL DEFAULT 'a',
  chance_of_playing_next_round integer CHECK (chance_of_playing_next_round IS NULL OR (chance_of_playing_next_round >= 0 AND chance_of_playing_next_round <= 100)),
  news text NOT NULL DEFAULT '',
  minutes integer NOT NULL DEFAULT 0 CHECK (minutes >= 0),
  starts integer NOT NULL DEFAULT 0 CHECK (starts >= 0),
  total_points integer NOT NULL DEFAULT 0,
  form numeric(5,2) NOT NULL DEFAULT 0,
  points_per_game numeric(5,2) NOT NULL DEFAULT 0,
  goals_scored integer NOT NULL DEFAULT 0 CHECK (goals_scored >= 0),
  assists integer NOT NULL DEFAULT 0 CHECK (assists >= 0),
  clean_sheets integer NOT NULL DEFAULT 0 CHECK (clean_sheets >= 0),
  goals_conceded integer NOT NULL DEFAULT 0 CHECK (goals_conceded >= 0),
  saves integer NOT NULL DEFAULT 0 CHECK (saves >= 0),
  yellow_cards integer NOT NULL DEFAULT 0 CHECK (yellow_cards >= 0),
  red_cards integer NOT NULL DEFAULT 0 CHECK (red_cards >= 0),
  bonus integer NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  bps integer NOT NULL DEFAULT 0,
  expected_goals numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goals >= 0),
  expected_assists numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_assists >= 0),
  expected_goal_involvements numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goal_involvements >= 0),
  expected_goals_conceded numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goals_conceded >= 0),
  clearances_blocks_interceptions integer NOT NULL DEFAULT 0 CHECK (clearances_blocks_interceptions >= 0),
  tackles integer NOT NULL DEFAULT 0 CHECK (tackles >= 0),
  recoveries integer NOT NULL DEFAULT 0 CHECK (recoveries >= 0),
  defensive_contribution integer NOT NULL DEFAULT 0 CHECK (defensive_contribution >= 0),
  as_of_gw integer NOT NULL CHECK (as_of_gw >= 1),
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_player_snapshots_season_player_unique UNIQUE (season, fpl_player_id)
);

CREATE INDEX IF NOT EXISTS idx_fpl_player_snapshots_season_pos_tier
  ON public.fpl_player_snapshots (season, position, price_tier);
CREATE INDEX IF NOT EXISTS idx_fpl_player_snapshots_season_team
  ON public.fpl_player_snapshots (season, team_id);

ALTER TABLE public.fpl_player_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_player_snapshots;
CREATE POLICY "Allow public read access"
  ON public.fpl_player_snapshots FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_player_snapshots (
  id text PRIMARY KEY,
  season text NOT NULL,
  fpl_player_id integer NOT NULL,
  fpl_code integer,
  web_name text NOT NULL,
  first_name text NOT NULL DEFAULT '',
  second_name text NOT NULL DEFAULT '',
  team_id integer NOT NULL,
  fpl_team_id integer NOT NULL,
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  now_cost integer NOT NULL CHECK (now_cost > 0),
  price_m numeric(5,2) NOT NULL CHECK (price_m > 0),
  price_tier text NOT NULL CHECK (price_tier IN ('cheap', 'mid', 'expensive')),
  selected_by_percent numeric(5,2) NOT NULL DEFAULT 0 CHECK (selected_by_percent >= 0 AND selected_by_percent <= 100),
  status text NOT NULL DEFAULT 'a',
  chance_of_playing_next_round integer CHECK (chance_of_playing_next_round IS NULL OR (chance_of_playing_next_round >= 0 AND chance_of_playing_next_round <= 100)),
  news text NOT NULL DEFAULT '',
  minutes integer NOT NULL DEFAULT 0 CHECK (minutes >= 0),
  starts integer NOT NULL DEFAULT 0 CHECK (starts >= 0),
  total_points integer NOT NULL DEFAULT 0,
  form numeric(5,2) NOT NULL DEFAULT 0,
  points_per_game numeric(5,2) NOT NULL DEFAULT 0,
  goals_scored integer NOT NULL DEFAULT 0 CHECK (goals_scored >= 0),
  assists integer NOT NULL DEFAULT 0 CHECK (assists >= 0),
  clean_sheets integer NOT NULL DEFAULT 0 CHECK (clean_sheets >= 0),
  goals_conceded integer NOT NULL DEFAULT 0 CHECK (goals_conceded >= 0),
  saves integer NOT NULL DEFAULT 0 CHECK (saves >= 0),
  yellow_cards integer NOT NULL DEFAULT 0 CHECK (yellow_cards >= 0),
  red_cards integer NOT NULL DEFAULT 0 CHECK (red_cards >= 0),
  bonus integer NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  bps integer NOT NULL DEFAULT 0,
  expected_goals numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goals >= 0),
  expected_assists numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_assists >= 0),
  expected_goal_involvements numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goal_involvements >= 0),
  expected_goals_conceded numeric(6,2) NOT NULL DEFAULT 0 CHECK (expected_goals_conceded >= 0),
  clearances_blocks_interceptions integer NOT NULL DEFAULT 0 CHECK (clearances_blocks_interceptions >= 0),
  tackles integer NOT NULL DEFAULT 0 CHECK (tackles >= 0),
  recoveries integer NOT NULL DEFAULT 0 CHECK (recoveries >= 0),
  defensive_contribution integer NOT NULL DEFAULT 0 CHECK (defensive_contribution >= 0),
  as_of_gw integer NOT NULL CHECK (as_of_gw >= 1),
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_player_snapshots_season_player_unique UNIQUE (season, fpl_player_id)
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_player_snapshots_season_pos_tier
  ON dev.fpl_player_snapshots (season, position, price_tier);
CREATE INDEX IF NOT EXISTS idx_dev_fpl_player_snapshots_season_team
  ON dev.fpl_player_snapshots (season, team_id);

ALTER TABLE dev.fpl_player_snapshots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_player_snapshots;
CREATE POLICY "Allow public read access"
  ON dev.fpl_player_snapshots FOR SELECT USING (true);

-- -----------------------------------------------------------------------------
-- 2. public.fpl_player_gw_logs & dev.fpl_player_gw_logs
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_player_gw_logs (
  id text PRIMARY KEY, -- "{season}_{fpl_player_id}_{fpl_fixture_id}"
  season text NOT NULL,
  fpl_player_id integer NOT NULL,
  fpl_fixture_id integer NOT NULL,
  gw integer NOT NULL CHECK (gw >= 1),
  team_id integer NOT NULL REFERENCES public.teams(id),
  opponent_team_id integer NOT NULL REFERENCES public.teams(id),
  was_home boolean NOT NULL,
  finished_provisional boolean NOT NULL DEFAULT false,
  minutes integer NOT NULL DEFAULT 0 CHECK (minutes >= 0),
  starts integer NOT NULL DEFAULT 0 CHECK (starts >= 0),
  total_points integer NOT NULL DEFAULT 0,
  goals_scored integer NOT NULL DEFAULT 0 CHECK (goals_scored >= 0),
  assists integer NOT NULL DEFAULT 0 CHECK (assists >= 0),
  clean_sheets integer NOT NULL DEFAULT 0 CHECK (clean_sheets >= 0),
  goals_conceded integer NOT NULL DEFAULT 0 CHECK (goals_conceded >= 0),
  saves integer NOT NULL DEFAULT 0 CHECK (saves >= 0),
  yellow_cards integer NOT NULL DEFAULT 0 CHECK (yellow_cards >= 0),
  red_cards integer NOT NULL DEFAULT 0 CHECK (red_cards >= 0),
  bonus integer NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  bps integer NOT NULL DEFAULT 0,
  expected_goals numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goals >= 0),
  expected_assists numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_assists >= 0),
  expected_goal_involvements numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goal_involvements >= 0),
  expected_goals_conceded numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goals_conceded >= 0),
  clearances_blocks_interceptions integer NOT NULL DEFAULT 0 CHECK (clearances_blocks_interceptions >= 0),
  tackles integer NOT NULL DEFAULT 0 CHECK (tackles >= 0),
  recoveries integer NOT NULL DEFAULT 0 CHECK (recoveries >= 0),
  defensive_contribution integer NOT NULL DEFAULT 0 CHECK (defensive_contribution >= 0),
  defcon_hit boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_player_gw_logs_season_player_fixture_unique UNIQUE (season, fpl_player_id, fpl_fixture_id)
);

CREATE INDEX IF NOT EXISTS idx_fpl_player_gw_logs_season_player_gw
  ON public.fpl_player_gw_logs (season, fpl_player_id, gw DESC);
CREATE INDEX IF NOT EXISTS idx_fpl_player_gw_logs_season_gw
  ON public.fpl_player_gw_logs (season, gw);

ALTER TABLE public.fpl_player_gw_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_player_gw_logs;
CREATE POLICY "Allow public read access"
  ON public.fpl_player_gw_logs FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_player_gw_logs (
  id text PRIMARY KEY,
  season text NOT NULL,
  fpl_player_id integer NOT NULL,
  fpl_fixture_id integer NOT NULL,
  gw integer NOT NULL CHECK (gw >= 1),
  team_id integer NOT NULL,
  opponent_team_id integer NOT NULL,
  was_home boolean NOT NULL,
  finished_provisional boolean NOT NULL DEFAULT false,
  minutes integer NOT NULL DEFAULT 0 CHECK (minutes >= 0),
  starts integer NOT NULL DEFAULT 0 CHECK (starts >= 0),
  total_points integer NOT NULL DEFAULT 0,
  goals_scored integer NOT NULL DEFAULT 0 CHECK (goals_scored >= 0),
  assists integer NOT NULL DEFAULT 0 CHECK (assists >= 0),
  clean_sheets integer NOT NULL DEFAULT 0 CHECK (clean_sheets >= 0),
  goals_conceded integer NOT NULL DEFAULT 0 CHECK (goals_conceded >= 0),
  saves integer NOT NULL DEFAULT 0 CHECK (saves >= 0),
  yellow_cards integer NOT NULL DEFAULT 0 CHECK (yellow_cards >= 0),
  red_cards integer NOT NULL DEFAULT 0 CHECK (red_cards >= 0),
  bonus integer NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  bps integer NOT NULL DEFAULT 0,
  expected_goals numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goals >= 0),
  expected_assists numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_assists >= 0),
  expected_goal_involvements numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goal_involvements >= 0),
  expected_goals_conceded numeric(5,2) NOT NULL DEFAULT 0 CHECK (expected_goals_conceded >= 0),
  clearances_blocks_interceptions integer NOT NULL DEFAULT 0 CHECK (clearances_blocks_interceptions >= 0),
  tackles integer NOT NULL DEFAULT 0 CHECK (tackles >= 0),
  recoveries integer NOT NULL DEFAULT 0 CHECK (recoveries >= 0),
  defensive_contribution integer NOT NULL DEFAULT 0 CHECK (defensive_contribution >= 0),
  defcon_hit boolean NOT NULL DEFAULT false,
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_player_gw_logs_season_player_fixture_unique UNIQUE (season, fpl_player_id, fpl_fixture_id)
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_player_gw_logs_season_player_gw
  ON dev.fpl_player_gw_logs (season, fpl_player_id, gw DESC);
CREATE INDEX IF NOT EXISTS idx_dev_fpl_player_gw_logs_season_gw
  ON dev.fpl_player_gw_logs (season, gw);

ALTER TABLE dev.fpl_player_gw_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_player_gw_logs;
CREATE POLICY "Allow public read access"
  ON dev.fpl_player_gw_logs FOR SELECT USING (true);

-- -----------------------------------------------------------------------------
-- 3. public.fpl_recommendations & dev.fpl_recommendations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_recommendations (
  id text PRIMARY KEY, -- "{season}_{category}_{fpl_player_id}"
  season text NOT NULL,
  as_of_gw integer NOT NULL CHECK (as_of_gw >= 1),
  fpl_player_id integer NOT NULL,
  web_name text NOT NULL,
  full_name text NOT NULL,
  team_id integer NOT NULL REFERENCES public.teams(id),
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  price_m numeric(5,2) NOT NULL CHECK (price_m > 0),
  price_tier text NOT NULL CHECK (price_tier IN ('cheap', 'mid', 'expensive')),
  selected_by_percent numeric(5,2) NOT NULL CHECK (selected_by_percent >= 0 AND selected_by_percent <= 100),
  status text NOT NULL DEFAULT 'a',
  chance_of_playing_next_round integer CHECK (chance_of_playing_next_round IS NULL OR (chance_of_playing_next_round >= 0 AND chance_of_playing_next_round <= 100)),
  news text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('rise', 'decline', 'long_shot')),
  rank_in_bucket integer NOT NULL CHECK (rank_in_bucket >= 1),
  composite_score numeric(7,3) NOT NULL,
  projected_xpts_next5 numeric(6,2) NOT NULL,
  rolling_xgi_p90 numeric(6,3) NOT NULL DEFAULT 0,
  baseline_xgi_p90 numeric(6,3) NOT NULL DEFAULT 0,
  xgi_trend_delta numeric(6,3) NOT NULL DEFAULT 0,
  rolling_minutes_avg numeric(5,1) NOT NULL DEFAULT 0,
  rolling_starts_5 integer NOT NULL DEFAULT 0 CHECK (rolling_starts_5 >= 0),
  rolling_defcon_hit_rate numeric(5,3) NOT NULL DEFAULT 0 CHECK (rolling_defcon_hit_rate >= 0 AND rolling_defcon_hit_rate <= 1),
  rolling_bps_avg numeric(6,2) NOT NULL DEFAULT 0,
  goals_minus_xg numeric(6,2) NOT NULL DEFAULT 0,
  fixture_ease_score numeric(5,2) NOT NULL DEFAULT 50 CHECK (fixture_ease_score >= 0 AND fixture_ease_score <= 100),
  upcoming_fixtures_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_tag text,
  rationale text NOT NULL,
  model_version text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_recommendations_season_player_unique UNIQUE (season, fpl_player_id),
  CONSTRAINT fpl_recommendations_decline_ownership_check CHECK (category <> 'decline' OR selected_by_percent > 8.0),
  CONSTRAINT fpl_recommendations_long_shot_ownership_check CHECK (category <> 'long_shot' OR selected_by_percent <= 8.0),
  CONSTRAINT fpl_recommendations_long_shot_risk_tag_check CHECK (
    category <> 'long_shot' OR (risk_tag IS NOT NULL AND length(trim(risk_tag)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_fpl_recommendations_season_cat_tier
  ON public.fpl_recommendations (season, category, price_tier, rank_in_bucket);

ALTER TABLE public.fpl_recommendations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_recommendations;
CREATE POLICY "Allow public read access"
  ON public.fpl_recommendations FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_recommendations (
  id text PRIMARY KEY,
  season text NOT NULL,
  as_of_gw integer NOT NULL CHECK (as_of_gw >= 1),
  fpl_player_id integer NOT NULL,
  web_name text NOT NULL,
  full_name text NOT NULL,
  team_id integer NOT NULL,
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  price_m numeric(5,2) NOT NULL CHECK (price_m > 0),
  price_tier text NOT NULL CHECK (price_tier IN ('cheap', 'mid', 'expensive')),
  selected_by_percent numeric(5,2) NOT NULL CHECK (selected_by_percent >= 0 AND selected_by_percent <= 100),
  status text NOT NULL DEFAULT 'a',
  chance_of_playing_next_round integer CHECK (chance_of_playing_next_round IS NULL OR (chance_of_playing_next_round >= 0 AND chance_of_playing_next_round <= 100)),
  news text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('rise', 'decline', 'long_shot')),
  rank_in_bucket integer NOT NULL CHECK (rank_in_bucket >= 1),
  composite_score numeric(7,3) NOT NULL,
  projected_xpts_next5 numeric(6,2) NOT NULL,
  rolling_xgi_p90 numeric(6,3) NOT NULL DEFAULT 0,
  baseline_xgi_p90 numeric(6,3) NOT NULL DEFAULT 0,
  xgi_trend_delta numeric(6,3) NOT NULL DEFAULT 0,
  rolling_minutes_avg numeric(5,1) NOT NULL DEFAULT 0,
  rolling_starts_5 integer NOT NULL DEFAULT 0 CHECK (rolling_starts_5 >= 0),
  rolling_defcon_hit_rate numeric(5,3) NOT NULL DEFAULT 0 CHECK (rolling_defcon_hit_rate >= 0 AND rolling_defcon_hit_rate <= 1),
  rolling_bps_avg numeric(6,2) NOT NULL DEFAULT 0,
  goals_minus_xg numeric(6,2) NOT NULL DEFAULT 0,
  fixture_ease_score numeric(5,2) NOT NULL DEFAULT 50 CHECK (fixture_ease_score >= 0 AND fixture_ease_score <= 100),
  upcoming_fixtures_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_tag text,
  rationale text NOT NULL,
  model_version text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_recommendations_season_player_unique UNIQUE (season, fpl_player_id),
  CONSTRAINT dev_fpl_recommendations_decline_ownership_check CHECK (category <> 'decline' OR selected_by_percent > 8.0),
  CONSTRAINT dev_fpl_recommendations_long_shot_ownership_check CHECK (category <> 'long_shot' OR selected_by_percent <= 8.0),
  CONSTRAINT dev_fpl_recommendations_long_shot_risk_tag_check CHECK (
    category <> 'long_shot' OR (risk_tag IS NOT NULL AND length(trim(risk_tag)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_recommendations_season_cat_tier
  ON dev.fpl_recommendations (season, category, price_tier, rank_in_bucket);

ALTER TABLE dev.fpl_recommendations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_recommendations;
CREATE POLICY "Allow public read access"
  ON dev.fpl_recommendations FOR SELECT USING (true);

COMMIT;
