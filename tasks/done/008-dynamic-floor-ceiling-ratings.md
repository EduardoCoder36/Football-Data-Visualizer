# 008 — Dynamic Floor & Ceiling Ratings

## Goal
Replace the hardcoded `STATIC_QUALITY_ANCHORS` dictionary in `scripts/compute_tactical_profiles_v2.py` with a dynamic, statistics-driven calculation for each club's `floor` and `ceiling` ratings on a `[50, 100]` Premier League scale. This ensures team quality baselines evolve automatically as match data accumulates, feed directly into the V2 match prediction engine (`scripts/sync_upcoming_predictions_v2.py`), and surface on the `/v2` Predictions page.

---

## User Flow

1. **Stats Ingestion & Profile Computation (`compute_tactical_profiles_v2.py`)**
   - When the V2 tactical profile pipeline runs, it reads current-season team aggregates (`team_raw_stats`) and current-season per-match `xG` / `xGA` history (as far back as available in the current season).
   - For each club, it computes:
     - **Dynamic Floor** from two inputs:
       1. **Worst single-match performance** in the rolling current season (lowest single-match `xG` / highest single-match `xGA`).
       2. **Rolling current-season accumulated `xGA`** (higher `xGA` conceded lowers the floor; lower `xGA` raises it).
     - **Dynamic Ceiling** from the inverse two inputs:
       1. **Best single-match performance** in the rolling current season (highest single-match `xG` / lowest single-match `xGA`).
       2. **Rolling current-season accumulated `xG`** (higher `xG` created raises the ceiling).
   - Both `floor` and `ceiling` are mapped onto a `[50.0, 100.0]` scale (representing Premier League hard bounds, without forcing teams to touch `50` or `100`) and constrained so `50.0 <= floor <= ceiling <= 100.0`.

2. **Promoted Clubs & Small-Sample Handling**
   - Newly promoted clubs (or any club with `0` current-season matches) start at the default baseline of `floor = 50.0` and `ceiling = 70.0`.
   - As `matches_played` increases during the season, each club's rating smoothly transitions from the `[50.0, 70.0]` prior toward its live stats-driven `floor` and `ceiling`.

3. **Prediction Sync (`sync_upcoming_predictions_v2.py`)**
   - Reads the updated `floor`, `ceiling`, and recalculated `chaos_index` from `team_tactical_profiles_v2`.
   - Recomputes `prob_home`, `prob_draw`, `prob_away`, `tactical_delta`, `chaos_rating`, `home_floor`, `home_ceiling`, `away_floor`, and `away_ceiling` for all upcoming/unlocked fixtures.
   - Preserves already-locked fixtures (`FINISHED`, `AWARDED`, `IN_PLAY`, `PAUSED`, or fixtures with recorded scores) untouched.

4. **Predictions Page (`/v2`)**
   - Displays the dynamically calculated `Floor X - Ceil Y` badges and updated match probabilities on `V2MatchCard` for upcoming gameweeks, with no manual anchor edits required.

---

## Technical Notes

- **Primary Pipeline Files:**
  - [`scripts/compute_tactical_profiles_v2.py`](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py):
    - Remove `STATIC_QUALITY_ANCHORS` and `get_static_quality_anchors()`.
    - Add dynamic `floor` and `ceiling` calculation bounded to `[50.0, 100.0]` with early-season shrinkage toward `[50.0, 70.0]`.
    - Keep `chaos_index` formula (`0.40 * atk_perimeter_chaos + 0.30 * (100.0 - def_perimeter_suppression) + 0.30 * (ceiling - floor).abs()`) compatible with the `[50.0, 100.0]` bounds.
  - [`scripts/sync_upcoming_predictions_v2.py`](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_upcoming_predictions_v2.py):
    - Verify `compute_match_probabilities()` and `rating_edge` / `floor` / `ceiling` weighting behave accurately with `[50.0, 100.0]` inputs.
    - Keep locked pre-match predictions immutable.
- **Data Sources & Schema Constraint (`.agent/rules/splitpitch.md`):**
  - Do **not** alter Supabase table schemas or migrations without explicit user confirmation.
  - Current-season cumulative `npxg` / `npxga` and `matches_played` are already available in `team_raw_stats`.
  - Per-match `xG` / `xGA` extremes (worst and best single-match values for the current season) should be queried from existing per-match records in `match_raw_stats` (or derived from Understat match history during ingestion) without adding new database columns unless explicitly approved.
- **Frontend Consumers (Read-Only):**
  - [`app/v2/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx)
  - [`components/models/V2MatchCard.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx)
  - Both already consume `home_floor`, `home_ceiling`, `away_floor`, `away_ceiling`, and `team_tactical_profiles_v2` fields dynamically.
- **Calibration Check:**
  - Use [`scripts/backtest_predictions.py`](file:///d:/Projects/Football-Data-Visualizer/scripts/backtest_predictions.py) to verify probability calibration after switching from static `[35, 95]` anchors to dynamic `[50, 100]` ratings.

---

## Acceptance Criteria

- [ ] `STATIC_QUALITY_ANCHORS` is removed from `scripts/compute_tactical_profiles_v2.py`; no club's `floor` or `ceiling` is hardcoded.
- [ ] `floor` is dynamically calculated from (1) worst single-match `xG`/`xGA` in the rolling current season and (2) rolling current-season accumulated `xGA`.
- [ ] `ceiling` is dynamically calculated from (1) best single-match `xG`/`xGA` in the rolling current season and (2) rolling current-season accumulated `xG`.
- [ ] All computed `floor` and `ceiling` values satisfy `50.0 <= floor <= ceiling <= 100.0`.
- [ ] Promoted clubs / teams with `0` current-season matches default to `floor = 50.0` and `ceiling = 70.0`, and smoothly blend toward stats-driven ratings as `matches_played` increases.
- [ ] Running `scripts/compute_tactical_profiles_v2.py` updates `team_tactical_profiles_v2` in Supabase without any database schema changes.
- [ ] Running `scripts/sync_upcoming_predictions_v2.py` recalculates `match_predictions_v2` for upcoming fixtures using the dynamic `floor` and `ceiling` values while preserving locked (`FINISHED` / `IN_PLAY` / `PAUSED` / `AWARDED`) match rows.
- [ ] The `/v2` Predictions page (`V2MatchCard`) displays the updated dynamic `Floor` and `Ceil` values and match probabilities for upcoming fixtures.
