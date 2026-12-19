# SplitPitch Architecture & Data-Quality Audit

> **Audit Mode:** Read-only code, workflow, and schema inspection (no code, SQL schemas, or workflows modified).  
> **Scope:** Deep dive on **match data, graphs/visualisations, and predictions**. Player stats are parked as a placeholder and briefly documented below for completeness.

---

## Executive Summary

SplitPitch currently runs **five GitHub Actions workflows** feeding **ten match/prediction Postgres tables** (plus four parked player tables in the `dev` schema). Only the core Premier League schedule, results, and points/goals trajectory layer (`teams`, `fixtures`, `relegated_replacements`, `team_trajectories` via `football-data.org`) is clean and trustworthy today.

Every advanced metric graph (`xG`, `aXG`, shots, corners), tactical profile (`V1` and `V2`), multi-competition fatigue adjustment, and match prediction (`V1` and `V2`) is currently **Degraded or Broken** due to four root causes:
1. **Blocked / down upstream scrapers:** `FBref` (V1 pipeline) and `Understat` (V2 `team_raw_stats` pipeline) fail or are blocked in CI, leaving `team_tactical_profiles`, `team_raw_stats`, and `team_tactical_profiles_v2` stale or dead.
2. **Unusable API-Football free-tier workarounds:** `sync_match_raw_stats.py` hardcodes `season=2024` and matches 2026/27 fixtures by `(home_team, away_team)`, pulling **2024/25 match stats for 2026/27 games**.
3. **Silent synthetic/fake data generation:** When API-Football lacks a fixture (promoted clubs, rate limits, or missing rows), `sync_match_raw_stats.py` silently invents deterministic MD5-hashed fake xG, possession, shots, passes, corners, fouls, and cards with no `is_synthetic` flag.
4. **Time-shifted cup fixtures:** `sync_cups_and_europe.py` falls back to API-Football `season=2024` and shifts all FA Cup, EFL Cup, UEL, and UECL dates forward by **+2 years** into `all_fixtures_schedule`, corrupting rest/fatigue calculations in `sync_upcoming_predictions_v2.py`.

---

## 1. End-to-End Data Flow (Source → Postgres → UI)

### A. Match Data, Visualisations & Predictions

