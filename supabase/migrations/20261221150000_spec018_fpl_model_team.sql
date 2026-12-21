-- =============================================================================
-- SplitPitch — Spec 018: Autonomous "SplitPitch XI" Model Team Migration
-- Target Schemas: public AND dev (kept strictly synchronized)
--
-- Scope:
--   1. public.fpl_model_team_weeks     & dev.fpl_model_team_weeks
--   2. public.fpl_model_team_picks     & dev.fpl_model_team_picks
--   3. public.fpl_model_team_transfers & dev.fpl_model_team_transfers
--
-- Guardrails:
--   - Strictly additive & idempotent (safe to re-run).
--   - NO DROP, NO TRUNCATE, NO mutations to existing tables or rows.
--   - Public tables reference public.teams(id); dev tables omit cross-schema FKs.
--   - RLS enabled with public SELECT read policies matching existing tables.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS dev;

-- -----------------------------------------------------------------------------
-- 1. public.fpl_model_team_weeks & dev.fpl_model_team_weeks
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_model_team_weeks (
  id text PRIMARY KEY, -- "{season}_gw{gw}"
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  launch_gw integer NOT NULL CHECK (launch_gw BETWEEN 1 AND 38),
  status text NOT NULL CHECK (status IN ('upcoming', 'locked', 'scored')),
  formation text NOT NULL CHECK (formation ~ '^[3-5]-[2-5]-[1-3]$'),
  squad_cost_m numeric(5,1) NOT NULL CHECK (squad_cost_m > 0 AND squad_cost_m <= 120.0),
  bank_m numeric(5,1) NOT NULL DEFAULT 0.0 CHECK (bank_m >= 0),
  free_transfers_before integer NOT NULL DEFAULT 1 CHECK (free_transfers_before BETWEEN 0 AND 5),
  transfers_made integer NOT NULL DEFAULT 0 CHECK (transfers_made >= 0),
  transfer_hit_pts integer NOT NULL DEFAULT 0 CHECK (transfer_hit_pts >= 0),
  free_transfers_after integer NOT NULL DEFAULT 1 CHECK (free_transfers_after BETWEEN 0 AND 5),
  projected_xi_pts numeric(6,2) NOT NULL DEFAULT 0,
  gw_points integer,
  gw_gross_points integer,
  cumulative_points integer NOT NULL DEFAULT 0,
  fpl_average_points integer,
  cumulative_fpl_average integer NOT NULL DEFAULT 0,
  captain_player_id integer NOT NULL,
  vice_captain_player_id integer NOT NULL,
  rationale text NOT NULL,
  model_version text NOT NULL,
  locked_at timestamptz,
  scored_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_model_team_weeks_season_gw_unique UNIQUE (season, gw),
  CONSTRAINT fpl_model_team_weeks_distinct_captains_check CHECK (captain_player_id <> vice_captain_player_id),
  CONSTRAINT fpl_model_team_weeks_gw_gte_launch_check CHECK (gw >= launch_gw)
);

CREATE INDEX IF NOT EXISTS idx_fpl_model_team_weeks_season_gw
  ON public.fpl_model_team_weeks (season, gw DESC);

