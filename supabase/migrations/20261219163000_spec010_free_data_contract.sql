-- =============================================================================
-- SplitPitch — Spec 010, Slice 1: Free Data Contract Schema Migration
-- Status: REVIEWABLE ONLY — DO NOT AUTO-EXECUTE
--
-- Scope:
--   1. Additive columns & constraints on public.match_raw_stats
--   2. Create public.team_availability_snapshots
--   3. Create public.match_market_odds (backtesting & calibration ONLY)
--
-- Guardrails:
--   - Strictly additive & idempotent (safe to run once reviewed).
--   - NO DROP, NO TRUNCATE, NO mutations to existing rows.
--   - Does NOT touch public.teams, public.fixtures, public.team_trajectories,
--     public.all_fixtures_schedule, or any parked dev.* tables.
--   - Ownership boundary: services/sync-worker/index.ts remains sole writer to
--     public.teams, public.fixtures, public.team_trajectories, and PL/CL rows
--     in public.all_fixtures_schedule.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Additive updates to public.match_raw_stats
-- -----------------------------------------------------------------------------
-- Existing columns preserved as-is; retired API-Football columns
-- (possession_pct, shots_off_target, shots_blocked, shots_inside_box,
--  shots_outside_box, passes_total, passes_accurate, pass_accuracy_pct,
--  offsides) MUST remain NULL and are never populated by the free pipeline.

ALTER TABLE public.match_raw_stats
  ADD COLUMN IF NOT EXISTS team_id integer REFERENCES public.teams(id),
  ADD COLUMN IF NOT EXISTS opponent_team_id integer REFERENCES public.teams(id),
  ADD COLUMN IF NOT EXISTS expected_goals_conceded numeric(5,2),
  ADD COLUMN IF NOT EXISTS xg_source text,
  ADD COLUMN IF NOT EXISTS stats_source text,
  ADD COLUMN IF NOT EXISTS synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now());

-- Add FK on fixture_id if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'match_raw_stats'
      AND c.conname = 'match_raw_stats_fixture_id_fkey'
  ) THEN
    ALTER TABLE public.match_raw_stats
      ADD CONSTRAINT match_raw_stats_fixture_id_fkey
      FOREIGN KEY (fixture_id) REFERENCES public.fixtures(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Unique constraint on (fixture_id, team_id) for idempotent per-team-match upserts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'match_raw_stats'
      AND c.conname = 'match_raw_stats_fixture_team_unique'
  ) THEN
    ALTER TABLE public.match_raw_stats
      ADD CONSTRAINT match_raw_stats_fixture_team_unique
      UNIQUE (fixture_id, team_id);
  END IF;
END $$;