| Frontend Component / Graph (Route) | Supabase Table(s) & Key Columns Read | Sync Script & GitHub Action | External Data Source |
| :--- | :--- | :--- | :--- |
| **`TrajectoryChart` — Comparison Mode** (`app/visualizer/page.tsx` → `components/analytics/TrajectoryChart.tsx`)<br>Plots *Current Progress*, *Last Year's Pace*, and *Same Opponents* for Points, GF, GA, GD | `public.teams` (`id, name, short_name, tla, crest_url, is_promoted`)<br>`public.fixtures` (`id, season, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score`)<br>`public.team_trajectories` (`team_id, season, games_played, is_completed, cumulative_points, cumulative_goals_for, cumulative_goals_against, baseline_*, same_opponent_*`) | `services/sync-worker/index.ts` (`syncEngine.ts`) via `.github/workflows/sync.yml` (daily 23:00 UTC + hourly Sat/Sun 13–20 UTC).<br>*Also overwritten by* `scripts/sync_match_raw_stats.py` (`recalculate_cumulative_trajectories`) in `sync_predictions.yml`, `update_predictions_v2.yml`, `recalibrate.yml`. | **football-data.org v4** (`/competitions/PL/matches`) |
| **`TrajectoryChart` — Team Metrics Mode** (`app/visualizer/page.tsx` → `services/teamMetricsService.ts`)<br>Plots *Cum. xG, Cum. aXG, Goals Scored, Goals Conceded, Points, Shots on Target, Shots Off Target, Corners* + prior-season & same-opponent baselines | `public.match_raw_stats` (`fixture_id, season, match_date, team_name, opponent_name, is_home, goals, expected_goals, possession_pct, shots_total, shots_on_target, shots_off_target, shots_blocked, corners`)<br>`public.fixtures` (backfill for finished matches missing raw stats)<br>`public.teams`, `public.relegated_replacements` | `scripts/sync_match_raw_stats.py` via `.github/workflows/sync_predictions.yml` (daily 04:00 UTC), `.github/workflows/update_predictions_v2.yml` (daily 06:00 UTC), and `.github/workflows/recalibrate.yml` (manual). | **API-Football v3** (`/fixtures?league=39&season=2024` + `/fixtures/statistics`) + **Synthetic MD5 Fallback Generator** |
| **`FixtureResultsTable`** (`app/visualizer/page.tsx` → `components/analytics/FixtureResultsTable.tsx`)<br>Matchday-by-matchday results, HT scores, last-season GW & equivalent-fixture points deltas | `public.fixtures` (`id, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score, half_time_home_score, half_time_away_score`)<br>`public.teams` (`id, name, crest_url`)<br>`public.relegated_replacements` (`promoted_team_id, relegated_team_id, season`) | `services/sync-worker/index.ts` via `.github/workflows/sync.yml`.<br>(`relegated_replacements` & `teams.is_promoted` are manually seeded.) | **football-data.org v4** (`/competitions/PL/matches`) |
| **`MatchTelemetryCard` — Chart 1: Season Points Trajectory** (`app/page.tsx` Featured Digest & `app/matches/page.tsx` → `lib/queries/matches.ts`) | `public.fixtures`, `public.teams`, `public.team_trajectories` (`games_played, cumulative_points, baseline_points, cumulative_goals_for, cumulative_goals_against`) | `services/sync-worker/index.ts` (`sync.yml`) + `sync_match_raw_stats.py` | **football-data.org v4** |
| **`MatchTelemetryCard` — Chart 2: Tactical Pillar Clash & Chart 3: Per-90 Pressing & Discipline** (`app/page.tsx`, `app/matches/page.tsx`) | `public.team_tactical_profiles` (`possession, score_control, score_transition, score_direct, tkl_int_p90, crosses_p90, fouls_p90, yellow_cards, archetype, floor, ceiling, chaos_index`)<br>`public.team_tactical_profiles_v2` (`matches_played, possession_proxy, atk_*, def_*, floor, ceiling, chaos_index`) | **V1:** `scripts/fetch_tactical_data.py` via `recalibrate.yml` (manual) / `sync_to_supabase.py`<br>**V2:** `scripts/fetch_raw_stats_v2.py` → `scripts/compute_tactical_profiles_v2.py` via `update_predictions_v2.yml` (daily 06:00 UTC) | **V1:** `soccerdata` **FBref** (hardcoded `2025-2026`)<br>**V2:** **Understat** (`getLeagueData`, `getMatchData`), `soccerdata` **MatchHistory**, and **`match_raw_stats`** (API-Football/synthetic xG) |
| **`MatchTelemetryCard` — Chart 4: Attacking Output & Rating Ceiling** (`app/page.tsx`, `app/matches/page.tsx`) | `public.team_trajectories` (`cumulative_goals_for, cumulative_goals_against`)<br>`public.team_tactical_profiles_v2` / `team_tactical_profiles` (`floor, ceiling`)<br>`dev.players` + `dev.player_ratings` (`overall_rating` for *Top FM OVR*) | `syncEngine.ts`, `compute_tactical_profiles_v2.py`, and parked player scripts | **football-data.org v4** + **Understat/API-Football/Synthetic** + **FPL/FBref** (parked) |
| **`MatchTelemetryCard` — V2 Forecast Header & `MatchMetricsTable`** (`app/page.tsx`, `app/matches/page.tsx`) | `public.match_predictions_v2` (`prob_home, prob_draw, prob_away, tactical_delta, chaos_rating`) — *silently falls back to client-side `computeFallbackPredictionV2()` if missing*<br>`public.fixtures` (`prior_home_score, prior_away_score, is_promoted_replacement` — **never populated**)<br>`public.team_tactical_profiles`, `public.team_tactical_profiles_v2`, `public.team_trajectories` | `scripts/sync_upcoming_predictions_v2.py` via `sync_predictions.yml` (04:00 UTC) and `update_predictions_v2.yml` (06:00 UTC) | **football-data.org v4** (PL/CL schedule) + **API-Football** (shifted 2024 cups via `all_fixtures_schedule`) + **Understat/Synthetic** (via `team_tactical_profiles_v2`) |
| **`V2DashboardPage` & `V2MatchCard` — V2 Forecasts, 4-Pillar Momentum Meters, Cumulative & Round Accuracy** (`app/v2/page.tsx`, `/predictions` redirects to `/v2`) | `public.match_predictions_v2` (`id, match_id, matchday, utc_date, status, home_team, away_team, home_score, away_score, prob_home, prob_draw, prob_away, tactical_delta, chaos_rating, home_floor, home_ceiling, away_floor, away_ceiling`)<br>`public.team_tactical_profiles_v2` (all 8 `atk_*`/`def_*` pillars, `floor, ceiling, chaos_index`) | `scripts/sync_upcoming_predictions_v2.py` (`sync_predictions.yml`, `update_predictions_v2.yml`)<br>`scripts/compute_tactical_profiles_v2.py` (`update_predictions_v2.yml`) | **football-data.org v4** + **Understat** + **API-Football (2024 shifted/synthetic)** |
| **`V2MatchCard` — Side-by-Side Legacy V1 Comparison Toggle** (`app/v2/page.tsx` → `showComparison=true`) | `public.match_predictions` (`id, gameweek, home_team, away_team, prob_home, prob_draw, prob_away, favored, clash_type, actual_score, actual_result`) | `scripts/sync_upcoming_predictions.py` via `.github/workflows/update_predictions.yml` (Mon 06:00 & Thu 14:00 UTC) and `recalibrate.yml` (manual) | `soccerdata` **FBref** (`2026-2027` schedule) + static local CSV `scripts/tactical_profiles_rolling_18m.csv` + `team_tactical_profiles` |

