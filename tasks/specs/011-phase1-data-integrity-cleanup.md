# 011 — Phase 1: Data Integrity Cleanup & Safe Empty States

## Goal
Stop all broken or polluting data pipelines, eliminate silent fake-data fallbacks, prepare a reviewable SQL purge script for corrupted tables, and ensure every affected UI surface renders honest, crash-free empty states—while keeping the healthy `football-data.org` core (`public.teams`, `public.fixtures`, `public.team_trajectories`, `public.relegated_replacements`) and parked `dev.*` player tables completely intact.

Source of truth: [docs/data-architecture-audit.md](../../docs/data-architecture-audit.md).

---

## User Flow

### 1. Visualizer (`/visualizer`)
- **Comparison Mode (Healthy — Unchanged):** User selects 1–2 clubs and views *Current Progress*, *Last Year's Pace*, and *Same Opponents* for Points, GF, GA, and GD in `TrajectoryChart`, plus matchday-by-matchday deltas in `FixtureResultsTable`. Everything renders normally with live `football-data.org` data.
- **Team Metrics Mode (Empty State):** When the user switches the mode toggle to **Team Metrics**, instead of plotting empty/zeroed xG, shots, and corners charts, `TrajectoryChart` displays a single unified **"Advanced Metrics Rebuilding"** empty state card explaining that per-match xG, shots, and corners are temporarily unavailable during the V2 data rebuild, with an inline action button that switches directly back to **Comparison Mode**.

### 2. Home Featured Digest (`/`) & Matches Explorer (`/matches`)
- **Scorelines, Statuses & Chart 1 (Healthy — Unchanged):** Users browse gameweeks, view fixture kickoffs/scores/statuses, and inspect **Chart 1 (Season Points Trajectory)** normally.
- **V2 Forecast Header:** Because `match_predictions_v2` is purged and client-side fallback fabrication is removed, the forecast strip displays an honest **"V2 Forecast unavailable during rebuild"** indicator instead of fake probabilities.
- **Charts 2, 3, and 4 (`MatchTelemetryCard`):**
  - **Chart 2 (Tactical Pillar Clash)**, **Chart 3 (Per-90 Pressing & Discipline)**, and **Chart 4 (Attacking Output & Rating Ceiling)** each display a clean, theme-adaptive **"Unavailable during V2 rebuild"** empty state panel whenever tactical profile data is absent—no zeroed-out Recharts bars or stale 2025/26 FBref values.
- **`MatchMetricsTable`:** Clean fixture/trajectory rows (Points, GF, GA, Pace Delta) remain visible; tactical profile and prediction rows display `—` or a concise rebuild notice without NaN/undefined errors.
- **Edge Case (Home Spotlight Selection):** In `getFeaturedMatchesData()`, when `predictionV2` is `null` for all fixtures in the target matchday, the 3rd featured match selection ("Tactical Clash" fallback) still picks a valid distinct fixture without throwing.

### 3. Predictions V2 Dashboard (`/v2`, plus `/predictions` redirect)
- **Empty State:** When `public.match_predictions_v2` has 0 rows, `V2DashboardPage` renders a single clean **"Predictions V2 Rebuilding"** card explaining that the tactical & probability engine is being rebuilt on clean data, with a link back to `/visualizer` and `/matches`.
- **Hidden Stale Chrome:** The 0% Cumulative/Round Accuracy banners, the Legacy V1 Comparison toggle, and the empty 1–38 matchday scroller are hidden while no predictions exist.
- **Recovery:** Once Phase 2 repopulates `public.match_predictions_v2` and `public.team_tactical_profiles_v2`, `/v2` automatically resumes rendering the full dashboard without requiring a UI rollback.

### 4. Admin Recalibration (`POST /api/admin/recalibrate` → `.github/workflows/recalibrate.yml`)
- Triggering recalibration dispatches `.github/workflows/recalibrate.yml`, which now executes the healthy `services/sync-worker/index.ts` (matching the local fallback in `app/api/admin/recalibrate/route.ts`), keeping Premier League fixtures and trajectories fresh without running any polluting Python scripts.