ALTER TABLE public.fpl_model_team_weeks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_model_team_weeks;
CREATE POLICY "Allow public read access"
  ON public.fpl_model_team_weeks FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_model_team_weeks (
  id text PRIMARY KEY,
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  launch_gw integer NOT NULL CHECK (launch_gw BETWEEN 1 AND 38),
  status text NOT NULL CHECK (status IN ('upcoming', 'locked', 'scored')),
  formation text NOT NULL CHECK (formation ~ '^[3-5]-[2-5]-[1-3]$'),
  squad_cost_m numeric(5,1) NOT NULL CHECK (squad_cost_m > 0 AND squad_cost_m <= 120.0),
  bank_m numeric(5,1) NOT NULL DEFAULT 0.0 CHECK (bank_m >= 0),
  free_transfers_before integer NOT NULL DEFAULT 1 CHECK (free_transfers_before BETWEEN 0 AND 5),
  transfers_made integer NOT NULL DEFAULT 0 CHECK (transfers_made >= 0),
  transfer_hit_pts integer NOT NULL DEFAULT 0 CHECK (transfer_hit_pts >= 0),
  free_transfers_after integer NOT NULL DEFAULT 1 CHECK (free_transfers_after BETWEEN 0 AND 5),
  projected_xi_pts numeric(6,2) NOT NULL DEFAULT 0,
  gw_points integer,
  gw_gross_points integer,
  cumulative_points integer NOT NULL DEFAULT 0,
  fpl_average_points integer,
  cumulative_fpl_average integer NOT NULL DEFAULT 0,
  captain_player_id integer NOT NULL,
  vice_captain_player_id integer NOT NULL,
  rationale text NOT NULL,
  model_version text NOT NULL,
  locked_at timestamptz,
  scored_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_model_team_weeks_season_gw_unique UNIQUE (season, gw),
  CONSTRAINT dev_fpl_model_team_weeks_distinct_captains_check CHECK (captain_player_id <> vice_captain_player_id),
  CONSTRAINT dev_fpl_model_team_weeks_gw_gte_launch_check CHECK (gw >= launch_gw)
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_model_team_weeks_season_gw
  ON dev.fpl_model_team_weeks (season, gw DESC);

ALTER TABLE dev.fpl_model_team_weeks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_model_team_weeks;
CREATE POLICY "Allow public read access"
  ON dev.fpl_model_team_weeks FOR SELECT USING (true);

-- -----------------------------------------------------------------------------
-- 2. public.fpl_model_team_picks & dev.fpl_model_team_picks
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_model_team_picks (
  id text PRIMARY KEY, -- "{season}_gw{gw}_{fpl_player_id}"
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  fpl_player_id integer NOT NULL,
  web_name text NOT NULL,
  team_id integer NOT NULL REFERENCES public.teams(id),
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  squad_slot integer NOT NULL CHECK (squad_slot BETWEEN 1 AND 15),
  is_starter boolean NOT NULL,
  bench_order integer,
  is_captain boolean NOT NULL DEFAULT false,
  is_vice_captain boolean NOT NULL DEFAULT false,
  purchase_price_m numeric(5,1) NOT NULL CHECK (purchase_price_m > 0),
  current_price_m numeric(5,1) NOT NULL CHECK (current_price_m > 0),
  selling_price_m numeric(5,1) NOT NULL CHECK (selling_price_m > 0),
  projected_next_gw_pts numeric(5,2) NOT NULL DEFAULT 0,
  projected_next5_pts numeric(6,2) NOT NULL DEFAULT 0,
  next_opponent_tla text NOT NULL DEFAULT 'TBD',
  next_is_home boolean NOT NULL DEFAULT true,
  next_fixture_difficulty integer NOT NULL DEFAULT 3 CHECK (next_fixture_difficulty BETWEEN 1 AND 5),
  gw_minutes integer,
  gw_points integer,
  applied_points integer,
  auto_subbed_in boolean NOT NULL DEFAULT false,
  auto_subbed_out boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_model_team_picks_season_gw_player_unique UNIQUE (season, gw, fpl_player_id),
  CONSTRAINT fpl_model_team_picks_season_gw_slot_unique UNIQUE (season, gw, squad_slot),
  CONSTRAINT fpl_model_team_picks_starter_bench_check CHECK (
    (is_starter = true AND bench_order IS NULL) OR (is_starter = false AND bench_order BETWEEN 1 AND 4)
  ),
  CONSTRAINT fpl_model_team_picks_captain_mutex_check CHECK (NOT (is_captain AND is_vice_captain)),
  CONSTRAINT fpl_model_team_picks_captain_starter_check CHECK ((NOT is_captain AND NOT is_vice_captain) OR is_starter = true)
);

CREATE INDEX IF NOT EXISTS idx_fpl_model_team_picks_season_gw_slot
  ON public.fpl_model_team_picks (season, gw, squad_slot);

ALTER TABLE public.fpl_model_team_picks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_model_team_picks;
CREATE POLICY "Allow public read access"
  ON public.fpl_model_team_picks FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_model_team_picks (
  id text PRIMARY KEY,
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  fpl_player_id integer NOT NULL,
  web_name text NOT NULL,
  team_id integer NOT NULL,
  team_tla text NOT NULL,
  team_name text NOT NULL,
  element_type integer NOT NULL CHECK (element_type BETWEEN 1 AND 4),
  position text NOT NULL CHECK (position IN ('GK', 'DEF', 'MID', 'FWD')),
  squad_slot integer NOT NULL CHECK (squad_slot BETWEEN 1 AND 15),
  is_starter boolean NOT NULL,
  bench_order integer,
  is_captain boolean NOT NULL DEFAULT false,
  is_vice_captain boolean NOT NULL DEFAULT false,
  purchase_price_m numeric(5,1) NOT NULL CHECK (purchase_price_m > 0),
  current_price_m numeric(5,1) NOT NULL CHECK (current_price_m > 0),
  selling_price_m numeric(5,1) NOT NULL CHECK (selling_price_m > 0),
  projected_next_gw_pts numeric(5,2) NOT NULL DEFAULT 0,
  projected_next5_pts numeric(6,2) NOT NULL DEFAULT 0,
  next_opponent_tla text NOT NULL DEFAULT 'TBD',
  next_is_home boolean NOT NULL DEFAULT true,
  next_fixture_difficulty integer NOT NULL DEFAULT 3 CHECK (next_fixture_difficulty BETWEEN 1 AND 5),
  gw_minutes integer,
  gw_points integer,
  applied_points integer,
  auto_subbed_in boolean NOT NULL DEFAULT false,
  auto_subbed_out boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_model_team_picks_season_gw_player_unique UNIQUE (season, gw, fpl_player_id),
  CONSTRAINT dev_fpl_model_team_picks_season_gw_slot_unique UNIQUE (season, gw, squad_slot),
  CONSTRAINT dev_fpl_model_team_picks_starter_bench_check CHECK (
    (is_starter = true AND bench_order IS NULL) OR (is_starter = false AND bench_order BETWEEN 1 AND 4)
  ),
  CONSTRAINT dev_fpl_model_team_picks_captain_mutex_check CHECK (NOT (is_captain AND is_vice_captain)),
  CONSTRAINT dev_fpl_model_team_picks_captain_starter_check CHECK ((NOT is_captain AND NOT is_vice_captain) OR is_starter = true)
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_model_team_picks_season_gw_slot
  ON dev.fpl_model_team_picks (season, gw, squad_slot);

ALTER TABLE dev.fpl_model_team_picks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_model_team_picks;
CREATE POLICY "Allow public read access"
  ON dev.fpl_model_team_picks FOR SELECT USING (true);

-- -----------------------------------------------------------------------------
-- 3. public.fpl_model_team_transfers & dev.fpl_model_team_transfers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fpl_model_team_transfers (
  id text PRIMARY KEY, -- "{season}_gw{gw}_t{transfer_index}"
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  transfer_index integer NOT NULL CHECK (transfer_index >= 1),
  out_player_id integer NOT NULL,
  out_web_name text NOT NULL,
  out_team_tla text NOT NULL,
  out_position text NOT NULL CHECK (out_position IN ('GK', 'DEF', 'MID', 'FWD')),
  out_selling_price_m numeric(5,1) NOT NULL CHECK (out_selling_price_m > 0),
  in_player_id integer NOT NULL,
  in_web_name text NOT NULL,
  in_team_tla text NOT NULL,
  in_position text NOT NULL CHECK (in_position IN ('GK', 'DEF', 'MID', 'FWD')),
  in_price_m numeric(5,1) NOT NULL CHECK (in_price_m > 0),
  projected_gain_5gw numeric(6,2) NOT NULL DEFAULT 0,
  is_hit boolean NOT NULL DEFAULT false,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT fpl_model_team_transfers_season_gw_idx_unique UNIQUE (season, gw, transfer_index),
  CONSTRAINT fpl_model_team_transfers_distinct_players_check CHECK (out_player_id <> in_player_id),
  CONSTRAINT fpl_model_team_transfers_same_position_check CHECK (out_position = in_position)
);

CREATE INDEX IF NOT EXISTS idx_fpl_model_team_transfers_season_gw
  ON public.fpl_model_team_transfers (season, gw DESC);

ALTER TABLE public.fpl_model_team_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON public.fpl_model_team_transfers;
CREATE POLICY "Allow public read access"
  ON public.fpl_model_team_transfers FOR SELECT USING (true);

CREATE TABLE IF NOT EXISTS dev.fpl_model_team_transfers (
  id text PRIMARY KEY,
  season text NOT NULL,
  gw integer NOT NULL CHECK (gw BETWEEN 1 AND 38),
  transfer_index integer NOT NULL CHECK (transfer_index >= 1),
  out_player_id integer NOT NULL,
  out_web_name text NOT NULL,
  out_team_tla text NOT NULL,
  out_position text NOT NULL CHECK (out_position IN ('GK', 'DEF', 'MID', 'FWD')),
  out_selling_price_m numeric(5,1) NOT NULL CHECK (out_selling_price_m > 0),
  in_player_id integer NOT NULL,
  in_web_name text NOT NULL,
  in_team_tla text NOT NULL,
  in_position text NOT NULL CHECK (in_position IN ('GK', 'DEF', 'MID', 'FWD')),
  in_price_m numeric(5,1) NOT NULL CHECK (in_price_m > 0),
  projected_gain_5gw numeric(6,2) NOT NULL DEFAULT 0,
  is_hit boolean NOT NULL DEFAULT false,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT dev_fpl_model_team_transfers_season_gw_idx_unique UNIQUE (season, gw, transfer_index),
  CONSTRAINT dev_fpl_model_team_transfers_distinct_players_check CHECK (out_player_id <> in_player_id),
  CONSTRAINT dev_fpl_model_team_transfers_same_position_check CHECK (out_position = in_position)
);

CREATE INDEX IF NOT EXISTS idx_dev_fpl_model_team_transfers_season_gw
  ON dev.fpl_model_team_transfers (season, gw DESC);

ALTER TABLE dev.fpl_model_team_transfers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access" ON dev.fpl_model_team_transfers;
CREATE POLICY "Allow public read access"
  ON dev.fpl_model_team_transfers FOR SELECT USING (true);

COMMIT;