> **Unused legacy component:** `components/models/MatchPredictionCard.tsx` is orphaned (`app/predictions/page.tsx` redirects directly to `/v2`).  
> **Admin trigger endpoint:** `app/api/admin/recalibrate/route.ts` dispatches `.github/workflows/recalibrate.yml` (or runs `services/sync-worker/index.ts` locally if GitHub PAT env vars are unset).

---

### B. Parked Placeholder: Player Stats Location

Player intelligence is isolated in the **`dev` schema** (no GitHub Actions workflow currently automates it):
- **Tables:** `dev.players`, `dev.player_season_aggregates`, `dev.player_fixture_stats`, `dev.player_ratings` (documented in [docs/player_tables.md](file:///d:/Projects/Football-Data-Visualizer/docs/player_tables.md)).
- **Frontend:** `app/players/page.tsx`, `app/players/[id]/page.tsx`, `lib/queries/players.ts`, and `components/player/*` (`PlayerDirectoryClient`, `PlayerHeroHeader`, `AttributeGrid`, `RadarChart`, `SeasonTelemetryCard`, `RegenAvatar`). Note that `lib/queries/matches.ts` also reads `getPlayersList()` to show **Top FM OVR** on `MatchTelemetryCard`.
- **Scripts (manual/unscheduled):** `scripts/ingest-fpl-players.ts` (FPL API), `scripts/ingest_fbref_aggregates.py` (FBref), `scripts/enrich_player_season_aggregates.py`, `scripts/enrich_last_season_stats.py`, `scripts/scrape_last_season_stats.py`, `scripts/calculate_player_ratings.py`.

---

## 2. Data Quality & Health Classification

### Summary Matrix

| Script / Table | Classification | Primary Upstream Source | Automated Workflow(s) |
| :--- | :---: | :--- | :--- |
| `services/sync-worker/` (`index.ts`, `footballDataClient.ts`, `syncEngine.ts`) | **Good / Healthy** *(minor caveats)* | football-data.org v4 (`PL`) | `sync.yml` |
| `public.teams`, `public.fixtures`, `public.relegated_replacements`, `public.team_trajectories` | **Good / Healthy** *(with 3 unused columns on `fixtures`)* | football-data.org v4 (`PL`) | `sync.yml` (also mirrored by `sync_match_raw_stats.py`) |
| `scripts/sync_match_raw_stats.py` → `public.match_raw_stats` | **Degraded / Suspect** | API-Football v3 (hardcoded `season=2024`) + Synthetic MD5 generator | `sync_predictions.yml`, `update_predictions_v2.yml`, `recalibrate.yml` |
| `scripts/sync_cups_and_europe.py` → `public.all_fixtures_schedule` (FA, EFL, UEL, UECL rows) | **Degraded / Suspect** | API-Football v3 (`season=2024` shifted +2 years) | `sync_predictions.yml` |
| `scripts/sync_upcoming_predictions_v2.py` → `public.match_predictions_v2` & `public.all_fixtures_schedule` (PL, CL rows) | **Degraded / Suspect** *(schedule sync is Healthy; predictions are polluted by upstream V2 profiles & shifted cups)* | football-data.org v4 (`PL`, `CL`) + `team_tactical_profiles_v2` + `all_fixtures_schedule` | `sync_predictions.yml`, `update_predictions_v2.yml` |
| `scripts/compute_tactical_profiles_v2.py` → `public.team_tactical_profiles_v2` | **Degraded / Suspect** *(polluted by broken `team_raw_stats` & synthetic `match_raw_stats`)* | `public.team_raw_stats` + `public.match_raw_stats` | `update_predictions_v2.yml` |
| `scripts/fetch_raw_stats_v2.py` → `public.team_raw_stats` | **Broken / Dead** | Understat (`getLeagueData`, `getMatchData`) + `soccerdata.MatchHistory` | `update_predictions_v2.yml` |
| `scripts/fetch_tactical_data.py` → `public.team_tactical_profiles` | **Broken / Dead** | `soccerdata.FBref` (hardcoded `2025-2026`) | `recalibrate.yml` (manual) |
| `scripts/sync_upcoming_predictions.py` → `public.match_predictions` | **Broken / Dead** | `soccerdata.FBref` (`2026-2027`) + static CSV `tactical_profiles_rolling_18m.csv` | `update_predictions.yml`, `recalibrate.yml` |
| `scripts/build_weighted_tactical_profiles.py`, `fetch_rolling_matches.py`, `backtest_predictions.py`, `sync_to_supabase.py` | **Broken / Dead** | `soccerdata.FBref` / static CSVs | None (manual/legacy) |

---

### Detailed Audit of Every Degraded & Broken Item

#### 1. `scripts/sync_match_raw_stats.py` & `public.match_raw_stats` — **DEGRADED / SUSPECT**
- **File:** [scripts/sync_match_raw_stats.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_match_raw_stats.py) (lines 273–416, 470–572)
- **What is going wrong:**
  1. **Wrong season hardcoded (`season=2024`):** Line 476 fetches the API-Football fixture directory with `params={"league": 39, "season": 2024}` and builds `(home_team, away_team) -> api_fixture_id`. For every 2026/27 Premier League match between two clubs that were also in the 2024/25 PL, it fetches **2024/25 match statistics** and stores them under the 2026/27 `fixture_id` and `match_date` (while keeping 2026/27 `goals` from `all_fixtures_schedule`, creating mismatched goals vs. shots/xG!).
  2. **Silent synthetic/fake data generation:** Whenever API-Football does not return 2 team entries (e.g., fixtures involving promoted clubs like Coventry City, Hull City, Sunderland, Leeds United, or API quota exhaustion), lines 559–571 silently call `generate_calibrated_match_stats()` (lines 273–416). This invents fake `expected_goals`, `possession_pct`, `shots_*`, `passes_*`, `corners`, `fouls`, `yellow_cards`, `red_cards`, and `goalkeeper_saves` from an MD5 hash of `fixture_id` + `team_name`, with **zero provenance/synthetic flag** in `match_raw_stats`.
  3. **Duplicate trajectory writer:** Lines 608–870 (`recalculate_cumulative_trajectories`) also recalculate and overwrite `public.team_trajectories` and mirror to `dev.*`, competing with `services/sync-worker/syncEngine.ts`.
- **Polluted Graphs & Predictions:**
  - **`TrajectoryChart` (Team Metrics Mode):** Every advanced chart (`Cum. xG`, `Cum. aXG`, `Shots on Target`, `Shots Off Target`, `Corners`) and its prior-season / same-opponent baselines are a mix of 2024/25 stats and MD5-fabricated numbers.
  - **`compute_tactical_profiles_v2.py` → `team_tactical_profiles_v2`:** Reads `match_raw_stats.expected_goals` (lines 121–178) to compute single-match best/worst xG extremes for `floor`, `ceiling`, and `chaos_index`.
  - **`match_predictions_v2` & `MatchTelemetryCard`:** Inherits polluted `floor`, `ceiling`, and `chaos_index`.

#### 2. `scripts/sync_cups_and_europe.py` & `public.all_fixtures_schedule` (Cup/Euro rows) — **DEGRADED / SUSPECT**
- **File:** [scripts/sync_cups_and_europe.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_cups_and_europe.py) (lines 146–190, 233–235)
- **What is going wrong:**
  - Queries API-Football for `season=2026` for FA Cup (45), EFL Cup (48), UEL (3), and UECL (848). Because the API-Football free tier does not serve 2026, lines 174–189 silently fall back to `season=2024` and compute `year_offset = 2026 - 2024 = +2`.
  - `shift_date_to_target_season()` adds **+2 years** to every 2024/25 cup/European kickoff date and upserts them into `all_fixtures_schedule` as if they were real 2026/27 matches.
- **Polluted Graphs & Predictions:**
  - **`sync_upcoming_predictions_v2.py` → `match_predictions_v2`:** Uses `all_fixtures_schedule` to compute `calculate_rest_days()` and `compute_fatigue_penalty()` (`d_rest` up to ±5.0 rating points). Teams are being penalized for phantom cup/European games played two years ago (and clubs that weren't in Europe in 2024/25 get zero European fatigue in 2026/27).

#### 3. `scripts/fetch_raw_stats_v2.py` & `public.team_raw_stats` — **BROKEN / DEAD**
- **File:** [scripts/fetch_raw_stats_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/fetch_raw_stats_v2.py) (lines 167–176, 335–347, 470–530)
- **What is going wrong:**
  - Relies directly on `https://understat.com/getLeagueData/EPL/2026` and parallel `https://understat.com/getMatchData/{mid}` calls (lines 173, 337) to populate all core metrics (`npxg`, `npxga`, `ppda`, `oppda`, `deep_completions`, shot situations/locations, yellow cards). Understat is blocked/unreliable in automated CI environments, causing `resp.raise_for_status()` to fail Step 2 of `update_predictions_v2.yml`.
  - Step D (lines 470–530) silently catches `soccerdata.MatchHistory` errors and leaves `corners_won`, `corners_conceded`, and `fouls_conceded` at `0` if it fails.
  - Step E (lines 533–550) queries `football-data.org` only to log a count and discards the response.
- **Polluted Graphs & Predictions:**
  - `team_raw_stats` stops updating whenever Understat blocks requests, freezing all downstream V2 tactical pillars in `team_tactical_profiles_v2` and stalling `match_predictions_v2` updates in `update_predictions_v2.yml` (Step 2 fails before Steps 3 & 4 run).

#### 4. `scripts/compute_tactical_profiles_v2.py` & `public.team_tactical_profiles_v2` — **DEGRADED / SUSPECT**
- **File:** [scripts/compute_tactical_profiles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py) (lines 121–178, 255–265)
- **What is going wrong:**
  - Purely downstream of two compromised tables: reads season aggregates from `team_raw_stats` (Broken: Understat) and per-match xG/xGA extremes from `match_raw_stats` (Degraded: 2024 API-Football + MD5 synthetic stats).
- **Polluted Graphs & Predictions:**
  - **`V2MatchCard`** (4-Pillar Momentum Meters, Floor/Ceiling ratings, Chaos rating).
  - **`MatchTelemetryCard` & `MatchMetricsTable`** (Tactical Pillar Clash chart, Floor/Ceiling/Chaos metrics).
  - **`match_predictions_v2`** (all upcoming Softmax probabilities).

#### 5. `scripts/sync_upcoming_predictions_v2.py` & `public.match_predictions_v2` — **DEGRADED / SUSPECT**
- **File:** [scripts/sync_upcoming_predictions_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_upcoming_predictions_v2.py) (lines 137–206, 483–508, 549–568)
- **What is going wrong:**
  - *Schedule/score sync itself is healthy* (fetches live `PL` and `CL` from `football-data.org v4`), **but**:
    1. Probabilities are calculated from polluted `team_tactical_profiles_v2` and time-shifted 2024 cup dates in `all_fixtures_schedule`.
    2. If a finished match had no prior row in `match_predictions_v2`, `lock_finished_matches_v2()` (lines 483–508) writes hardcoded flat probabilities (`0.36 / 0.28 / 0.36`) and `tactical_delta: 0.0`, skewing historical accuracy banners on `/v2`.
    3. **Redundant overlapping workflows:** Both `sync_predictions.yml` (04:00 UTC) and `update_predictions_v2.yml` (06:00 UTC) run `--lock-finished`, `sync_match_raw_stats.py`, and `sync_upcoming_predictions_v2.py` daily.
    4. **Silent frontend fallback:** `lib/queries/matches.ts` (`computeFallbackPredictionV2`, lines 205–243) silently fabricates probabilities client-side using hardcoded defaults (`floor=55, ceiling=72, chaos=40`) if a fixture is missing from `match_predictions_v2`.
- **Polluted Graphs & Predictions:**
  - **`/v2` (`V2DashboardPage`, `V2MatchCard`)**: Matchday probabilities, Tactical Delta, Chaos rating, and Top Pick / Double Chance accuracy banners.
  - **`/` and `/matches` (`MatchTelemetryCard`)**: V2 forecast badges and "Tactical Clash" featured match selection.

#### 6. `scripts/fetch_tactical_data.py` & `public.team_tactical_profiles` (Legacy V1) — **BROKEN / DEAD**
- **File:** [scripts/fetch_tactical_data.py](file:///d:/Projects/Football-Data-Visualizer/scripts/fetch_tactical_data.py) (lines 21, 93–94)
- **What is going wrong:**
  - Scrapes `sd.FBref(leagues="ENG-Premier League", seasons="2025-2026")` — FBref actively blocks automated scrapers (HTTP 403/Cloudflare), AND the season is **hardcoded to `2025-2026`** (stale prior-season data, missing 2026/27 promoted clubs).
- **Polluted Graphs & Predictions:**
  - **`MatchTelemetryCard` (Chart 2 & Chart 3) & `MatchMetricsTable`:** `lib/queries/matches.ts` (`buildTacticalMetrics`, lines 265–287) **prefers legacy `team_tactical_profiles` over V2** for `possession`, `goals_scored`, `tackles_won`, `interceptions`, `crosses`, `fouls`, `yellow_cards`, `tkl_int_p90`, `crosses_p90`, `fouls_p90`, `score_control`, `score_transition`, `score_direct`, and `archetype`! That means the Matches Explorer and Homepage Featured Match cards are actively displaying stale 2025/26 FBref stats (and blanks/zeros for newly promoted clubs).

#### 7. `scripts/sync_upcoming_predictions.py` & `public.match_predictions` (Legacy V1) — **BROKEN / DEAD**
- **File:** [scripts/sync_upcoming_predictions.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_upcoming_predictions.py) (lines 26–32, 197–198)
- **What is going wrong:**
  - Scrapes `sd.FBref(..., seasons="2026-2027", headless=True)` which fails due to FBref blocking.
  - Reads team ratings from a **static committed CSV** (`scripts/tactical_profiles_rolling_18m.csv`) that is never regenerated in CI.
- **Polluted Graphs & Predictions:**
  - **`/v2` Side-by-Side (V1 vs V2) Comparison Mode:** Displays stale or frozen V1 odds from `match_predictions`.

#### 8. Other Unpopulated / Legacy Artifacts
- **`public.fixtures` unused columns:** `prior_home_score`, `prior_away_score`, and `is_promoted_replacement` (added in `supabase/migrations/04_fixture_details.sql`) are **never written** by `syncEngine.ts` or `sync_match_raw_stats.py`, so `MatchTelemetryCard` (`Prior —`) and `MatchMetricsTable` (`Prior-Season Fixture Score`) always render empty placeholders.
- **Dead research/utility scripts:** `scripts/build_weighted_tactical_profiles.py`, `scripts/fetch_rolling_matches.py`, `scripts/backtest_predictions.py` (all rely on `soccerdata.FBref`), and `scripts/sync_to_supabase.py` (uploads static `tactical_profiles_2025_2026.csv`).

---

## 3. Clean Foundation Summary

The following tables and sync pipeline are **verified clean, live, and reliable** and can be trusted today as the foundation for rebuilding metrics and predictions:

### Trusted Sync Pipeline
- **`services/sync-worker/index.ts`** (`footballDataClient.ts` + `syncEngine.ts`) executed by **`.github/workflows/sync.yml`**
  - **Source:** Official `football-data.org` v4 REST API (`PL` competition), with Zod schema validation (`types/contracts.ts`), HTTP 429 rate-limit handling, and a non-destructive upsert guard preventing finished scores from being downgraded to null.
  - **Note to keep in mind:** `services/sync-worker/index.ts` currently hardcodes `currentSeason: "2026/2027"` / `previousSeason: "2025/2026"` (accurate for the current season, will need season rollover or dynamic derivation next summer), and `sync_match_raw_stats.py` currently duplicates `team_trajectories` writes — `syncEngine.ts` should remain the single source of truth.

### Trusted Postgres / Supabase Tables
1. **`public.teams`** — Canonical football-data.org club IDs, names, short names, TLAs, crests, and `is_promoted` flags.
2. **`public.fixtures`** — Accurate 2025/26 and 2026/27 Premier League schedules, kickoffs, statuses, full-time scores (`home_score`, `away_score`), and half-time scores (`half_time_home_score`, `half_time_away_score`). *(Ignore the unpopulated `prior_home_score`, `prior_away_score`, and `is_promoted_replacement` columns.)*
3. **`public.relegated_replacements`** — Clean promoted-to-relegated mapping used for Same-Opponent historical baselines.
4. **`public.team_trajectories`** — Accurate precomputed cumulative Points, Goals For, Goals Against, Last Year's Pace baselines, and Same-Opponent baselines across Matchdays 1–38.
5. **`public.all_fixtures_schedule` — `PL` and `CL` rows ONLY** — Populated directly from `football-data.org` v4 inside `sync_upcoming_predictions_v2.py` (`sync_all_fixtures_schedule()`). *(All `FA`, `EFL`, `UEL`, and `UECL` rows in this table must be discarded/excluded because they are +2-year-shifted 2024/25 fixtures from `sync_cups_and_europe.py`.)*

### Trusted Frontend Surfaces Today
- **`/visualizer` — Comparison Mode** (`TrajectoryChart` for Points, GF, GA, GD)
- **`/visualizer` — `FixtureResultsTable`** (current vs. last-season GW & equivalent-fixture points deltas)
- **`/` and `/matches` — `MatchTelemetryCard` Chart 1 (Season Points Trajectory)** and scoreline/status headers

Everything else (Team Metrics xG/shots/corners charts, Tactical Pillar Clash & Pressing charts, V1/V2 tactical profiles, and V1/V2 match predictions) should be rebuilt on top of this clean `football-data.org` foundation plus a vetted, unblocked match-stats provider.