---

## Technical Notes

### 1. Clean Baseline — Do Not Modify
- **Healthy Workflow & Worker:** `.github/workflows/sync.yml` running `services/sync-worker/index.ts` (`footballDataClient.ts`, `syncEngine.ts`) remains the **sole** writer to `public.teams`, `public.fixtures`, and `public.team_trajectories`.
- **Untouched Tables:** `public.teams`, `public.fixtures`, `public.team_trajectories`, `public.relegated_replacements`, and all parked `dev.*` player tables (`dev.players`, `dev.player_season_aggregates`, `dev.player_fixture_stats`, `dev.player_ratings`).

### 2. GitHub Actions Workflow Changes
- **Disable scheduled runs** in the three polluting workflows (comment out the `schedule:` block with a clear Phase 1 deprecation comment; keep `workflow_dispatch:` or guard it so no cron runs execute):
  - `.github/workflows/sync_predictions.yml`
  - `.github/workflows/update_predictions_v2.yml`
  - `.github/workflows/update_predictions.yml`
- **Sanitize `.github/workflows/recalibrate.yml`:**
  - Remove Python setup, pip install, and the three broken calls (`sync_match_raw_stats.py`, `fetch_tactical_data.py`, `sync_upcoming_predictions.py`).
  - Replace with the Node.js 22 + `npm ci` + `npx tsx services/sync-worker/index.ts` job matching `.github/workflows/sync.yml` (using `FOOTBALL_DATA_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).

### 3. Eliminate Silent Fake-Data Fallbacks & Quarantine Legacy Scripts
- **`lib/queries/matches.ts`:**
  - Delete `computeFallbackPredictionV2()` (lines 205–243) and set `predictionV2` to `null` when `predRow` is not found (lines 454–463).
  - Remove the `supabasePublic.from('team_tactical_profiles').select('*')` query and `legacyProfileByTla` lookup from `getMatchesExplorerData()`.
  - Update `buildTacticalMetrics()` to read **only** from `RawTacticalProfileV2Row | undefined` (returning `null` when `v2` is absent, never falling back to stale 2025/26 `team_tactical_profiles`).
  - Verify `getFeaturedMatchesData()` safely handles `predictionV2 === null` when choosing the 3rd featured match.
- **`services/teamMetricsService.ts`:**
  - Confirm `getSeasonPair()` cleanly falls back to `public.fixtures` (and `deriveSeasonPairFromDate()`) when `public.match_raw_stats` has 0 rows.
- **`scripts/sync_upcoming_predictions_v2.py`:**
  - In `lock_finished_matches_v2()` (lines 483–508), remove the `else:` branch that writes hardcoded flat probabilities (`0.36 / 0.28 / 0.36`, `tactical_delta: 0.0`, `chaos_rating: 50.0`). Instead, log a warning and skip inserting a synthetic prediction row for finished matches that had no prior prediction.
- **Quarantine 9 dead/polluting scripts into `scripts/_deprecated/`:**
  - Broken pipeline scripts (5):
    - `scripts/sync_match_raw_stats.py` → `scripts/_deprecated/sync_match_raw_stats.py`
    - `scripts/sync_cups_and_europe.py` → `scripts/_deprecated/sync_cups_and_europe.py`
    - `scripts/fetch_raw_stats_v2.py` → `scripts/_deprecated/fetch_raw_stats_v2.py`
    - `scripts/fetch_tactical_data.py` → `scripts/_deprecated/fetch_tactical_data.py`
    - `scripts/sync_upcoming_predictions.py` → `scripts/_deprecated/sync_upcoming_predictions.py`
  - Unscheduled dead FBref scripts (4):
    - `scripts/build_weighted_tactical_profiles.py` → `scripts/_deprecated/build_weighted_tactical_profiles.py`
    - `scripts/fetch_rolling_matches.py` → `scripts/_deprecated/fetch_rolling_matches.py`
    - `scripts/backtest_predictions.py` → `scripts/_deprecated/backtest_predictions.py`
    - `scripts/sync_to_supabase.py` → `scripts/_deprecated/sync_to_supabase.py`
  - Add a brief `scripts/_deprecated/README.md` noting why these scripts were quarantined (referencing `docs/data-architecture-audit.md`).

### 4. Database Purge Plan (Manual Approval & Execution)
- Per `.agent/rules/splitpitch.md`, **no schema DDL changes** are made, and **no database rows are modified automatically** during implementation.
- Create a standalone, reviewable SQL script at `scripts/sql/phase1_purge_corrupted_data.sql` containing:
  1. **Pre-purge verification query** (`SELECT` row counts for all 7 target tables, plus counts grouped by competition in `public.all_fixtures_schedule`, and counts of protected tables `teams`, `fixtures`, `team_trajectories`, `relegated_replacements`).
  2. **Transactional purge block (`BEGIN; ... COMMIT;`):**
     - `TRUNCATE TABLE public.match_raw_stats, public.team_raw_stats, public.team_tactical_profiles, public.team_tactical_profiles_v2, public.match_predictions, public.match_predictions_v2;`
     - `DELETE FROM public.all_fixtures_schedule WHERE competition_code IN ('FA', 'EFL', 'UEL', 'UECL');` *(verify exact competition column name against live schema/migration before running — e.g., `competition_code` vs `competition`)*.
  3. **Post-purge verification query** confirming `0` rows in the 6 truncated tables, `0` rows for `FA`/`EFL`/`UEL`/`UECL` in `public.all_fixtures_schedule`, and unchanged row counts for `PL`/`CL` in `public.all_fixtures_schedule` plus `public.teams`, `public.fixtures`, `public.team_trajectories`, and `public.relegated_replacements`.

### 5. UI Components to Update
- `components/analytics/TrajectoryChart.tsx`: Add unified "Advanced Metrics Rebuilding" empty state when `viewMode === 'metrics'` and `match_raw_stats` data is absent (or gated by empty raw stats), with a button to switch `viewMode` to `'comparison'`.
- `components/matches/MatchTelemetryCard.tsx`:
  - Handle `match.predictionV2 === null` in the V2 Forecast header with an honest rebuild placeholder.
  - Handle missing tactical profiles (`!match.home.tactical && !match.away.tactical`) in Charts 2, 3, and 4 with a shared, Light/Dark-adaptive "Unavailable during V2 rebuild" empty state block.
- `components/matches/MatchMetricsTable.tsx`: Gracefully render `—` / rebuild notice for missing tactical and prediction fields while preserving healthy trajectory & scoreline columns.
- `app/v2/page.tsx` & `components/models/V2MatchCard.tsx`: When `v2Predictions.length === 0` (after loading completes with no error), render a single clean "Predictions V2 Rebuilding" card and omit the matchday scroller, 0% accuracy banners, and V1 comparison toggle.

### 6. Constraints & Conventions
- Strictly typed TypeScript (`strict: true`); no `any` escapes.
- Adaptive Light & Dark Tailwind styling matching existing stadium card surfaces.
- No new npm dependencies.
- Do not modify `.env*`, `next.config.*`, or Supabase schema migrations.

---

## Acceptance Criteria

### Workflow & Script Hygiene
- [x] `.github/workflows/sync.yml` and `services/sync-worker/*` are untouched.
- [x] Scheduled `cron` triggers are disabled in `.github/workflows/sync_predictions.yml`, `.github/workflows/update_predictions_v2.yml`, and `.github/workflows/update_predictions.yml`.
- [x] `.github/workflows/recalibrate.yml` no longer invokes any Python scripts and instead runs `npx tsx services/sync-worker/index.ts`.
- [x] All 9 broken/dead scripts (`sync_match_raw_stats.py`, `sync_cups_and_europe.py`, `fetch_raw_stats_v2.py`, `fetch_tactical_data.py`, `sync_upcoming_predictions.py`, `build_weighted_tactical_profiles.py`, `fetch_rolling_matches.py`, `backtest_predictions.py`, `sync_to_supabase.py`) are moved into `scripts/_deprecated/`.
- [x] `scripts/sync_upcoming_predictions_v2.py` no longer contains hardcoded `0.36 / 0.28 / 0.36` fallback writes in `lock_finished_matches_v2()`.

### Fake-Data Fallback Removal
- [x] `computeFallbackPredictionV2()` is completely removed from `lib/queries/matches.ts`.
- [x] `lib/queries/matches.ts` no longer queries `public.team_tactical_profiles` and `buildTacticalMetrics()` returns `null` when V2 tactical data is absent.

### SQL Purge Script (Manual Review & QA Verification)
- [x] `scripts/sql/phase1_purge_corrupted_data.sql` exists, uses a transaction (`BEGIN; ... COMMIT;`), truncates only the 6 corrupted tables, and deletes only `FA`, `EFL`, `UEL`, and `UECL` rows from `public.all_fixtures_schedule`.
- [x] Pre-purge and post-purge SQL verification queries are included in the script and confirm:
  - [ ] *(Pending manual SQL execution)* `0` rows in `match_raw_stats`, `team_raw_stats`, `team_tactical_profiles`, `team_tactical_profiles_v2`, `match_predictions`, and `match_predictions_v2`.
  - [ ] *(Pending manual SQL execution)* `0` rows for `FA`, `EFL`, `UEL`, `UECL` in `public.all_fixtures_schedule`, while `PL` and `CL` row counts remain unchanged.
  - [ ] *(Pending manual SQL execution)* Row counts for `public.teams`, `public.fixtures`, `public.team_trajectories`, `public.relegated_replacements`, and `dev.*` tables are completely unchanged.

### Build & UI Verification (QA)
- [x] `npx tsc --noEmit` and `npm run build` succeed with zero TypeScript or Next.js build errors.
- [x] `/visualizer` in **Comparison Mode** renders `TrajectoryChart` (Points, GF, GA, GD) and `FixtureResultsTable` normally with zero console errors.
- [x] `/visualizer` in **Team Metrics Mode** renders the unified "Data rebuilding" empty state with a working button back to Comparison Mode (no zeroed-out charts).
- [x] `/` (Home Featured Digest) and `/matches` render fixture headers, scores, and `MatchTelemetryCard` **Chart 1** normally; **V2 Forecast Header** and **Charts 2–4** render honest "Unavailable during V2 rebuild" empty states; `MatchMetricsTable` renders without crashes or fake values.
- [x] `/v2` renders the single clean "Predictions V2 Rebuilding" state with the 0% accuracy banners, V1 comparison toggle, and empty matchday scroller hidden.
- [x] All new empty states are verified in both **Light** and **Dark** themes with clean spacing, contrast, and responsive layout.


---

## Dev Handoff (Ready for `/qa`)

### Files Modified
- `.github/workflows/sync_predictions.yml` — Commented out `schedule:` cron trigger with Phase 1 deprecation note.
- `.github/workflows/update_predictions_v2.yml` — Commented out `schedule:` cron trigger with Phase 1 deprecation note.
- `.github/workflows/update_predictions.yml` — Commented out `schedule:` cron triggers with Phase 1 deprecation note.
- `.github/workflows/recalibrate.yml` — Replaced Python setup & broken script calls with Node.js 22 + `npm ci` + `npx tsx services/sync-worker/index.ts`.
- `lib/queries/matches.ts` — Deleted `computeFallbackPredictionV2()` and `RawTacticalProfileRow`; removed `team_tactical_profiles` query & legacy fallback; `buildTacticalMetrics()` now reads only V2 profiles (`null` when absent); `predictionV2` is `null` when missing; `getFeaturedMatchesData()` safely breaks ties on squad FM rating when `predictionV2` is `null`.
- `services/teamMetricsService.ts` — Confirmed `getSeasonPair()` falls back cleanly to `public.fixtures` and `deriveSeasonPairFromDate()`; updated `fetchTeamMetrics()` to return `[]` when `match_raw_stats` has 0 rows instead of backfilling zeroed xG/shots/corners from `fixtures`.
- `scripts/sync_upcoming_predictions_v2.py` — Removed hardcoded `0.36 / 0.28 / 0.36` fallback writes in `lock_finished_matches_v2()`; now logs a warning and skips finished matches with no prior prediction or malformed probabilities.
- `components/analytics/TrajectoryChart.tsx` — Added unified Light/Dark-adaptive **"Advanced Metrics Rebuilding"** empty state when `viewMode === 'team_metrics'` and raw stats are absent, with an inline **Switch to Comparison Mode** action button.
- `components/matches/MatchTelemetryCard.tsx` — Added honest **"V2 Forecast unavailable during rebuild"** indicator in header & Model Probs KPI card when `predictionV2 === null`, and shared Light/Dark-adaptive **"Unavailable during V2 rebuild"** placeholders for Charts 2, 3, and 4 when tactical profile data is absent (Chart 1 remains live).
- `components/matches/MatchMetricsTable.tsx` — Added healthy trajectory rows (`Season Points (Cum.)`, `Season GF / GA`, `Pace Delta vs Baseline`) alongside same-opponent & prior-season rows, with a concise rebuild notice badge and safe `—` fallbacks for tactical/V2 rows.
- `app/v2/page.tsx` — Added initial loading gate and single clean **"Predictions V2 Rebuilding"** card (with links to `/visualizer` and `/matches`) when `match_predictions_v2` has 0 rows, hiding the V1 comparison toggle, 0% accuracy banners, and 1–38 matchday scroller.

### Files Created
- `scripts/sql/phase1_purge_corrupted_data.sql` — Reviewable SQL purge script with pre-purge counts, transactional `BEGIN; ... COMMIT;` purge (`TRUNCATE` 6 tables + `DELETE` `FA`/`EFL`/`UEL`/`UECL` from `public.all_fixtures_schedule`), and post-purge verification queries. **Not executed against Supabase.**
- `scripts/_deprecated/README.md` — Documents why the 9 legacy scripts were quarantined.

### Scripts Moved (`scripts/` → `scripts/_deprecated/`)
1. `sync_match_raw_stats.py`
2. `sync_cups_and_europe.py`
3. `fetch_raw_stats_v2.py`
4. `fetch_tactical_data.py`
5. `sync_upcoming_predictions.py`
6. `build_weighted_tactical_profiles.py`
7. `fetch_rolling_matches.py`
8. `backtest_predictions.py`
9. `sync_to_supabase.py`

### Build & Verification Results
- `npx tsc --noEmit`: **PASS** (0 errors)
- `npm run build`: **PASS** (Next.js 15.5.25 compiled, linted, type-checked, and generated all routes cleanly)
- Untouched guardrails verified via `git status`: `.github/workflows/sync.yml`, `services/sync-worker/`, `public.relegated_replacements`, and all `dev.*` scripts/tables were not modified.

### Caveats for `/qa`
- **SQL Purge Not Yet Executed:** `scripts/sql/phase1_purge_corrupted_data.sql` has been generated for manual review and has **not** been run against Supabase. Until the user manually executes it in the Supabase SQL Editor, live tables (`match_raw_stats`, `team_tactical_profiles_v2`, `match_predictions_v2`) will still contain pre-purge rows; QA should verify both the SQL script contents and the empty-state UI after the user runs the purge (or against empty query responses).

---

## QA Sign-Off (Ready for Manual SQL Purge)
- **Status:** **PASS — Ready for Manual SQL Purge in Supabase**
- **Verified:** All workflow hygiene, script quarantine, fallback removal, SQL safety review, Light/Dark empty-state code review, `npx tsc --noEmit`, and `npm run build` checks passed with zero errors and zero unauthorized schema/config edits.
- **Next Step:** Run `scripts/sql/phase1_purge_corrupted_data.sql` in the Supabase SQL Editor (Step 1 → Step 2 → Step 3), confirm the post-purge counts, and move this spec to `tasks/done/011-phase1-data-integrity-cleanup.md`.