-- Provenance guard: strictly forbid synthetic or unknown sources
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'match_raw_stats_xg_source_check'
  ) THEN
    ALTER TABLE public.match_raw_stats
      ADD CONSTRAINT match_raw_stats_xg_source_check
      CHECK (xg_source IS NULL OR xg_source IN ('fpl_api', 'fpl_element_summary'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'match_raw_stats_stats_source_check'
  ) THEN
    ALTER TABLE public.match_raw_stats
      ADD CONSTRAINT match_raw_stats_stats_source_check
      CHECK (stats_source IS NULL OR stats_source IN ('football_data_uk_csv'));
  END IF;
END $$;

-- Physical sanity bounds checks (allow NULL for honest lag!)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'match_raw_stats_physical_bounds_check'
  ) THEN
    ALTER TABLE public.match_raw_stats
      ADD CONSTRAINT match_raw_stats_physical_bounds_check
      CHECK (
        (expected_goals IS NULL OR (expected_goals >= 0 AND expected_goals <= 8.0))
        AND (expected_goals_conceded IS NULL OR (expected_goals_conceded >= 0 AND expected_goals_conceded <= 8.0))
        AND (goalkeeper_saves IS NULL OR goalkeeper_saves >= 0)
        AND (shots_total IS NULL OR shots_total >= 0)
        AND (shots_on_target IS NULL OR shots_on_target >= 0)
        AND (shots_total IS NULL OR shots_on_target IS NULL OR shots_on_target <= shots_total)
        AND (corners IS NULL OR corners >= 0)
        AND (fouls IS NULL OR fouls >= 0)
        AND (yellow_cards IS NULL OR yellow_cards >= 0)
        AND (red_cards IS NULL OR red_cards >= 0)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_match_raw_stats_season_team_date
  ON public.match_raw_stats (season, team_id, match_date);

CREATE INDEX IF NOT EXISTS idx_match_raw_stats_fixture_id
  ON public.match_raw_stats (fixture_id);

-- -----------------------------------------------------------------------------
-- 2. Create public.team_availability_snapshots
-- -----------------------------------------------------------------------------
-- Captures pre-match squad injury/suspension/availability state per club from
-- the Official FPL API bootstrap-static/ endpoint (£0/month).

CREATE TABLE IF NOT EXISTS public.team_availability_snapshots (
  id text PRIMARY KEY, -- "{season}_{team_id}_{snapshot_date}"
  season text NOT NULL,
  team_id integer NOT NULL REFERENCES public.teams(id),
  fpl_event integer NOT NULL,
  squad_total_players integer NOT NULL CHECK (squad_total_players >= 0),
  available_players integer NOT NULL CHECK (available_players >= 0),
  doubtful_players integer NOT NULL CHECK (doubtful_players >= 0),
  unavailable_players integer NOT NULL CHECK (unavailable_players >= 0),
  available_minutes_share numeric(5,4) NOT NULL CHECK (available_minutes_share >= 0.0 AND available_minutes_share <= 1.0),
  key_absences_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  source text NOT NULL DEFAULT 'fpl_bootstrap_static' CHECK (source IN ('fpl_bootstrap_static')),
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_team_availability_snapshots_team_synced
  ON public.team_availability_snapshots (season, team_id, synced_at DESC);

ALTER TABLE public.team_availability_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access" ON public.team_availability_snapshots;
CREATE POLICY "Allow public read access"
  ON public.team_availability_snapshots
  FOR SELECT
  USING (true);

-- -----------------------------------------------------------------------------
-- 3. Create public.match_market_odds
-- -----------------------------------------------------------------------------
-- Closing and average 1X2 bookmaker odds from Football-Data.co.uk CSVs.
-- IMPORTANT: Strictly forbidden as live prediction features. Used solely by
-- offline backtesting to benchmark model RPS/Brier/Log-Loss vs market ceiling.

CREATE TABLE IF NOT EXISTS public.match_market_odds (
  fixture_id integer PRIMARY KEY REFERENCES public.fixtures(id) ON DELETE CASCADE,
  season text NOT NULL,
  b365_close_h numeric(6,3),
  b365_close_d numeric(6,3),
  b365_close_a numeric(6,3),
  avg_close_h numeric(6,3),
  avg_close_d numeric(6,3),
  avg_close_a numeric(6,3),
  max_close_h numeric(6,3),
  max_close_d numeric(6,3),
  max_close_a numeric(6,3),
  bfe_close_h numeric(6,3),
  bfe_close_d numeric(6,3),
  bfe_close_a numeric(6,3),
  csv_hxg numeric(5,2),
  csv_axg numeric(5,2),
  odds_source text NOT NULL DEFAULT 'football_data_uk_csv' CHECK (odds_source IN ('football_data_uk_csv')),
  synced_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_match_market_odds_season
  ON public.match_market_odds (season);

ALTER TABLE public.match_market_odds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access" ON public.match_market_odds;
CREATE POLICY "Allow public read access"
  ON public.match_market_odds
  FOR SELECT
  USING (true);

COMMIT;

-- =============================================================================
-- Post-Migration Verification Queries (Run manually after executing above)
-- =============================================================================
-- SELECT column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name IN ('match_raw_stats', 'team_availability_snapshots', 'match_market_odds')
-- ORDER BY table_name, ordinal_position;
