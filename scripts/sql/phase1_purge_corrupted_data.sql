-- =============================================================================
-- SplitPitch — Phase 1: Data Integrity Cleanup (Task 011)
-- Reviewable SQL Purge Script (MANUAL APPROVAL & EXECUTION ONLY)
--
-- Source of truth: docs/data-architecture-audit.md
-- Spec:            tasks/specs/011-phase1-data-integrity-cleanup.md
--
-- Purpose:
--   1. Inspect row counts across all affected & protected tables (Pre-Purge).
--   2. Atomically purge the 6 corrupted/stale tables and remove shifted-season
--      cup/European rows (FA, EFL, UEL, UECL) from public.all_fixtures_schedule.
--   3. Verify post-purge row counts confirm 0 rows in purged targets and
--      completely unchanged counts in all healthy/protected tables.
--
-- Safety:
--   - NO schema DDL changes are performed.
--   - Protected tables (public.teams, public.fixtures, public.team_trajectories,
--     public.relegated_replacements, and all dev.* tables) are NOT modified.
--   - PL and CL rows in public.all_fixtures_schedule are preserved.
-- =============================================================================


-- =============================================================================
-- STEP 1: PRE-PURGE VERIFICATION
-- Run this section first and record the baseline counts before executing Step 2.
-- =============================================================================

-- 1A. Target tables to be purged (6 truncated + 1 partially deleted)
SELECT 'public.match_raw_stats'           AS table_name, COUNT(*) AS row_count FROM public.match_raw_stats
UNION ALL
SELECT 'public.team_raw_stats'            AS table_name, COUNT(*) AS row_count FROM public.team_raw_stats
UNION ALL
SELECT 'public.team_tactical_profiles'    AS table_name, COUNT(*) AS row_count FROM public.team_tactical_profiles
UNION ALL
SELECT 'public.team_tactical_profiles_v2' AS table_name, COUNT(*) AS row_count FROM public.team_tactical_profiles_v2
UNION ALL
SELECT 'public.match_predictions'         AS table_name, COUNT(*) AS row_count FROM public.match_predictions
UNION ALL
SELECT 'public.match_predictions_v2'      AS table_name, COUNT(*) AS row_count FROM public.match_predictions_v2
UNION ALL
SELECT 'public.all_fixtures_schedule'     AS table_name, COUNT(*) AS row_count FROM public.all_fixtures_schedule
ORDER BY table_name;

-- 1B. Breakdown of public.all_fixtures_schedule by competition_code
SELECT
  competition_code,
  COUNT(*) AS row_count
FROM public.all_fixtures_schedule
GROUP BY competition_code
ORDER BY competition_code;

-- 1C. Protected tables (MUST remain completely unchanged)
SELECT 'public.teams'                   AS table_name, COUNT(*) AS row_count FROM public.teams
UNION ALL
SELECT 'public.fixtures'                AS table_name, COUNT(*) AS row_count FROM public.fixtures
UNION ALL
SELECT 'public.team_trajectories'       AS table_name, COUNT(*) AS row_count FROM public.team_trajectories
UNION ALL
SELECT 'public.relegated_replacements'  AS table_name, COUNT(*) AS row_count FROM public.relegated_replacements
UNION ALL
SELECT 'dev.players'                    AS table_name, COUNT(*) AS row_count FROM dev.players
UNION ALL
SELECT 'dev.player_season_aggregates'   AS table_name, COUNT(*) AS row_count FROM dev.player_season_aggregates
UNION ALL
SELECT 'dev.player_fixture_stats'       AS table_name, COUNT(*) AS row_count FROM dev.player_fixture_stats
UNION ALL
SELECT 'dev.player_ratings'             AS table_name, COUNT(*) AS row_count FROM dev.player_ratings
ORDER BY table_name;


-- =============================================================================
-- STEP 2: TRANSACTIONAL PURGE
-- Review Step 1 output, then execute this transaction block in Supabase SQL Editor.
-- =============================================================================

BEGIN;

-- Truncate the 6 corrupted / stale tables
TRUNCATE TABLE
  public.match_raw_stats,
  public.team_raw_stats,
  public.team_tactical_profiles,
  public.team_tactical_profiles_v2,
  public.match_predictions,
  public.match_predictions_v2;

-- Remove only shifted-season (+2y) API-Football cup & European rows; keep PL & CL
DELETE FROM public.all_fixtures_schedule
WHERE competition_code IN ('FA', 'EFL', 'UEL', 'UECL');

COMMIT;


-- =============================================================================
-- STEP 3: POST-PURGE VERIFICATION
-- Expected results:
--   - 0 rows in all 6 truncated tables.
--   - 0 rows for FA, EFL, UEL, UECL in public.all_fixtures_schedule;
--     PL and CL row counts IDENTICAL to Step 1B.
--   - All protected public.* and dev.* table counts IDENTICAL to Step 1C.
-- =============================================================================

-- 3A. Confirm 0 rows in the 6 truncated tables
SELECT 'public.match_raw_stats'           AS table_name, COUNT(*) AS row_count FROM public.match_raw_stats
UNION ALL
SELECT 'public.team_raw_stats'            AS table_name, COUNT(*) AS row_count FROM public.team_raw_stats
UNION ALL
SELECT 'public.team_tactical_profiles'    AS table_name, COUNT(*) AS row_count FROM public.team_tactical_profiles
UNION ALL
SELECT 'public.team_tactical_profiles_v2' AS table_name, COUNT(*) AS row_count FROM public.team_tactical_profiles_v2
UNION ALL
SELECT 'public.match_predictions'         AS table_name, COUNT(*) AS row_count FROM public.match_predictions
UNION ALL
SELECT 'public.match_predictions_v2'      AS table_name, COUNT(*) AS row_count FROM public.match_predictions_v2
ORDER BY table_name;

-- 3B. Confirm only PL and CL remain in public.all_fixtures_schedule (0 FA/EFL/UEL/UECL)
SELECT
  competition_code,
  COUNT(*) AS row_count
FROM public.all_fixtures_schedule
GROUP BY competition_code
ORDER BY competition_code;

-- 3C. Confirm protected tables are completely unchanged
SELECT 'public.teams'                   AS table_name, COUNT(*) AS row_count FROM public.teams
UNION ALL
SELECT 'public.fixtures'                AS table_name, COUNT(*) AS row_count FROM public.fixtures
UNION ALL
SELECT 'public.team_trajectories'       AS table_name, COUNT(*) AS row_count FROM public.team_trajectories
UNION ALL
SELECT 'public.relegated_replacements'  AS table_name, COUNT(*) AS row_count FROM public.relegated_replacements
UNION ALL
SELECT 'dev.players'                    AS table_name, COUNT(*) AS row_count FROM dev.players
UNION ALL
SELECT 'dev.player_season_aggregates'   AS table_name, COUNT(*) AS row_count FROM dev.player_season_aggregates
UNION ALL
SELECT 'dev.player_fixture_stats'       AS table_name, COUNT(*) AS row_count FROM dev.player_fixture_stats
UNION ALL
SELECT 'dev.player_ratings'             AS table_name, COUNT(*) AS row_count FROM dev.player_ratings
ORDER BY table_name;
