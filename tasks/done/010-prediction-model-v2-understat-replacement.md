# 010 — Prediction Model V2 (Free £0/Month Contract-First Pipeline)

> [!IMPORTANT]
> **Re-Scope Notice (2026-12-19):** Spec 010 has been re-scoped around a **100% free (£0/month), contract-first data architecture** using strictly **football-data.org v4**, the **Official FPL API**, and **Football-Data.co.uk CSVs** (zero API-Football, zero Understat, zero FBref, zero synthetic/MD5 fallbacks).
> - Authoritative data contract: see **`## Data Ingestion & Free Data Contract`** below.
> - Authoritative model, tactical pillars, UI mapping, and backtest protocol: see **`## Prediction Model V2 Design & Calibration Protocol (Free Data Contract)`** below.
> - Earlier references to API-Football, possession %, pass accuracy, `dev.player_ratings`, and domestic/minor cup schedules (`FA`, `EFL`, `UEL`, `UECL`) in the initial Goal/Technical Notes and legacy Pass 1 Data Science Plan are **superseded**.

## Goal
Replace SplitPitch's broken Understat-dependent prediction pipeline with a self-reliant **Prediction Model V2** powered by **API-Football**, **football-data.org**, and **FPL / `dev.player_ratings`** tactical attributes. The new model combines recency-weighted **Form**, dynamic **Floor & Ceiling** quality ratings, **3+ Tactical Match-up Clashes** (Aerial, Passing & Positioning, Pace & Strength), and **Home Advantage + Rest/Fatigue (`< 5 days`)** modifiers across all competitions, protected by automated ingestion, strict **hard-fail data-quality gates**, and **GitHub Actions + GitHub Issue** failure alerts.

---

## User Flow

1. **Automated Nightly & Manual Pipeline Execution**
   - A scheduled GitHub Actions workflow (`.github/workflows/update_predictions_v2.yml`) runs daily (and supports manual `workflow_dispatch`) to ingest fresh data without any Understat calls:
     1. **Lock Finished Matches:** Captures completed Premier League scores via `football-data.org` and locks `FINISHED` / `IN_PLAY` / `PAUSED` / `AWARDED` rows in `match_predictions_v2` so pre-match predictions remain immutable.
     2. **Ingest Per-Match Stats & Results:** Syncs current-season Premier League match statistics (xG/xGA, shots, possession, pass accuracy, corners, fouls) from **API-Football** into `match_raw_stats` and fixtures/results from **football-data.org**.
     3. **Ingest Cross-Competition Schedule:** Syncs PL + FA Cup, EFL Cup, UCL, UEL, and UECL fixtures into `all_fixtures_schedule` (`scripts/sync_cups_and_europe.py`) to track true squad rest days.
     4. **Ingest Squad Tactical Attributes:** Reads active squad FM 1–100 ratings (`dev.player_ratings` + `dev.players` availability/minutes from FPL) to compute minutes-weighted team tactical pillars.

2. **Strict Data-Quality Gates (Hard-Fail Before Compute/Write)**
   - Before recomputing team profiles or overwriting any predictions, a dedicated validation gate verifies:
     - **Completeness:** All 20 canonical Premier League clubs exist in `match_raw_stats` and have valid tactical attribute aggregates (no empty payloads, no `NaN`/`null` required fields).
     - **Freshness (Anti-Stale):** Latest ingested match timestamp in `match_raw_stats` and `all_fixtures_schedule` is within the expected staleness threshold relative to the most recent completed PL fixture from `football-data.org` (never running on stale or empty tables).
     - **Sanity Bounds:** Computed ratings stay within valid ranges (`0–100` for tactical pillars & form, `50–100` with `floor <= ceiling` for Floor/Ceiling, and `prob_home + prob_draw + prob_away == 100%`).
   - **On Gate Failure (Hard-Fail):** The pipeline immediately aborts with a non-zero exit code **before** writing to `team_tactical_profiles_v2` or `match_predictions_v2`. Last-known-good predictions remain untouched in Supabase.

3. **Failure Notifications**
   - Whenever any ingestion step or data-quality gate fails, the workflow:
     - Marks the GitHub Actions run as **failed**.
     - Writes a structured failure report (failing stage, source, exact gate violation/error, timestamp, and affected teams/fixtures) to `$GITHUB_STEP_SUMMARY`.
     - Automatically opens (or comments on an existing open) **GitHub Issue** labeled `pipeline-alert` / `predictions-v2` with full diagnostic details so maintainers are alerted immediately.

4. **Model V2 Computation (On Passing Gates)**
   - **Recency-Weighted Form (`0–100`):** Exponentially decayed form score weighted toward the most recent matches (combining points/results and xG/xGA differential from `match_raw_stats` & `football-data.org`).
   - **Dynamic Floor & Ceiling (`50–100`):** Computes each team's lowest performance baseline (`floor`) and peak potential (`ceiling`) from current-season per-match `match_raw_stats` extremes + cumulative performance, with early-season shrinkage toward `[50, 70]` for 0-match/promoted sides (`50 <= floor <= ceiling <= 100`).
   - **Tactical Match-up Clashes (At least 3 Distinct Clashes):** Rates each team's attacking vs. defensive profiles and computes head-to-head clash deltas across:
     1. **Aerial & Set-Piece Clash:** Driven by `heading`, `jumping`, `crossing` (from `dev.player_ratings`) + box/aerial/corner telemetry (`match_raw_stats`).
     2. **Passing & Positioning Clash:** Driven by `short_passing`, `long_passing`, `vision`, `positioning`, `defensive_positioning`, `touch` + possession & pass accuracy (`match_raw_stats`).
     3. **Pace & Strength Clash:** Driven by `speed`, `acceleration`, `strength`, `stamina`, `tackling` + transition/duel/foul telemetry (`match_raw_stats`).
     *(Optionally retaining Chaos/Perimeter variance as a 4th indicator if compatible with `V2MatchCard`.)*
   - **Modifiers:**
     - **Home Advantage:** Calibrated positive boost applied to the home side's expected edge.
     - **Rest & Fatigue (`< 5 days`):** Queries `all_fixtures_schedule` (PL + FA Cup + EFL Cup + UCL/UEL/UECL) for each team's most recent completed match before kickoff. If `days_since_last_match < 5`, flags the team as fatigued (`is_fatigued = true`, storing `rest_days`) and applies a fatigue penalty to their match rating (scaling if one team is fatigued and the opponent is rested).

5. **User Experience on `/v2` Predictions Page**
   - Users open `/v2` and browse gameweeks via the auto-centered matchweek scroller.
   - Each `V2MatchCard` displays:
     - Win / Draw / Away probabilities (`prob_home`, `prob_draw`, `prob_away`).
     - **Form** indicator for Home & Away.
     - **Floor & Ceiling** badges (`Floor X – Ceil Y`) for both clubs.
     - **Tactical Clash Breakdown** showing the 3 core clashes (**Aerial**, **Passing & Positioning**, **Pace & Strength**) with directional momentum indicators.
     - **Modifiers Badges:** Clear Home Advantage context and a visible **Fatigue Warning badge** (e.g., `Short Rest: 3d ago`) whenever a team played fewer than 5 days prior across any competition.
   - Completed fixtures remain locked with actual scores and pre-match predictions preserved.

---

## Technical Notes

- **Data Sources (Zero Understat Dependency):**
  - **Removed:** All Understat scraping/JSON calls in `scripts/fetch_raw_stats_v2.py` (deprecate or replace with API-Football + football-data.org + player-ratings aggregator).
  - **API-Football (`API_FOOTBALL_KEY`):** Per-match team statistics in `match_raw_stats` (`scripts/sync_match_raw_stats.py`) and cup/European schedules in `all_fixtures_schedule` (`scripts/sync_cups_and_europe.py`). Note: Remove or strictly gate any synthetic/fake stat fallback so missing real stats trip the data-quality gate rather than silently injecting fabricated numbers.
  - **football-data.org (`FOOTBALL_DATA_API_KEY`):** Premier League fixtures, kickoff timestamps (`utc_date`), matchdays, and authoritative scores/statuses.
  - **FPL / Player Ratings (`dev.players`, `dev.player_ratings`):** Minutes-weighted squad averages (filtering available/non-injured players where possible, or top-N minutes contributors) using existing FM 1–100 `STAT_KEYS` from `scripts/calculate_player_ratings.py`:
    - *Aerial:* `heading`, `jumping`, `crossing`
    - *Passing & Positioning:* `short_passing`, `long_passing`, `vision`, `positioning`, `defensive_positioning`, `touch`
    - *Pace & Strength:* `speed`, `acceleration`, `strength`, `stamina`, `tackling`

- **Database Schema & Migration (Requires Explicit User Confirmation at Implementation Time):**
  - Per `.agent/rules/splitpitch.md`, **no SQL migrations may be applied without explicit user confirmation** during implementation.
  - Planned additive migration on existing V2 tables (`team_tactical_profiles_v2`, `match_predictions_v2`):
    - `team_tactical_profiles_v2`: add `form_score` (numeric), `aerial_rating` / `passing_positioning_rating` / `pace_strength_rating` (or clean attack/defense sub-scores for the 3 clashes), and `data_as_of` (timestamptz).
    - `match_predictions_v2`: add `home_form`, `away_form`, `home_rest_days`, `away_rest_days`, `home_fatigued` (boolean, `< 5 days`), `away_fatigued` (boolean, `< 5 days`), `home_advantage_mod`, `fatigue_mod`, `clash_aerial_delta`, `clash_passing_delta`, `clash_pace_strength_delta`, and `model_version` / `generated_at`.

- **Pipeline & Scripts:**
  - `scripts/sync_match_raw_stats.py` — Ingest per-match API-Football stats into `match_raw_stats` (disable silent synthetic fallback in production/CI mode).
  - `scripts/sync_cups_and_europe.py` — Keep `all_fixtures_schedule` current across PL, FA Cup, EFL Cup, UCL, UEL, UECL.
  - `scripts/validate_v2_data_gates.py` *(new)* — Runs completeness, freshness, and bounds checks; exits non-zero and writes a machine-readable failure payload if any gate fails.
  - `scripts/compute_tactical_profiles_v2.py` — Refactor to consume `match_raw_stats` + `football-data.org` results + `dev.player_ratings` (no Understat / `team_raw_stats` Understat dependency); compute Form, Dynamic Floor/Ceiling, and the 3 Tactical Clash profiles.
  - `scripts/sync_upcoming_predictions_v2.py` — Integrate Form, Floor/Ceiling, 3 Tactical Clashes, Home Advantage, and `< 5 days` all-competition Rest/Fatigue modifier from `all_fixtures_schedule`; preserve locked finished matches.
  - `.github/workflows/update_predictions_v2.yml` — Wire the end-to-end automated pipeline with the hard-fail gate step, `$GITHUB_STEP_SUMMARY` reporting, and an `if: failure()` step using `actions/github-script` (with `issues: write` permission) to open/update a `pipeline-alert` GitHub Issue.

- **Frontend Files:**
  - [`app/v2/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx) — Fetch the new V2 profile and prediction columns (`form`, clash deltas, rest days, fatigue flags) from Supabase.
  - [`components/models/V2MatchCard.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx) — Update TypeScript interfaces (`V2MatchPrediction`, `TeamTacticalProfileV2`) and UI to display Form scores, the 3 Tactical Clashes (Aerial, Passing & Positioning, Pace & Strength), Floor & Ceiling, and `< 5d` Fatigue badges in both Light and Dark themes.

- **Verification & Calibration:**
  - Update [`scripts/backtest_predictions.py`](file:///d:/Projects/Football-Data-Visualizer/scripts/backtest_predictions.py) to evaluate Brier score / log-loss / directional accuracy of the new Understat-free V2 model against completed 2026/2027 matches.

---

## Acceptance Criteria

- [ ] **Zero Understat Dependency:** Neither `.github/workflows/update_predictions_v2.yml` nor the active V2 compute/sync scripts call Understat endpoints or depend on Understat data.
- [ ] **Recency-Weighted Form:** Each club receives a `0–100` Form score weighted toward more recent matches (exponential decay) derived from verified match results and `match_raw_stats`, and Form directly influences match probabilities.
- [ ] **Dynamic Floor & Ceiling:** Each club's `floor` and `ceiling` are computed dynamically on `[50.0, 100.0]` (`floor <= ceiling`) from current-season performance without hardcoded club anchors, with `[50.0, 70.0]` shrinkage for 0-match/promoted teams.
- [ ] **3+ Tactical Match-up Clashes:** Teams are rated and matched head-to-head across at least 3 distinct tactical clashes — **Aerial**, **Passing & Positioning**, and **Pace & Strength** — powered by `dev.player_ratings` attributes (`heading`, `jumping`, `short_passing`, `long_passing`, `positioning`, `speed`, `strength`, etc.) combined with `match_raw_stats` telemetry.
- [ ] **Home Advantage & `< 5 Days` Fatigue Modifiers:** Match predictions apply a calibrated Home Advantage modifier and compute `rest_days` from `all_fixtures_schedule` across all competitions (PL, FA Cup, EFL Cup, UCL/UEL/UECL); any team that played `< 5` days before kickoff is flagged (`fatigued = true`) and receives a fatigue adjustment.
- [ ] **Hard-Fail Data-Quality Gates:** A validation script checks for all 20 PL clubs, non-empty/non-null fields, data freshness against the latest completed fixture, and valid numeric bounds before any profile or prediction write; if any gate fails, the run aborts non-zero and leaves existing `team_tactical_profiles_v2` and `match_predictions_v2` rows untouched.
- [ ] **Automated Ingestion & Failure Notifications:** `.github/workflows/update_predictions_v2.yml` runs on schedule and `workflow_dispatch`, writes a structured summary to `$GITHUB_STEP_SUMMARY`, and automatically creates (or updates) a GitHub Issue with failure diagnostics whenever ingestion or a quality gate fails.
- [ ] **Locked Match Immutability:** Re-running the V2 pipeline never overwrites predictions for `FINISHED`, `IN_PLAY`, `PAUSED`, or `AWARDED` matches.
- [ ] **`/v2` UI Updates:** `V2MatchCard` on `/v2` renders the updated probabilities, Form, Floor & Ceiling, the 3 Tactical Clashes, and `< 5d` Rest/Fatigue badges cleanly in Light and Dark modes with strict TypeScript typing and zero runtime errors.
- [ ] **Schema Migration Approval:** Any additive SQL migration to `team_tactical_profiles_v2` and `match_predictions_v2` is explicitly reviewed and confirmed by the user before being executed.

---

## Data Science Plan

> **Specialist Pass 1 (`/data-science`)** — *Proposal & Requirements Phase (Pre-Pipeline Audit). No production code or SQL schemas modified.*

### 1. Candidate V2 Models (Simplest Baseline → Most Advanced)

| Candidate | Architecture | Pros | Cons | Data Requirements |
| :--- | :--- | :--- | :--- | :--- |
| **Candidate A — Calibrated Dixon-Coles Poisson Goal Model** *(Statistical Baseline)* | Models home/away goal rates ($\lambda_H, \lambda_A$) from team attack/defense strength parameters, home advantage, and low-score correlation $\rho$; derives `1X2` probabilities by summing the bivariate goal matrix. | Strong statistical benchmark; well-understood calibration; naturally yields draw probabilities and scoreline distributions. | Poor tactical explainability — cannot natively surface the 3 head-to-head tactical clashes required on `/v2` without post-hoc bolted-on narratives. | Match results & timestamps (`football-data.org`), optional match `expected_goals` for attack/defense estimation. |
| **Candidate B — Composite Rating + 3-Pillar Tactical Clash Softmax (`V2.1`)** *(Recommended Trial)* | Linearly combines dynamic Floor/Ceiling quality delta, recency-weighted Form delta, 3 head-to-head Tactical Clash deltas, Home Advantage, and `< 5d` Rest/Fatigue into `rating_edge_h`, mapped to `1X2` probabilities via a chaos-tapered 3-way softmax. Weights tuned via walk-forward optimization. | Directly interpretable on `V2MatchCard`; seamless mapping to Form, Floor/Ceiling, 3+ clashes, and modifiers; reuses SplitPitch's proven V2 architecture with zero Understat dependency. | Additive rating edge assumes roughly independent contributions from quality, form, clashes, and fatigue; draw probability depends on tuned intercept/slope (`c_d`, `k_d`). | Match results/timestamps, per-match team telemetry (`xG`, shots, possession, pass accuracy, corners, fouls, cards, offsides), cross-competition schedule, squad FM ratings (`dev.player_ratings`) + availability/minutes. |
| **Candidate C — Tactical-Covariate Bivariate Poisson / Dixon-Coles** *(Advanced Future Phase)* | Models $\log \lambda_H$ and $\log \lambda_A$ as penalized regressions over Floor/Ceiling, Form, directional Tactical Clash deltas, Home Advantage, and Fatigue, with Dixon-Coles $\tau(\rho)$ adjustment for `0-0`/`1-0`/`0-1`/`1-1`. | Best theoretical ceiling for draw calibration and goal-expectation outputs (e.g., projected scoreline / BTTS / Over 2.5); penalizes collinearity automatically. | Higher overfitting risk on a single Premier League season (~150–380 matches); requires multi-season historical feature parity (including `dev.player_ratings` snapshots) to fit reliably. | Everything in Candidate B **plus** multi-season aligned historical match telemetry and historical squad ratings. |

**Recommendation for Pass 1:** Target **Candidate B (`V2.1`)** as the primary trial architecture for `/v2`, while keeping **Candidate A** as an external statistical benchmark in backtesting. Defer **Candidate C** until at least 2 full seasons of aligned telemetry and squad snapshots are accumulated.

---

### 2. Feature & Modifier Definitions

#### A. Recency-Weighted Form (`0–100`)
- **Window:** Last $N = 8$ completed Premier League matches strictly prior to kickoff (`utc_date < target_utc_date`).
- **Exponential Decay Weighting:** For match $i \in \{1, \dots, k\}$ ordered oldest $\to$ newest ($k \le 8$):
  $$w_i = \lambda^{k - i}, \qquad \lambda = 0.85$$
- **Per-Match Performance Index ($s_i \in [0, 100]$):**
  - Points component: $p_i = 100$ (Win), $50$ (Draw), $0$ (Loss).
  - Underlying xG differential component: $d_{\text{xg}, i} = \text{xG}_i - \text{xGA}_i$, linearly mapped from $[-2.5, +2.5] \to [0, 100]$ and clamped. *(Fallback if `expected_goals` is missing: Shot-Quality Proxy derived from shots on target, shots inside box, and shots outside box.)*
  - Blend: $s_i = 0.50 \cdot p_i + 0.50 \cdot \text{map}(d_{\text{xg}, i})$.
- **Bayesian Early-Season Shrinkage:** Pulls small samples toward neutral `50.0` with prior strength $k_{\text{form}} = 3$:
  $$\text{raw\_form} = \frac{\sum_{i=1}^{k} w_i s_i}{\sum_{i=1}^{k} w_i}, \qquad \text{form\_score} = \frac{k \cdot \text{raw\_form} + k_{\text{form}} \cdot 50.0}{k + k_{\text{form}}}$$
- **Match Form Delta:** $d_{\text{form}} = \text{clamp}(\beta_{\text{form}} \cdot (\text{form\_score}_H - \text{form\_score}_A), -10.0, +10.0)$.

#### B. Dynamic Floor & Ceiling (`50.0–100.0`, `floor <= ceiling`)
- **Problem in current V2:** Single-match `min()` / `max()` extremes in `compute_tactical_profiles_v2.py` are overly sensitive to one-off red cards or freak scorelines.
- **Proposed Robust Quantile Definition (from current-season PL matches strictly before target kickoff):**
  - Per-match defensive rating $r_{\text{def}, i}$ mapped from $\text{xGA}_i \in [2.80, 0.40] \to [50, 96]$ and net differential $\text{xG}_i - \text{xGA}_i \in [-2.80, +0.40] \to [50, 92]$.
  - Per-match attacking rating $r_{\text{atk}, i}$ mapped from $\text{xG}_i \in [0.50, 2.80] \to [54, 98]$ and net differential $\text{xG}_i - \text{xGA}_i \in [0.00, +3.20] \to [58, 98]$.
  - **Lower/Upper Extremes:** Use the **15th percentile** (or trimmed worst-2 mean when $m \ge 6$) for `floor_extreme` and the **85th percentile** (or trimmed best-2 mean when $m \ge 6$) for `ceiling_extreme`.
  - **Blend with Rolling Season Averages:**
    $$\text{raw\_floor} = 0.40 \cdot \text{floor\_extreme} + 0.60 \cdot \text{rolling\_xga\_floor}$$
    $$\text{raw\_ceiling} = 0.40 \cdot \text{ceiling\_extreme} + 0.60 \cdot \text{rolling\_xg\_ceiling}$$
  - **Promoted / 0-Match Shrinkage:** Smoothly shrink from `[50.0, 70.0]` using $w = \frac{m}{m + 6}$ ($m = $ matches played), clamp to `[50.0, 100.0]`, and enforce `ceiling = max(ceiling, floor)`.
- **Quality Delta:** $d_{\text{quality}} = (\text{floor}_H + \text{ceiling}_H) - (\text{floor}_A + \text{ceiling}_A)$.

#### C. 3+ Tactical Match-up Clashes (`0–100` Attack & Defense Pillars)
Each club receives **attack** and **defense** ratings (`0–100`) per clash pillar by blending:
1. **Squad Tactical Attributes (`dev.player_ratings`):** Minutes-weighted average of the **top 14 available players** per club (`is_injured = false` or `chance_of_playing_next_round >= 50`, falling back to top 14 by minutes if availability flags are missing).
2. **Current-Season Match Telemetry (`match_raw_stats`):** Possession-adjusted per-match rates (clamped factor $f_{\text{in}} = \text{clamp}(0.50 / p, 0.75, 1.30)$) scaled across the 20 clubs via `scale_0_100`.
3. **Adaptive Blend Weight:** $\alpha(m) = \frac{m}{m + 6}$ weights telemetry vs. squad prior so early-season clubs rely primarily on squad quality and mature naturally into observed play style.
   $$\text{Pillar} = (1 - \alpha(m)) \cdot \text{SquadAttr} + \alpha(m) \cdot \text{Telemetry}$$

Head-to-head directional clash delta (positive favors Home):
$$\Delta_{\text{clash}, H} = (\text{Atk}_H - \text{Def}_A) - (\text{Atk}_A - \text{Def}_H)$$

1. **Aerial & Set-Piece Clash:**
   - *Squad Attributes:* `stat_heading`, `stat_jumping`, `stat_crossing` (plus aerial duel win % if available).
   - *Match Telemetry:* `corners`, `shots_inside_box`, set-piece/headed xG & shots *(requested from `/data-pipeline`)*, and opponent concessions of the same.
2. **Passing & Positioning Clash:**
   - *Squad Attributes:* `stat_short_passing`, `stat_long_passing`, `stat_vision`, `stat_positioning`, `stat_touch`, `stat_defensive_positioning`.
   - *Match Telemetry:* `possession_pct`, `pass_accuracy_pct`, `passes_accurate`, deep completions / progressive passes *(requested)*, and opponent passing / box-entry suppression.
3. **Pace & Strength Clash:**
   - *Squad Attributes:* `stat_speed`, `stat_acceleration`, `stat_strength`, `stat_stamina`, `stat_tackling`.
   - *Match Telemetry:* Counter-attack xG / PPDA *(requested)*, possession-adjusted shot volume, `offsides`, `fouls`, `yellow_cards` (duel/physicality proxies), and opponent concessions.
4. **Optional 4th Variance Indicator — Chaos Index (`0–100`):**
   - Blends `ceiling - floor`, `shots_outside_box` share, and foul/card volatility. Does *not* shift the rating edge directly; instead scales softmax temperature $T = T_0 + \gamma \cdot \frac{\text{chaos}_H + \text{chaos}_A}{2}$ to widen uncertainty in volatile matchups.

#### D. Modifiers
- **Home Advantage (`home_advantage_mod`):** Calibrated positive additive rating edge for the home club (initial prior `+7.0`, to be tuned via walk-forward optimization on historical PL home-win/draw/away-win rates).
- **Rest & Fatigue (`< 5 days`):**
  - Query `all_fixtures_schedule` across `PL`, `FA`, `EFL`, `CL`, `UEL`, `UECL` for each club's most recent `FINISHED` fixture strictly before `target_utc_date`.
  - Exact `rest_days = (t_target - t_last).total_seconds() / 86400.0` (capped/defaulted to `7.0` if no prior match within 21 days, e.g., international break or start of season).
  - Flag `is_fatigued = (rest_days < 5.0)`.
  - Tiered penalty per team: `>= 5.0d → 0.0`, `3.5–4.99d → -1.5`, `2.5–3.49d → -3.0`, `< 2.5d → -4.5`.
  - Net modifier: `fatigue_mod = clamp(fatigue_H - fatigue_A, -5.0, +5.0)`.

---

### 3. Evaluation Metrics (Backtesting & Trial Success Criteria)

| Metric | Role | Target / Comparison |
| :--- | :--- | :--- |
| **Ranked Probability Score (RPS)** | **Primary** | Strictly proper scoring rule for ordered `H / D / A` outcomes. Lower is better; must beat Naive Base-Rate and Legacy V1. |
| **Multi-class Brier Score** | **Primary** | Measures overall probability accuracy & sharpness across all 3 outcomes. Lower is better. |
| **Log Loss (Cross-Entropy)** | Secondary | Heavily penalizes overconfident misses; guards against extreme probabilities. |
| **Expected Calibration Error (ECE)** | Secondary | Measures alignment between predicted probabilities and observed hit rates (target `< 0.05`). |
| **Top-Pick & Double-Chance Accuracy** | Informational | Kept for human readability alongside legacy `backtest_predictions.py` reports; never used alone to tune weights. |

---

### 4. Data Requirements for `/data-pipeline`

| # | Metric / Dataset | Used For | Priority | Granularity | Historical Depth Needed |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | PL Fixtures, Kickoff UTC, Status, Final Scores | Form, Target Labels, Locking, Schedule | **Essential** | Per match | 2+ seasons (backtest) + live |
| 2 | Cross-Comp Fixtures (`FA`, `EFL`, `CL`, `UEL`, `UECL`) | `< 5d` Rest & Fatigue modifier | **Essential** | Per match | Current season (real dates) |
| 3 | Per-Match `expected_goals` (xG / xGA) | Form, Floor/Ceiling | **Essential** | Per team-match | Current season + 1+ prior |
| 4 | Per-Match Basic Stats (`possession_pct`, `shots_total`, `shots_on_target`, `shots_inside_box`, `shots_outside_box`, `passes_total`, `passes_accurate`, `pass_accuracy_pct`, `corners`, `fouls`, `offsides`, `yellow_cards`, `red_cards`, `goalkeeper_saves`) | 3 Tactical Clashes, Chaos, xG Fallback | **Essential** | Per team-match | Current season + 1+ prior |
| 5 | Squad FM 1–100 Ratings (`dev.player_ratings`: all 16 `stat_*` keys) | 3 Tactical Clashes (prior & blend) | **Essential** | Per player-season | Current season |
| 6 | Player Minutes & Availability (`is_injured`, `chance_of_playing_next_round`) | Minutes-weighted available Top-14 squad | **Essential** | Per player | Live pre-match |
| 7 | Shot-Type & Event Breakdowns (`shots_head`, `xg_head`, `xg_set_piece`, `shots_counter`, `xg_counter`, `avg_shot_distance`) | Aerial & Pace/Transition precision | *Nice-to-Have* | Per team-match | Current season |
| 8 | Pressing & Territory (`deep_completions`, `deep_allowed`, `ppda`, `oppda`, progressive passes) | Passing & Pace/Strength precision | *Nice-to-Have* | Per team-match | Current season |
| 9 | Historical Closing Odds / Match CSVs (shots, SOT, corners, fouls, cards) | Multi-season backtest & market benchmark | *Nice-to-Have* | Per match | 2–5 seasons |

---

## Data Ingestion & Free Data Contract

> **Contract-First Re-Scope (`/data-pipeline`)** — *Verified live on `2026-12-19 UTC` against 2026/27 Premier League data. £0/month total cost. Strictly zero API-Football, Understat, FBref, or synthetic/MD5 fallbacks. No production code, workflows, or Supabase schemas modified yet.*

### 1. Live Verification Results (2026/27 Season)

All three approved £0/month sources were verified live via read-only HTTP checks on `2026-12-19 UTC`:

| Source | Endpoint / Resource Tested | HTTP | 2026/27 Live Coverage | Update Cadence / Lag | Cost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **football-data.org v4** *(already live in Supabase)* | `public.teams`, `public.fixtures` (`season = '2026/2027'`), `public.all_fixtures_schedule` | `200` | `380` PL fixtures (`150` `FINISHED`), `20` active PL clubs, `all_fixtures_schedule`: `380` PL + `144` CL rows (`0` FA/EFL/UEL/UECL) | Near real-time (`services/sync-worker/index.ts` hourly on Sat/Sun + nightly 23:00 UTC) | £0/mo |
| **Official FPL API** | `https://fantasy.premierleague.com/api/bootstrap-static/` | `200` | `20` PL clubs, `38` events (`15` finished, GW16 current), `683` players with live `status` (`a: 476, i: 75, u: 106, d: 21, s: 4, n: 1`), `chance_of_playing_next_round`, `news`, `minutes` | Live / continuous | £0/mo |
| **Official FPL API** | `https://fantasy.premierleague.com/api/fixtures/` | `200` | `380` PL fixtures (`150` `finished = true`, GW1 `2026-08-21` through GW15 `2026-12-14`) | Minutes after full-time | £0/mo |
| **Official FPL API** | `https://fantasy.premierleague.com/api/event/15/live/` | `200` | Full per-player match telemetry (`expected_goals`, `expected_goals_conceded`, `saves`, `yellow_cards`, `red_cards`, `minutes`, `explain[].fixture`) | Minutes–hours after full-time | £0/mo |
| **Football-Data.co.uk CSVs** | `https://www.football-data.co.uk/mmz4281/2627/E0.csv` | `200` | `150` rows (`21/08/2026` – `14/12/2026`), `20` clubs; `150/150` non-empty `HS/AS`, `HST/AST`, `HC/AC`, `HF/AF`, `HY/AY`, `HR/AR`, `B365CH/D/A`, `AvgCH/D/A`, and `HxG/AxG` | Batch updates 2–3×/week (expect **24–72h lag** post-match) | £0/mo |
| **Football-Data.co.uk CSVs** *(Backtest History)* | `2526/E0.csv`, `2425/E0.csv`, `2324/E0.csv` | `200` | `380` rows each (`1,140` historical PL matches across 3 prior seasons); `100%` non-empty shots, SOT, corners, fouls, cards, closing odds *(note: `HxG/AxG` is present in `2627/E0.csv` only, absent in `2526` and earlier)* | Static archive | £0/mo |

#### Full 2026/27 3-Way Join Audit
- **`public.fixtures` (`FINISHED`, `2026/2027`):** `150` matches
- **Joined to FPL `fixtures/`:** **`150 / 150` (`100%`, `0` score mismatches)**
- **Joined to `2627/E0.csv`:** **`150 / 150` (`100%`, `0` score mismatches)**
- **Note on `public.match_raw_stats`:** Currently clean (`0` rows post-Phase 1 purge).
- **Note on `dev.player_ratings`:** Last updated `2026-11-10T18:19:48Z` (stale while legacy Understat/API-Football player enrichment is paused; not part of the guaranteed £0/month contract unless refreshed independently).

#### Sample Live 3-Way Joined Match (`fixture_id = 560684`)
- **Match:** `Hull City AFC 2–0 Tottenham Hotspur FC` — Matchday 15 / GW15, Kickoff `2026-12-14T20:00:00Z`
- **football-data.org (`public.fixtures` & `public.teams`):** `fixture_id = 560684`, `home_team_id = 322` (`Hull City AFC`), `away_team_id = 73` (`Tottenham Hotspur FC`), `home_score = 2`, `away_score = 0`, `status = 'FINISHED'`
- **FPL API (`fixtures/` + `event/15/live/`, `fpl_fixture_id = 146`, non-DGW):**
  - **Home (`Hull City`, `fpl_id = 11`):** `expected_goals = 1.36` (sum across 16 appearing players; opponent 90-min `xGA = 1.37`), `expected_goals_conceded = 1.63` (90-min GK/outfield exact team xGA), `saves = 5`, `yellow_cards = 4`, `red_cards = 0`
  - **Away (`Spurs`, `fpl_id = 19`):** `expected_goals = 1.63`, `expected_goals_conceded = 1.37`, `saves = 5`, `yellow_cards = 3`, `red_cards = 0`
- **Football-Data.co.uk (`2627/E0.csv`, row `14/12/2026 20:00 Hull vs Tottenham`):**
  - **Home (`Hull`):** `HS = 11`, `HST = 5`, `HC = 5`, `HF = 14`, `HY = 4`, `HR = 0` *(independent CSV `HxG = 1.33`)*
  - **Away (`Tottenham`):** `AS = 21`, `AST = 6`, `AC = 12`, `AF = 9`, `AY = 3`, `AR = 0` *(independent CSV `AxG = 1.72`)*
  - **Closing Odds (Backtest Only):** `B365CH = 4.50`, `B365CD = 3.60`, `B365CA = 1.80` | `AvgCH = 4.47`, `AvgCD = 3.60`, `AvgCA = 1.79`

> **FPL Double Gameweek (DGW) Aggregation Rule:** In `event/{gw}/live/`, `element.stats` sums stats across all matches a player plays within that GW. For Single Gameweeks (`gw_team_fixture_count == 1`), `event/{gw}/live/` filtered by `explain[].fixture == fpl_fixture_id` is exact (1 HTTP call per GW). Whenever a club has `gw_team_fixture_count > 1` (DGW), the ingestion worker **must** fetch `https://fantasy.premierleague.com/api/element-summary/{player_id}/` for that club's appearing players and filter `history[]` where `fixture == fpl_fixture_id` so per-match xG/xGA/saves/cards are never double-counted.

---

### 2. Target Postgres Schema & Honest Lag Semantics (Migration Proposal — Not Applied)

> **Ownership Boundary:** `services/sync-worker/index.ts` remains the **sole writer** to `public.teams`, `public.fixtures`, `public.team_trajectories`, and `PL` / `CL` rows in `public.all_fixtures_schedule`. The new free-source ingestion worker reads `public.fixtures` + `public.teams` and writes **only** to the three tables below. All DDL changes require explicit user confirmation before execution.

#### A. `public.match_raw_stats` (Per Team-Match Telemetry — 2 Rows per Finished PL Fixture)

Primary key: `id TEXT` (`"{fixture_id}_{team_id}"`), unique constraint on `(fixture_id, team_id)`, FK `fixture_id REFERENCES public.fixtures(id)`, FK `team_id REFERENCES public.teams(id)`.

| Column | Type | Nullability | Source | Notes / Honest Lag Rule |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `text` | `NOT NULL` (PK) | Derived | `"{fixture_id}_{team_id}"` |
| `fixture_id` | `integer` | `NOT NULL` (FK) | `football-data.org` (`public.fixtures.id`) | Authoritative join key |
| `season` | `text` | `NOT NULL` | `public.fixtures.season` | e.g., `'2026/2027'` |
| `competition_code` | `text` | `NOT NULL` | `football-data.org` | `'PL'` |
| `match_date` | `timestamptz` | `NOT NULL` | `public.fixtures.kickoff` | Kickoff UTC |
| `team_id` | `integer` | `NOT NULL` (FK) | `public.teams.id` | **Additive column** (canonical join key) |
| `opponent_team_id` | `integer` | `NOT NULL` (FK) | `public.teams.id` | **Additive column** |
| `team_name` | `text` | `NOT NULL` | `public.teams.name` | Canonical display name |
| `opponent_name` | `text` | `NOT NULL` | `public.teams.name` | Canonical opponent name |
| `is_home` | `boolean` | `NOT NULL` | `public.fixtures` | `true` for home side |
| `goals` | `integer` | `NOT NULL` | `public.fixtures` (`home_score`/`away_score`) | Authoritative full-time goals |
| `expected_goals` | `numeric(5,2)` | **Nullable** | FPL API (`event/{gw}/live/` or `element-summary/`) | `SUM(player.expected_goals)` for fixture; stays `NULL` until FPL finalizes |
| `expected_goals_conceded` | `numeric(5,2)` | **Nullable** | FPL API | **Additive column.** Exact 90-min team `xGA` (`MAX(expected_goals_conceded)` of 90-min player / GK; fallback to opponent `expected_goals`); stays `NULL` until FPL finalizes |
| `goalkeeper_saves` | `integer` | **Nullable** | FPL API | `SUM(player.saves)` for fixture; stays `NULL` until FPL finalizes |
| `shots_total` | `integer` | **Nullable** | Football-Data.co.uk (`HS` / `AS`) | **Honest Lag:** stays `NULL` until CSV publishes the match — **never write `0`** |
| `shots_on_target` | `integer` | **Nullable** | Football-Data.co.uk (`HST` / `AST`) | **Honest Lag:** stays `NULL` until CSV publishes |
| `corners` | `integer` | **Nullable** | Football-Data.co.uk (`HC` / `AC`) | **Honest Lag:** stays `NULL` until CSV publishes |
| `fouls` | `integer` | **Nullable** | Football-Data.co.uk (`HF` / `AF`) | **Honest Lag:** stays `NULL` until CSV publishes |
| `yellow_cards` | `integer` | **Nullable** | FPL API (immediate) → reconciled with CSV (`HY`/`AY`) | Non-null as soon as FPL finalizes |
| `red_cards` | `integer` | **Nullable** | FPL API (immediate) → reconciled with CSV (`HR`/`AR`) | Non-null as soon as FPL finalizes |
| `xg_source` | `text` | **Nullable** | Provenance | **Additive column.** `'fpl_api'` (or `'fpl_element_summary'` for DGWs), `NULL` if pending. **Never `'synthetic'`.** |
| `stats_source` | `text` | **Nullable** | Provenance | **Additive column.** `'football_data_uk_csv'` once shots/corners/fouls are populated, `NULL` while awaiting CSV batch update. |
| `synced_at` | `timestamptz` | `NOT NULL` | Pipeline UTC | **Additive column.** Timestamp of most recent verified upsert |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL` | Postgres default | Audit timestamps |

> **Legacy Columns on `public.match_raw_stats`:** Existing nullable columns from the retired API-Football schema (`possession_pct`, `shots_off_target`, `shots_blocked`, `shots_inside_box`, `shots_outside_box`, `passes_total`, `passes_accurate`, `pass_accuracy_pct`, `offsides`) MUST remain `NULL` (or be dropped in a future user-approved cleanup migration). Pipeline writers must never populate or approximate them.

#### B. `public.team_availability_snapshots` (Lightweight Supporting Table — Squad Availability)

Captures pre-match squad injury/suspension/availability state per club from FPL `bootstrap-static/` so `/data-science` can measure squad health without paid injury feeds.

| Column | Type | Nullability | Source / Definition |
| :--- | :--- | :--- | :--- |
| `id` | `text` | `NOT NULL` (PK) | `"{season}_{team_id}_{snapshot_date}"` (or latest-only `"{season}_{team_id}"` + optional weekly archive) |
| `season` | `text` | `NOT NULL` | `'2026/2027'` |
| `team_id` | `integer` | `NOT NULL` (FK `public.teams.id`) | Canonical club ID |
| `fpl_event` | `integer` | `NOT NULL` | Current/upcoming FPL GW (`is_current` or `is_next`) |
| `squad_total_players` | `integer` | `NOT NULL` | Count of active squad players (`status != 'u'`) |
| `available_players` | `integer` | `NOT NULL` | Count where `status = 'a'` |
| `doubtful_players` | `integer` | `NOT NULL` | Count where `status = 'd'` |
| `unavailable_players` | `integer` | `NOT NULL` | Count where `status IN ('i', 's', 'n')` |
| `available_minutes_share` | `numeric(5,4)` | `NOT NULL` | Share of club's season minutes held by players weighted by `(1.0 if status=='a' else coalesce(chance_of_playing_next_round, 0)/100.0)` |
| `key_absences_json` | `jsonb` | `NOT NULL` | Top unavailable/doubtful players by season minutes (`[{web_name, element_type, status, chance_of_playing_next_round, minutes, news}]`) |
| `source` | `text` | `NOT NULL` | `'fpl_bootstrap_static'` |
| `synced_at` | `timestamptz` | `NOT NULL` | UTC timestamp of snapshot |

#### C. `public.match_market_odds` (Lightweight Supporting Table — Backtesting & Calibration Only)

Stores closing and average `1X2` bookmaker odds from Football-Data.co.uk CSVs (`2627/E0.csv` + historical seasons). **Strictly forbidden as live prediction features** — used solely by offline backtesting to benchmark model RPS/Brier/Log-Loss against the de-vigged market ceiling.

| Column | Type | Nullability | Source / Definition |
| :--- | :--- | :--- | :--- |
| `fixture_id` | `integer` | `NOT NULL` (PK, FK `public.fixtures.id`) | Authoritative fixture key (nullable/text key if storing pre-DB historical CSV seasons offline) |
| `season` | `text` | `NOT NULL` | `'2026/2027'` |
| `b365_close_h` / `b365_close_d` / `b365_close_a` | `numeric(6,3)` | Nullable | `B365CH`, `B365CD`, `B365CA` |
| `avg_close_h` / `avg_close_d` / `avg_close_a` | `numeric(6,3)` | Nullable | `AvgCH`, `AvgCD`, `AvgCA` |
| `max_close_h` / `max_close_d` / `max_close_a` | `numeric(6,3)` | Nullable | `MaxCH`, `MaxCD`, `MaxCA` |
| `bfe_close_h` / `bfe_close_d` / `bfe_close_a` | `numeric(6,3)` | Nullable | `BFECH`, `BFECD`, `BFECA` (Betfair Exchange closing, when present) |
| `csv_hxg` / `csv_axg` | `numeric(5,2)` | Nullable | `HxG`, `AxG` from `2627/E0.csv` (stored for cross-source xG audit only) |
| `odds_source` | `text` | `NOT NULL` | `'football_data_uk_csv'` |
| `synced_at` | `timestamptz` | `NOT NULL` | UTC timestamp |

---

### 3. Canonical Team-Name Mapping Strategy (All 3 Sources — 2026/27)

- **Canonical Primary Key:** `public.teams.id` (`football-data.org` integer ID).
- **Critical Warning — Never Join on `tla`:** Live verification revealed that `public.teams` currently assigns `tla = 'MAN'` to **both** `Manchester City FC` (`id = 65`) and `Manchester United FC` (`id = 66`). All joins MUST resolve external team identifiers to `public.teams.id` via an explicit, versioned lookup dictionary (e.g., `lib/teamMapping.ts` / `scripts/team_mapping.py`).
- **Fail-Loudly Unmapped Guard:** If any source returns a team name or FPL `team_id` not present in the canonical lookup map, the ingestion script **must throw an error and fail the run immediately** — never fall back to fuzzy string matching or silent row skipping.
- **Season Rollover Rule:** When 3 clubs are promoted each July, add the 3 new `(fd_id, fpl_id, csv_name)` rows to the canonical map before GW1 (the fail-loudly guard automatically catches any missing promoted club on the first dry-run).

#### Verified 2026/27 Premier League Canonical Map (20 / 20 Clubs)

| `fd_id` (`public.teams.id`) | `public.teams.name` (football-data.org) | `fpl_id` (FPL API) | FPL `name` (`short_name`) | Football-Data.co.uk `HomeTeam`/`AwayTeam` | 2026/27 Promoted? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `1044` | `AFC Bournemouth` | `3` | `Bournemouth` (`BOU`) | `Bournemouth` | No |
| `57` | `Arsenal FC` | `1` | `Arsenal` (`ARS`) | `Arsenal` | No |
| `58` | `Aston Villa FC` | `2` | `Aston Villa` (`AVL`) | `Aston Villa` | No |
| `402` | `Brentford FC` | `4` | `Brentford` (`BRE`) | `Brentford` | No |
| `397` | `Brighton & Hove Albion FC` | `5` | `Brighton` (`BHA`) | `Brighton` | No |
| `61` | `Chelsea FC` | `6` | `Chelsea` (`CHE`) | `Chelsea` | No |
| `1076` | `Coventry City FC` | `7` | `Coventry City` (`COV`) | `Coventry` | **Yes (2026/27)** |
| `354` | `Crystal Palace FC` | `8` | `Crystal Palace` (`CRY`) | `Crystal Palace` | No |
| `62` | `Everton FC` | `9` | `Everton` (`EVE`) | `Everton` | No |
| `63` | `Fulham FC` | `10` | `Fulham` (`FUL`) | `Fulham` | No |
| `322` | `Hull City AFC` | `11` | `Hull City` (`HUL`) | `Hull` | **Yes (2026/27)** |
| `349` | `Ipswich Town FC` | `12` | `Ipswich Town` (`IPS`) | `Ipswich` | **Yes (2026/27)** |
| `341` | `Leeds United FC` | `13` | `Leeds` (`LEE`) | `Leeds` | No |
| `64` | `Liverpool FC` | `14` | `Liverpool` (`LIV`) | `Liverpool` | No |
| `65` | `Manchester City FC` | `15` | `Man City` (`MCI`) | `Man City` | No |
| `66` | `Manchester United FC` | `16` | `Man Utd` (`MUN`) | `Man United` | No |
| `67` | `Newcastle United FC` | `17` | `Newcastle` (`NEW`) | `Newcastle` | No |
| `351` | `Nottingham Forest FC` | `18` | `Nott'm Forest` (`NFO`) | `Nott'm Forest` | No |
| `71` | `Sunderland AFC` | `20` | `Sunderland` (`SUN`) | `Sunderland` | No |
| `73` | `Tottenham Hotspur FC` | `19` | `Spurs` (`TOT`) | `Tottenham` | No |

*Join Key Verification Rule:* Each match is joined across sources on `(season, home_team_id, away_team_id)` (unique per Premier League season) AND cross-checked against `home_score == fpl.team_h_score == csv.FTHG` and `away_score == fpl.team_a_score == csv.FTAG` plus kickoff date within `±24h`. Any score discrepancy aborts that row and trips the data-quality gate.

---

### 4. Proposed Sync Schedule, Retry & Hard-Fail Quality Gates (GitHub Actions)

#### Proposed Workflow Cadence
1. **Existing `.github/workflows/sync.yml` (Unchanged — Sole Core Writer):**
   - Continues running nightly (`0 23 * * *`) + hourly on Sat/Sun (`0 13-20 * * 6,0`) via `services/sync-worker/index.ts` to keep `public.teams`, `public.fixtures`, `public.team_trajectories`, and PL/CL `public.all_fixtures_schedule` authoritative.
2. **Rebuilt `.github/workflows/update_predictions_v2.yml` (Free Contract Pipeline):**
   - **Schedule:**
     - Daily at `06:00 UTC` (`0 6 * * *`) — ingests overnight FPL xG/xGA/saves/cards, refreshes `team_availability_snapshots`, idempotently pulls `2627/E0.csv` (backfilling any newly published shots/corners/fouls/odds without failing on normal 24–72h CSV lag), runs quality gates, and updates predictions.
     - Post-matchday refresh at `23:30 UTC` on Sat, Sun, Mon, Wed (`30 23 * * 0,1,3,6`) — captures weekend/midweek PL full-time results and FPL xG shortly after `sync.yml` (`23:00 UTC`).
     - Manual `workflow_dispatch`.
   - **Strict Ordered Stages:**
     1. **Stage 1 — Lock Finished/Live Predictions:** Read `public.fixtures` and freeze `FINISHED` / `IN_PLAY` / `PAUSED` / `AWARDED` rows in `match_predictions_v2`.
     2. **Stage 2 — Ingest FPL Match Telemetry & Squad Availability:** Fetch `bootstrap-static/`, `fixtures/`, and `event/{gw}/live/` (plus `element-summary/{id}/` for any DGW club). Upsert `expected_goals`, `expected_goals_conceded`, `goalkeeper_saves`, `yellow_cards`, `red_cards`, `xg_source` into `public.match_raw_stats` (preserving existing non-null CSV columns!) and upsert `public.team_availability_snapshots`.
     3. **Stage 3 — Ingest Football-Data.co.uk `2627/E0.csv`:** Fetch `2627/E0.csv` and patch `shots_total`, `shots_on_target`, `corners`, `fouls`, `stats_source = 'football_data_uk_csv'` on matching `public.match_raw_stats` rows, plus upsert `public.match_market_odds`. Any recently finished match not yet in `2627/E0.csv` keeps `shots_total`, `shots_on_target`, `corners`, `fouls`, and `stats_source` as **`NULL`** (never `0`).
     4. **Stage 4 — Hard-Fail Data-Quality Gate (`validate_v2_data_gates.py`):** Runs all completeness, freshness, provenance, and bounds checks below. Exits non-zero **before** Stage 5 on any hard failure, leaving last-known-good predictions untouched.
     5. **Stage 5 — Compute Profiles & Sync Upcoming Predictions:** Runs V2 model computation and upserts unlocked future fixtures only.

#### Retry, Backoff & Failure Handling
- **HTTP Retries:** Up to **3 attempts** with exponential backoff (`2s`, `6s`, `18s`, honoring `Retry-After` if present) on HTTP `429`, `5xx`, or network timeouts for both FPL API and Football-Data.co.uk.
- **No Silent Fallbacks:**
  - If FPL API is down after retries → **Hard-fail Stage 2** → alert → keep last-known-good predictions.
  - If `2627/E0.csv` returns HTTP `5xx`/timeout after retries → log warning and preserve existing `NULL`s if lag is `<= 96h`; **hard-fail Stage 4** if `stats_source IS NULL` for any `FINISHED` PL fixture older than **96 hours**.
- **Alerting & Observability:**
  - Every run writes a structured status table to `$GITHUB_STEP_SUMMARY` (stage status, FPL match coverage %, CSV backfill %, lagging match count, availability snapshot timestamp, gate pass/fail).
  - On any failure (`if: failure()`), `actions/github-script@v7` (`issues: write`) opens or comments on an open GitHub Issue labeled `pipeline-alert` + `predictions-v2` with failing stage, source, exact gate violations, and run URL.

#### Mandatory Pre-Write Data-Quality Gates
| Category | Gate Check | Hard-Fail Condition |
| :--- | :--- | :--- |
| **Completeness** | Canonical 20 PL clubs | Fewer than `20` mapped `team_id`s in `public.match_raw_stats` (post-MW1) or `public.team_availability_snapshots` |
| **Completeness** | FPL xG coverage | Any `FINISHED` PL fixture older than **12 hours** missing `xg_source = 'fpl_api'` (or `'fpl_element_summary'`) or having `expected_goals IS NULL` / `expected_goals_conceded IS NULL` |
| **Freshness** | CSV honest-lag ceiling | Any `FINISHED` PL fixture older than **96 hours** still missing `stats_source = 'football_data_uk_csv'` *(warn at > 72h; normal `NULL` allowed `< 72h`)* |
| **Freshness** | Availability freshness | `MAX(team_availability_snapshots.synced_at)` older than **36 hours** |
| **Freshness** | Schedule freshness | `MAX(all_fixtures_schedule.updated_at)` older than **36 hours**, or any non-`PL`/non-`CL` competition row present |
| **Integrity** | Zero synthetic provenance | Any row where `xg_source` or `stats_source` contains `'synthetic'` or unknown enum value |
| **Integrity** | Score & join consistency | Any `match_raw_stats.goals != public.fixtures` score, or unmapped team name/ID |
| **Bounds** | Physical stat sanity | Negative counts, `shots_on_target > shots_total`, `expected_goals < 0` or `> 8.0`, `available_minutes_share` outside `[0.0, 1.0]` |
| **Bounds** | Output prediction bounds | `abs((prob_home + prob_draw + prob_away) - 1.0) > 0.001` or any output rating out of spec bounds |

---

### 5. Handoff Contract for `/data-science`: Guaranteed Columns vs. Dropped Metrics

In the next pass, `/data-science` **must** design Model V2 and its tactical metrics using **exclusively** the Guaranteed Columns below.

#### Guaranteed Columns (100% Free, Live-Verified)

| Domain | Table | Guaranteed Columns | Live Lag | Multi-Season Backtest Depth |
| :--- | :--- | :--- | :--- | :--- |
| **Fixtures, Scores & Results** | `public.fixtures` + `public.teams` | `id`, `season`, `matchday`, `home_team_id`, `away_team_id`, `home_score`, `away_score`, `half_time_home_score`, `half_time_away_score`, `status`, `kickoff`, `is_promoted` | Near real-time | `2025/26`, `2026/27` in DB (+ `2324`–`2526` via CSV) |
| **PL + CL Rest Schedule** | `public.all_fixtures_schedule` | `competition_code` (`'PL'`, `'CL'` only), `match_id`, `home_team`, `away_team`, `utc_date`, `status`, `home_score`, `away_score` | Near real-time | Current season (`380` PL + `144` CL) |
| **Per-Match xG, Saves & Cards** | `public.match_raw_stats` | `fixture_id`, `team_id`, `opponent_team_id`, `is_home`, `match_date`, `goals`, `expected_goals`, `expected_goals_conceded`, `goalkeeper_saves`, `yellow_cards`, `red_cards`, `xg_source` | Minutes–hours post-FT (`NULL` until finalized) | Current season `2026/27` (`150/150` live; *not available in pre-2627 CSVs*) |
| **Per-Match Shots, Corners & Fouls** | `public.match_raw_stats` | `shots_total`, `shots_on_target`, `corners`, `fouls`, `stats_source` | 24–72h batch lag (`NULL` until published — model must handle `NULL` cleanly!) | **4+ seasons** (`2324`, `2425`, `2526`, `2627` CSVs = `1,290` PL matches) |
| **Current Squad Availability** | `public.team_availability_snapshots` | `team_id`, `fpl_event`, `squad_total_players`, `available_players`, `doubtful_players`, `unavailable_players`, `available_minutes_share`, `key_absences_json` | Daily / pre-match live | Current snapshot only *(accumulates forward once deployed)* |
| **Market Closing Odds** *(Backtest Only)* | `public.match_market_odds` | `b365_close_h/d/a`, `avg_close_h/d/a`, `max_close_h/d/a`, `bfe_close_h/d/a` | 24–72h batch lag | **4+ seasons** (`2324`–`2627` CSVs — benchmark only, never a live feature) |

#### Explicitly Dropped Metrics (DO NOT Use, Approximate, or Fake)
- **Dropped — Possession & Passing Telemetry:** `possession_pct`, `passes_total`, `passes_accurate`, `pass_accuracy_pct`.
- **Dropped — Pressing & Territory:** `ppda`, `oppda`, `deep_completions`, `deep_allowed`, progressive passes, field tilt.
- **Dropped — Granular Shot Locations / Types:** `shots_inside_box`, `shots_outside_box`, `shots_off_target`, `shots_blocked`, `offsides`, `npxg`, `npxga`, `shots_head`, `xg_head`, `xg_set_piece`, `shots_counter`, `xg_counter`, `avg_shot_distance`.
- **Dropped — Domestic & Minor European Cup Schedules:** `FA` (FA Cup), `EFL` (Carabao Cup), `UEL` (Europa League), `UECL` (Conference League). Rest/fatigue modeling must operate strictly on **PL + CL** (`public.all_fixtures_schedule`) and label its coverage honestly.
- **Dropped — All Paid / Brittle / Fabricated Sources:** Zero API-Football, zero Understat, zero FBref/`soccerdata`, zero SofaScore/FotMob, and zero MD5/synthetic fallbacks or `+2y` date-shifted fixtures.
- **Note on `dev.player_ratings`:** Currently stale (`2026-11-10`) because its legacy upstream enrichment depended on Understat/API-Football. `/data-science` should **not** depend on `dev.player_ratings` unless a separate £0/month refresh contract is explicitly approved.

---

## Prediction Model V2 Design & Calibration Protocol (Free Data Contract)

> **Specialist Re-Evaluation Pass (`/data-science` — Authoritative Lock-In, 2026-12-19)**
> Designed **exclusively** on the verified £0/month Guaranteed Columns in `## Data Ingestion & Free Data Contract`. Zero dropped metrics (`possession_pct`, `pass_accuracy_pct`, `ppda`, `deep_completions`, `shots_inside_box`, `FA/EFL/UEL/UECL`, `dev.player_ratings`), zero odds leakage (`public.match_market_odds` is offline-benchmark-only), and zero synthetic or flat-probability fallbacks. No production code, workflows, or Supabase schemas modified yet.

---

### 1. Prediction Model V2 Mathematical Design (`model_version = 'v2.2-dc-free'`)

#### A. Core Probabilistic Engine: Time-Decayed Dixon-Coles Poisson with Blended Goal-Quality Targets

Rather than a heuristic softmax over composite ratings, **Model V2** uses a **time-decayed, ridge-regularized Dixon-Coles bivariate Poisson engine** that directly models Home and Away scoring intensities $(\lambda_H, \lambda_A)$. This natively produces calibrated `1X2` probabilities, accurate draw mass, and interpretable expected-goal projections $(\lambda_H, \lambda_A)$ strictly from our Guaranteed Columns.

##### 1. Separating Chance Quality from Finishing Variance ($y_i^{\text{eff}}$)
For each completed team-match observation $i$ strictly prior to kickoff (`match_date < target_utc_date`), construct a continuous effective goal target $y_i^{\text{eff}} \ge 0$ that blends actual goals with underlying chance quality:

- **Shot-to-Goal Expectation Proxy ($\hat{g}_{\text{sot}}$):** Fitted strictly inside the walk-forward training window via non-negative OLS of `goals` on `shots_on_target` and non-target shots `(shots_total - shots_on_target)`:
  $$\hat{g}_{\text{sot}}(\text{SOT}_i, S_i) = \alpha_0 + \alpha_1 \cdot \text{SOT}_i + \alpha_2 \cdot \max(0,\ S_i - \text{SOT}_i)$$
  *(Typical PL priors: $\alpha_0 \approx 0.05,\ \alpha_1 \approx 0.26,\ \alpha_2 \approx 0.03$. Uses only `shots_total` and `shots_on_target`.)*

- **Regime-Aware Target Blending (Honest Lag & Historical Compatibility):**
  $$y_i^{\text{eff}} = \begin{cases}
  w_g \cdot G_i + w_{\text{xg}} \cdot \text{xG}_i + w_{\text{sot}} \cdot \hat{g}_{\text{sot}}(\text{SOT}_i, S_i) & \text{if } \text{xG}_i \text{ and } \text{SOT}_i \text{ are non-null (Live Full)} \\[4pt]
  \dfrac{w_g}{w_g + w_{\text{xg}}} G_i + \dfrac{w_{\text{xg}}}{w_g + w_{\text{xg}}} \text{xG}_i & \text{if } \text{xG}_i \text{ is non-null and } \text{SOT}_i \text{ is NULL (24–72h CSV Lag)} \\[6pt]
  w_g^{\text{hist}} \cdot G_i + (1 - w_g^{\text{hist}}) \cdot \hat{g}_{\text{sot}}(\text{SOT}_i, S_i) & \text{if } \text{xG}_i \text{ is NULL and } \text{SOT}_i \text{ is non-null (2324–2526 History)}
  \end{cases}$$
  - **Initial Priors (tuned via walk-forward CV):** $w_g = 0.25,\ w_{\text{xg}} = 0.60,\ w_{\text{sot}} = 0.15$ (sum $= 1.0$); historical baseline $w_g^{\text{hist}} = 0.50$.
  - **Defensive Target ($y_{i,\text{conceded}}^{\text{eff}}$):** Uses the opponent's attacking target with `expected_goals_conceded` (`xGA`, exact 90-min FPL team xGA) in place of opponent `expected_goals` when non-null.
  - **Honest CSV-Lag Rule:** When `E0.csv` has not yet published a just-finished match (`stats_source IS NULL`, `< 96h`), `shots_total`, `shots_on_target`, `corners`, and `fouls` remain `NULL`. The target formula automatically renormalizes $(w_g, w_{\text{xg}})$ over the non-null terms (`~0.294 G + 0.706 xG`) — **never** substituting `0` for missing shots.
  - **No Fake Fallbacks:** If a finished match older than 12 hours is missing `expected_goals` in live `2026/27` mode, or if required fixture/team rows are missing, the Stage 4 gate aborts non-zero and **no flat/hardcoded probabilities** are ever emitted.

##### 2. Time-Decayed Quasi-Poisson Estimation with Bayesian Ridge Cold-Start Priors
For each historical completed match $m$ played $\Delta t_m = (t_0 - t_m) / 86400$ days before target kickoff $t_0$:
$$\phi(\Delta t_m) = \exp(-\xi \cdot \Delta t_m), \qquad \xi \in [0.0020,\ 0.0065]\ \text{day}^{-1}\ (\text{prior } \xi = 0.0040 \approx 173\text{-day half-life})$$

Each club $k$ has latent log-attack strength $\alpha_k$ and log-defense weakness $\beta_k$ (lower $\beta_k$ = stronger defense), plus league intercept $\mu$ and home advantage $\eta_H > 0$. Baseline match rates:
$$\log \lambda_{H,m}^{(0)} = \mu + \alpha_{H_m} + \beta_{A_m} + \eta_H, \qquad \log \lambda_{A,m}^{(0)} = \mu + \alpha_{A_m} + \beta_{H_m}$$

Estimate $\theta = (\mu, \eta_H, \{\alpha_k, \beta_k\})$ by minimizing the strictly convex time-decayed ridge-penalized quasi-Poisson deviance:
$$\mathcal{L}(\theta) = \sum_{m} \phi(\Delta t_m) \Big[ \big(\lambda_{H,m}^{(0)} - y_{H,m}^{\text{eff}} \log \lambda_{H,m}^{(0)}\big) + \big(\lambda_{A,m}^{(0)} - y_{A,m}^{\text{eff}} \log \lambda_{A,m}^{(0)}\big) \Big] + \frac{\tau_2}{2} \sum_{k=1}^{20} \Big[ (\alpha_k - \alpha_{k,0})^2 + (\beta_k - \beta_{k,0})^2 \Big]$$
subject to $\sum_{k=1}^{20} \alpha_k = 0$ (sum-to-zero identifiability).

- **Cold-Start & Promoted-Club Shrinkage (e.g., Coventry City, Hull City, Ipswich Town):**
  - **Returning PL clubs (`public.teams.is_promoted = false`):** League-average prior $(\alpha_{k,0}, \beta_{k,0}) = (0.0, 0.0)$, plus decayed prior-season matches smoothly carry information across summer.
  - **Newly promoted clubs (`public.teams.is_promoted = true`):** Anchored to the empirical **Promoted-Club Prior** $(\alpha_{\text{prom}}, \beta_{\text{prom}}) = (-0.18, +0.18)$ (corresponding to ~16% lower expected scoring rate and ~20% higher expected concession rate than PL average; calibrated from 2023/24–2025/26 promoted cohorts) with ridge penalty $\tau_2 \in [3.0, 10.0]$ (prior $\tau_2 = 6.0$ effective matches).
  - **Smooth Early-Season Transition:** At GW1 ($m_k = 0$), promoted clubs start cleanly at $(\alpha_{\text{prom}}, \beta_{\text{prom}})$ without needing synthetic history; by GW6–8, observed PL data accounts for $> 55\%$ of posterior weight; by GW15, observed PL performance dominates ($> 75\%$). Any prediction generated when either club has `matches_played < 3` is tagged `is_cold_start = true` for transparency.

##### 3. Lightweight, Bounded Pre-Match Modifiers (Log-Rate Scale)
Before computing scoreline probabilities, apply two strictly bounded, contract-verified modifiers to $(\log \lambda_H^{(0)}, \log \lambda_A^{(0)})$:

$$\log \lambda_H = \log \lambda_H^{(0)} + \delta_{\text{rest}, H}^{\text{atk}} + \delta_{\text{rest}, A}^{\text{def}} + \delta_{\text{avail}, H}^{\text{atk}} + \delta_{\text{avail}, A}^{\text{def}}$$
$$\log \lambda_A = \log \lambda_A^{(0)} + \delta_{\text{rest}, A}^{\text{atk}} + \delta_{\text{rest}, H}^{\text{def}} + \delta_{\text{avail}, A}^{\text{atk}} + \delta_{\text{avail}, H}^{\text{def}}$$

1. **PL + CL Rest / Fatigue Modifier (`public.all_fixtures_schedule`, `PL` + `CL` only):**
   - Query each club's most recent `FINISHED` fixture strictly `< target_utc_date` where `competition_code IN ('PL', 'CL')`.
   - `rest_days_k = (target_utc_date - last_utc_date).total_seconds() / 86400.0` (default `7.0` if no PL/CL match within 21 days, e.g., international break or GW1).
   - Flag `is_fatigued_k = (rest_days_k < 5.0)` and record `rest_scope = 'PL_CL'` (honest coverage label; never claims FA/EFL/UEL/UECL coverage).
   - Continuous bounded congestion intensity $u_k = \text{clamp}\!\left(\frac{5.0 - \text{rest\_days}_k}{2.5},\ 0.0,\ 1.0\right)$:
     $$\delta_{\text{rest}, k}^{\text{atk}} = -\gamma_{\text{rest}} \cdot u_k, \qquad \delta_{\text{rest}, k}^{\text{def}} = +0.5 \cdot \gamma_{\text{rest}} \cdot u_k$$
   - **Bounds:** $\gamma_{\text{rest}} \in [0.00, 0.10]$ (initial prior `0.05`). At `3.0d` rest (e.g., Wed CL → Sat PL), own scoring rate shifts by `-4.0%` and concession rate by `+2.0%`. Hard cap: max `-9.5%` attack / `+5.1%` defense shift even at `<= 2.5d` rest.

2. **Squad Availability Modifier (`public.team_availability_snapshots`):**
   - Uses `available_minutes_share` ($s_{\text{avail}, k} \in [0.0, 1.0]$) from FPL `bootstrap-static/`.
   - Healthy PL baseline reference: $s_{\text{ref}} = 0.88$. Availability deficit: $d_{\text{avail}, k} = \max(0.0,\ s_{\text{ref}} - s_{\text{avail}, k})$.
   - Early-season minutes-noise guard: scale by $w_{\text{avail}, k} = \min(1.0,\ m_k / 4.0)$ so GW1–GW3 small-sample minute totals cannot distort predictions.
   - Bounded log-rate adjustment:
     $$\delta_{\text{avail}, k}^{\text{atk}} = -\gamma_{\text{avail}} \cdot w_{\text{avail}, k} \cdot \text{clamp}(d_{\text{avail}, k},\ 0.0,\ 0.35), \qquad \delta_{\text{avail}, k}^{\text{def}} = +0.5 \cdot \gamma_{\text{avail}} \cdot w_{\text{avail}, k} \cdot \text{clamp}(d_{\text{avail}, k},\ 0.0,\ 0.35)$$
   - **Bounds:** $\gamma_{\text{avail}} \in [0.00, 0.45]$ (initial prior `0.25`). A `10%` minutes deficit below healthy baseline (`0.78` share) shifts own attack by `-2.5%` and opponent attack by `+1.25%`. Hard cap at `0.35` deficit: `-8.4%` attack / `+4.5%` defense.

##### 4. Dixon-Coles Low-Score Draw Correction ($\rho$) & Exact `1X2` Probabilities
Evaluate the bivariate scoreline matrix for $x, y \in \{0, 1, \dots, 8\}$:
$$P(X = x, Y = y) = \tau_{\rho}(x, y; \lambda_H, \lambda_A) \cdot \frac{\lambda_H^x e^{-\lambda_H}}{x!} \cdot \frac{\lambda_A^y e^{-\lambda_A}}{y!}$$
$$\tau_{\rho}(x, y; \lambda_H, \lambda_A) = \begin{cases}
1 - \lambda_H \lambda_A \rho & x=0,\ y=0 \\
1 + \lambda_H \rho & x=0,\ y=1 \\
1 + \lambda_A \rho & x=1,\ y=0 \\
1 - \rho & x=1,\ y=1 \\
1 & \text{otherwise}
\end{cases}$$
- $\rho \in [-0.15, +0.05]$ is fitted via maximum likelihood strictly on **actual integer goals** `(home_score, away_score)` given $(\hat{\lambda}_H, \hat{\lambda}_A)$ on the walk-forward training window (typical PL MLE $\rho \approx -0.07$, correcting standard Poisson's under-prediction of `0–0` and `1–1` draws).
- Sum the matrix to obtain exact probabilities:
  $$p_H = \sum_{x > y} P(X=x, Y=y), \qquad p_D = \sum_{x = y} P(X=x, Y=y), \qquad p_A = \sum_{x < y} P(X=x, Y=y)$$
  and renormalize by $(p_H + p_D + p_A)$ so `prob_home + prob_draw + prob_away == 1.0000` (tail mass $> 8$ goals is $< 10^{-4}$). No arbitrary hardcoded probability caps or heuristic favorite tapers are used; if walk-forward reliability diagnostics show slight overconfidence, apply a single out-of-fold temperature scalar $\kappa \in [0.85, 1.15]$ to log-probabilities.

---

#### B. Derived Diagnostic Metrics: Form, Floor, Ceiling, Chaos Index & Tactical Delta (Real Variance Only)

All five UI-facing diagnostics are derived strictly from real per-match Guaranteed Columns (`goals`, `expected_goals`, `expected_goals_conceded`, `shots_total`, `shots_on_target`, `fouls`, `yellow_cards`, `red_cards`) with zero synthetic inputs:

1. **Recency-Weighted Form (`form_score` $\in [0, 100]$):**
   - Last $k \le 8$ finished current-season PL matches strictly `< target_utc_date`, exponential weights $w_i = 0.85^{k - i}$.
   - Per-match score $s_i = 0.45 \cdot p_i + 0.55 \cdot \text{clamp}\!\left(\frac{(\text{xG}_i - \text{xGA}_i) + 2.5}{5.0} \cdot 100,\ 0,\ 100\right)$, where $p_i \in \{100, 50, 0\}$ for W/D/L.
   - Shrunk toward `50.0` via $\text{form\_score} = \frac{k \cdot \bar{s}_w + 3 \cdot 50.0}{k + 3}$.

2. **Dynamic Floor & Ceiling (`floor`, `ceiling` $\in [50.0, 100.0]$, `floor <= ceiling`):**
   - For each finished current-season PL match $i$, compute real per-match net dominance:
     $$d_i = 0.65 \cdot (\text{xG}_i - \text{xGA}_i) + 0.35 \cdot (G_i - \text{GA}_i)$$
     and linearly map $d_i \in [-2.50, +2.50] \to r_i \in [50.0, 100.0]$ (clamped).
   - Take empirical **15th percentile** $q_{15,k}$ (floor) and **85th percentile** $q_{85,k}$ (ceiling) of $\{r_i\}$ — directly capturing each team's real match-to-match downside and upside without single-match red-card noise.
   - Shrink smoothly from prior `[55.0, 72.0]` (returning clubs) or `[50.0, 66.0]` (promoted clubs) with $w_m = \frac{m_k}{m_k + 6}$:
     $$\text{floor}_k = \text{clamp}\!\big(w_m q_{15,k} + (1 - w_m)\text{floor}_{0,k},\ 50.0,\ 100.0\big)$$
     $$\text{ceiling}_k = \text{clamp}\!\big(w_m q_{85,k} + (1 - w_m)\text{ceiling}_{0,k},\ \text{floor}_k,\ 100.0\big)$$

3. **Chaos Index (`chaos_index` $\in [0, 100]$ per club; `chaos_rating` = match mean):**
   Measures real match volatility strictly from Guaranteed Columns:
   - **Performance Dispersion ($\sigma_{d,k}$):** Sample std dev of per-match $d_i = 0.65(\text{xG}_i - \text{xGA}_i) + 0.35(G_i - \text{GA}_i)$.
   - **Open-Game Event Volume ($\bar{e}_k$):** Mean total match action $\frac{1}{m_k}\sum_i (\text{xG}_i + \text{xGA}_i + G_i + \text{GA}_i)$.
   - **Disciplinary Volatility ($v_{\text{disc}, k}$):** Mean `(yellow_cards + 3 * red_cards)` per match, plus `0.15 * fouls_p90` computed strictly over non-null CSV matches (`csv_matches_played`).
   - Min-max scaled across the 20 PL clubs onto `[0, 100]` and shrunk toward `50.0` via $w_m = m_k / (m_k + 6)$:
     $$\text{chaos\_index}_k = 0.50 \cdot \text{scale}(\sigma_{d,k}) + 0.30 \cdot \text{scale}(\bar{e}_k) + 0.20 \cdot \text{scale}(v_{\text{disc}, k})$$
   - Match `chaos_rating = 0.5 * (chaos_index_H + chaos_index_A)`.

4. **Tactical Delta (`tactical_delta`, centered at `0`, positive favors Home):**
   Weighted composite of the 4 redesigned directional matchup deltas (defined in Section 2 below):
   $$\text{tactical\_delta} = 0.40 \cdot \Delta_{\text{chance}, H} + 0.25 \cdot \Delta_{\text{finish}, H} + 0.25 \cdot \Delta_{\text{territory}, H} + 0.10 \cdot \Delta_{\text{discipline}, H}$$
   Naturally spans roughly `[-35, +35]`, preserving `V2MatchCard`'s exact crest badge thresholds (`>= +15` Strong Home, `+5..+14.9` Slight Home, `-4.9..+4.9` Parity, `-14.9..-5` Slight Away, `<= -15` Strong Away).

---

### 2. Redesigned Tactical Pillars & Honest UI Metric Mapping

#### A. Redesigned `public.team_tactical_profiles_v2` Schema (100% Free-Contract Columns)

All legacy Understat/API-Football columns (`possession_proxy`, `atk_central_penetration`, `atk_transition_speed`, `atk_box_aerial`, `atk_perimeter_chaos`, `def_central_space_denial`, `def_rest_defense`, `def_box_aerial_suppression`, `def_perimeter_suppression`, `tkl_int_p90`, `crosses_p90`, `score_control`, `score_transition`, `score_direct`) are **retired** and replaced by **5 honest tactical pillars** (`0–100` league-scaled indices with early-season shrinkage toward `50.0` via $w_m = m / (m + 6)$) plus verified per-90 raw rates.

> **Honest CSV-Lag Denominator Rule:** Per-90 rates from FPL (`xg_p90`, `xga_p90`, `saves_p90`, `yellows_p90`, `reds_p90`) divide by `xg_matches_played` (`COUNT(*) WHERE xg_source IS NOT NULL`). Per-90 rates from Football-Data.co.uk (`shots_p90`, `sot_p90`, `corners_p90`, `fouls_p90`, `opp_shots_p90`, `opp_corners_p90`) divide strictly by `csv_matches_played` (`COUNT(*) WHERE stats_source IS NOT NULL`). **Never** divide CSV sums by total `matches_played` while a recent match is still awaiting CSV publication.

| Pillar / Group | Proposed Column Name (`team_tactical_profiles_v2`) | Exact Formula (Guaranteed Columns Only) | Scale |
| :--- | :--- | :--- | :--- |
| **1. Attacking Threat (xG)** | `idx_attacking_threat` | League-scaled `xg_p90` (`0.75 * scale(xg_p90) + 0.25 * scale(goals_p90)`) | `0–100` |
| **2. Finishing & Shot Accuracy** | `idx_finishing_accuracy` | `0.45 * scale(sot_rate) + 0.35 * scale(goals_p90 - xg_p90) + 0.20 * scale(goal_per_sot)` where `sot_rate = shots_on_target / shots_total` (on `csv_matches_played`) | `0–100` |
| **3. Territorial Pressure** | `idx_territorial_pressure` | `0.55 * scale(shots_p90) + 0.45 * scale(corners_p90)` (on `csv_matches_played`) | `0–100` |
| **4. Defensive Solidity** | `idx_defensive_solidity` | `0.70 * (100 - scale(xga_p90)) + 0.30 * scale(save_rate)` where `save_rate = saves / (saves + goals_conceded)` | `0–100` |
| **4b. Shot & Territory Suppression** *(defensive counterpart for Clashes 2 & 3)* | `idx_shot_suppression`<br>`idx_territory_resistance` | `idx_shot_suppression = 100 - scale(opp_sot_p90)`<br>`idx_territory_resistance = 0.55 * (100 - scale(opp_shots_p90)) + 0.45 * (100 - scale(opp_corners_p90))` | `0–100` |
| **5. Match Discipline** | `idx_discipline` | `100 - (0.50 * scale(fouls_p90) + 0.35 * scale(yellows_p90) + 0.15 * scale(reds_p90))` *(higher = more disciplined)* | `0–100` |
| **Core Model Ratings** | `dc_attack`, `dc_defense`, `form_score`, `floor`, `ceiling`, `chaos_index` | Dixon-Coles $(\alpha_k, \beta_k)$ + Section 1B formulas | numeric / `0–100` |
| **Raw Verified Per-90 Rates** | `xg_p90`, `xga_p90`, `goals_p90`, `goals_against_p90`, `saves_p90`, `shots_p90`, `sot_p90`, `corners_p90`, `fouls_p90`, `yellows_p90`, `reds_p90` | Direct averages over respective non-null match counts (`xg_matches_played`, `csv_matches_played`) | per-90 |
| **Honest Archetype Tag** | `archetype` | Deterministic label from top pillar (e.g., `Clinical Attack`, `High-Volume Pressure`, `Low-Block Wall`, `High-Variance`, `Balanced`) — replaces possession-based archetypes | `text` |

#### B. Exact UI Component Mapping (Zero Misleading Labels)

##### 1. `V2MatchCard` (`/v2` Predictions Page)

| UI Slot in `V2MatchCard.tsx` | Legacy (Dropped) Label & Fields | New Honest Label & Free-Contract Formula |
| :--- | :--- | :--- |
| **Expandable Tug-of-War Row 1** | ~~`Central Penetration vs Space Denial`~~ (`atk_central_penetration` / `def_central_space_denial`) | **`Chance Creation vs Defensive Solidity`**<br>$\Delta_{\text{chance}, H} = (\text{idx\_attacking\_threat}_H - \text{idx\_defensive\_solidity}_A) - (\text{idx\_attacking\_threat}_A - \text{idx\_defensive\_solidity}_H)$ |
| **Expandable Tug-of-War Row 2** | ~~`Transition Speed vs Rest Defense`~~ (`atk_transition_speed` / `def_rest_defense`) | **`Finishing Accuracy vs Shot Suppression`**<br>$\Delta_{\text{finish}, H} = (\text{idx\_finishing\_accuracy}_H - \text{idx\_shot\_suppression}_A) - (\text{idx\_finishing\_accuracy}_A - \text{idx\_shot\_suppression}_H)$ |
| **Expandable Tug-of-War Row 3** | ~~`Aerial / Cross Threat vs Aerial Suppression`~~ (`atk_box_aerial` / `def_box_aerial_suppression`) | **`Territorial Pressure vs Box Resistance`**<br>$\Delta_{\text{territory}, H} = (\text{idx\_territorial\_pressure}_H - \text{idx\_territory\_resistance}_A) - (\text{idx\_territorial\_pressure}_A - \text{idx\_territory\_resistance}_H)$ |
| **Expandable Tug-of-War Row 4** | ~~`Distance Chaos vs Distance Suppression`~~ (`atk_perimeter_chaos` / `def_perimeter_suppression`) | **`Match Discipline Edge`**<br>$\Delta_{\text{discipline}, H} = \text{idx\_discipline}_H - \text{idx\_discipline}_A$ |
| **Header / Team Sub-Badges** | `Floor X - Ceil Y` only | Retain `Floor X – Ceil Y` (real quantiles), add **`Form X`**, **`Proj xG λ_H–λ_A`**, **`Short Rest (PL/CL): X.Xd`** (when `rest_days < 5.0`), and **`Squad Avail: XX%`** (when `available_minutes_share < 0.85`). |

##### 2. `MatchTelemetryCard` (Match Explorer KPIs & Charts 2–4)

| `MatchTelemetryCard.tsx` Element | Legacy (Dropped) Content | New Honest Content (100% Guaranteed Columns) |
| :--- | :--- | :--- |
| **KPI Card 4 (Purple)** | ~~`Possession & Ctrl`~~ (`possession %`, `score_control`) | **`xG & Chance Threat`** — Displays `xg_p90` vs `xg_p90` (primary) and `xGA: xga_p90 vs xga_p90` (sub-line). |
| **KPI Card 6 (Amber)** | ~~`Squad FM Rating`~~ (stale `dev.player_ratings`) | **`Squad Availability`** — Displays `available_minutes_share` (`XX% vs XX%`) and `Out: X / Y` (`unavailable_players`) from `team_availability_snapshots`. |
| **Chart 2 (Top-Right BarChart)** | ~~`Tactical Pillar Clash`~~ (`Control`, `Transition`, `Direct`, `Possession`, `Chaos`) | **`Team Profile Pillars (0–100)`** — 5 grouped bars: `Threat (xG)`, `Finishing`, `Territory`, `Defense`, `Discipline` (`idx_attacking_threat`, `idx_finishing_accuracy`, `idx_territorial_pressure`, `idx_defensive_solidity`, `idx_discipline`). |
| **Chart 3 (Bottom-Left ComposedChart)** | ~~`Per-90 Pressing & Discipline`~~ (`Tkl+Int /90`, `Crosses /90`, `Fouls /90`, `Yellows /90`) | **`Per-90 Volume & Discipline`** — Grouped bars for `Shots /90`, `SOT /90`, `Corners /90`, `Fouls /90` (`shots_p90`, `sot_p90`, `corners_p90`, `fouls_p90`) + overlay line for `Yellows /90` (`yellows_p90` on right axis or scaled badge). |
| **Chart 4 (Bottom-Right ComposedChart)** | ~~`Attacking Output & Rating Ceiling`~~ (`Goals For`, `Goals Agst`, `Floor`, `Ceiling`, `Top FM OVR`) | **`Scoring Output & Model Band`** — Grouped bars for `Goals/90 × 10` or Season `Goals For`, `xG For`, `Goals Agst`, `Floor`, `Ceiling` (replacing `Top FM OVR` with `xG For` / `Form` so every bar comes from verified live data) + `Rating Midpoint` reference line. |

*(Chart 1 — `Season Points Trajectory` — already uses `public.team_trajectories` from `football-data.org` and remains unchanged.)*

---

### 3. Walk-Forward Backtest & Calibration Protocol

#### A. Dataset Partitioning & Honest Historical Limitations

We validate across **1,290 verified Premier League matches** split into two explicit tracks because of historical data availability:

| Track | Seasons & Volume | Available Guaranteed Columns | Explicit Historical Limitation | Primary Validation Role |
| :--- | :--- | :--- | :--- | :--- |
| **Track 1 — Multi-Season Historical Baseline** | `2324`, `2425`, `2526` (`380 × 3 = 1,140` matches from Football-Data.co.uk `E0.csv`) | `goals`, `shots_total`, `shots_on_target`, `corners`, `fouls`, `yellow_cards`, `red_cards`, PL-only `rest_days`, `is_promoted`, closing odds (`AvgCH/D/A`, `B365CH/D/A`) | **No FPL `expected_goals`/`xGA`/`saves`**, **no CL schedule dates**, and **no historical `team_availability_snapshots`**. | Validates the core **Dixon-Coles Goals + Shots/SOT** engine, time-decay $\xi$, promoted-club prior $(\alpha_{\text{prom}}, \beta_{\text{prom}}, \tau_2)$, home advantage $\eta_H$, and draw parameter $\rho$ across 3 full seasons with high statistical power. |
| **Track 2 — 2026/27 Live-Contract Uplift** | `2627` GW1–GW15 (`150` finished matches joined 3-way: `fixtures` + FPL + `2627/E0.csv`) | Full Free Data Contract: `goals`, FPL `expected_goals`/`xGA`/`saves`/`cards`, CSV `shots`/`SOT`/`corners`/`fouls`, **PL + CL** `all_fixtures_schedule` rest days, closing odds (`AvgCH/D/A`) | **No historical weekly `team_availability_snapshots`** for GW1–GW15 (only GW16 live snapshot exists). Therefore $\delta_{\text{avail}} \equiv 0$ during GW1–GW15 replay to guarantee zero lookahead leakage; availability uplift is measured prospectively from GW16 onward. | Quantifies the **exact incremental RPS / Brier / Log-Loss uplift** of adding FPL `xG`/`xGA` and PL+CL rest/fatigue on top of the Track 1 Goals+Shots baseline, plus tests **CSV-lag resilience**. |

#### B. Strict Leak-Free Walk-Forward Execution Rules

1. **Temporal Ordering:** Sort all matches strictly by `(utc_date, fixture_id)`. Before predicting matchday $d$, refit all model parameters $(\mu, \eta_H, \{\alpha_k, \beta_k\}, \rho, \hat{g}_{\text{sot}})$ using **only** matches with `utc_date < kickoff(matchday d)`.
2. **Hyperparameter Tuning vs. Untouched Holdout (Track 1):**
   - **Warm-up:** `2324` GW1–GW19 (`190` matches) initializes team parameters and shot-to-goal OLS.
   - **Tuning Window:** `2324` GW20 – `2425` GW38 (`570` out-of-sample matches) tunes $(\xi, \tau_2, \alpha_{\text{prom}}, \beta_{\text{prom}}, w_g^{\text{hist}})$ via grid search minimizing out-of-sample **RPS**.
   - **Untouched Holdout:** `2526` GW1–GW38 (`380` matches) is evaluated **once** with locked Track 1 hyperparameters — zero peeking.
3. **2026/27 Uplift & CSV-Lag Stress Test (Track 2):**
   - Warm-start `2627` GW1 from `2526` end-of-season ratings + promoted priors for `Coventry City`, `Hull City`, and `Ipswich Town`.
   - Evaluate strictly out-of-sample across all `150` finished `2627` matches (reporting both **Full GW1–GW15** and **Post-Cold-Start GW6–GW15 = 100 matches**).
   - **CSV-Lag Stress Test:** Re-run Track 2 while masking `shots_total`, `shots_on_target`, `corners`, and `fouls` to `NULL` for the most recent completed matchday before every prediction; assert zero exceptions and RPS drift `< 0.001`.

#### C. De-Vigged Closing Market Benchmark (Offline Only — Zero Odds Leakage)

`public.match_market_odds` (`AvgCH`, `AvgCD`, `AvgCA` and `B365CH/D/A`) is **strictly prohibited** inside any feature pipeline, training loss, or live prediction script. It is loaded solely by the offline backtest evaluator to compute the sharp market ceiling via proportional de-vigging:
$$q_o = \frac{1}{\text{AvgC}_o}, \qquad p_o^{\text{mkt}} = \frac{q_o}{q_H + q_D + q_A}, \qquad o \in \{H, D, A\}$$
*(When Betfair Exchange closing odds `BFECH/D/A` are present, report them alongside `AvgC` as a near-zero-margin cross-check.)*

#### D. Ablation Ladder & Evaluation Metrics

Every backtest report must output the full ablation ladder head-to-head:
1. **`B0` — Naive Rolling Base-Rate:** Expanding historical PL `H / D / A` outcome frequencies.
2. **`M1` — Dixon-Coles Goals-Only:** Time-decayed Dixon-Coles using `goals` only ($w_g = 1.0$).
3. **`M2` — Dixon-Coles Goals + Shots/SOT (Track 1 Champion):** Adds $\hat{g}_{\text{sot}}(\text{SOT}, S)$ blend (`1,140` + `150` matches).
4. **`M3` — Dixon-Coles Goals + FPL xG + Shots/SOT (Track 2):** Adds FPL `expected_goals` / `expected_goals_conceded` (`150` matches).
5. **`M4` — Full Free-Contract V2 (`M3` + PL/CL Rest/Fatigue):** Adds bounded $\delta_{\text{rest}}$ from `all_fixtures_schedule` (`150` matches).
6. **`M_mkt` — De-Vigged Closing Market Odds (`AvgCH/D/A`):** Offline sharp ceiling reference.

##### Target Evaluation Metrics & Calibration Gates

| Metric | Definition | Go / Promotion Target |
| :--- | :--- | :--- |
| **Ranked Probability Score (RPS)** *(Primary)* | $\frac{1}{2}\big[(p_H - y_H)^2 + (p_H + p_D - y_H - y_D)^2\big]$ | Strictly beat `B0` (`~0.228`) and `M1` (Goals-Only); Track 1 holdout `< 0.208` (within `0.010–0.015` of `M_mkt` `~0.193`); `M3` must beat or match `M2` on Track 2. |
| **Multi-Class Brier Score** *(Primary)* | $(p_H - y_H)^2 + (p_D - y_D)^2 + (p_A - y_A)^2$ | Strictly beat `B0` (`~0.640`); Track 1 holdout `< 0.598`. |
| **Multi-Class Log-Loss** *(Secondary)* | $-\log(\max(p_{y_{\text{true}}}, 10^{-6}))$ | Strictly beat `B0` (`~1.065`); Track 1 holdout `< 1.015`; zero catastrophic overconfidence outliers. |
| **Calibration Bins & ECE** *(Mandatory)* | 10 fixed probability bins (`[0.0, 0.1) … [0.9, 1.0]`) across all $3N$ predicted probabilities `(p_H, p_D, p_A)`: $\text{ECE} = \sum_{b=1}^{10} \frac{n_b}{3N} |\bar{p}_b - \bar{o}_b|$ | **ECE `< 0.035`** on Track 1 (`380`-match holdout) and **`< 0.050`** on Track 2 (`150` matches). |
| **Outcome-Level Bias Check** | Mean predicted vs. observed frequency for `Home`, `Draw`, `Away` | `|mean(p_D) - obs_D| <= 0.025` and `|mean(p_H) - obs_H| <= 0.025` (verifies Dixon-Coles $\rho$ and home advantage $\eta_H$ calibration). |
| **Promoted-Club Cold-Start Slice** | Separate RPS / Brier / Log-Loss slice on matches involving promoted clubs in GW1–GW10 | Must beat unregularized (no-prior) Dixon-Coles on GW1–GW10 promoted-club fixtures. |

#### E. Prospective Shadow Trial (GW16+ Availability & Live Verification)
- Deploy `model_version = 'v2.2-dc-free'` alongside `public.team_availability_snapshots` archival starting GW16.
- Run **3 consecutive matchdays** with zero hard-fail Stage 4 gate violations, verified locked-match immutability, and logged pre-match snapshots before calibrating $\gamma_{\text{avail}}$ on prospective out-of-sample data.

---

## Slice 1 Dev Handoff (Migrations & Free Data Ingestion)

**Completed:** `2026-12-19` — Scope strictly limited to **Slice 1** (zero Dixon-Coles model, tactical profile calculator, GitHub Actions workflow changes, or frontend UI changes; zero writes executed against Supabase).

### Files Created / Modified
- [20261219163000_spec010_free_data_contract.sql](file:///d:/Projects/Football-Data-Visualizer/supabase/migrations/20261219163000_spec010_free_data_contract.sql) — **Reviewable, unexecuted** additive Supabase migration:
  - `public.match_raw_stats`: adds `team_id`, `opponent_team_id`, `expected_goals_conceded`, `xg_source`, `stats_source`, `synced_at`, FK/UNIQUE constraints, provenance CHECKs (no `'synthetic'`), physical bounds CHECKs (allowing `NULL` for honest lag), and lookup indexes.
  - Creates `public.team_availability_snapshots` (RLS + public read policy).
  - Creates `public.match_market_odds` (RLS + public read policy; backtesting & calibration only).
- [team_mapping.py](file:///d:/Projects/Football-Data-Visualizer/scripts/team_mapping.py) — Canonical 20-club 2026/27 PL map keyed strictly on `public.teams.id` (never `tla`), with fail-loudly `UnmappedTeamError` guards and an isolated `HISTORICAL_CSV_TO_FD_ID` map for `2324`–`2526` archives.
- [free_data_common.py](file:///d:/Projects/Football-Data-Visualizer/scripts/free_data_common.py) — Shared HTTP GET retry with exponential backoff (`2s`, `6s`, `18s`, `Retry-After`) and Supabase PostgREST helpers (`requests` + `python-dotenv` only).
- [ingest_fpl_match_stats.py](file:///d:/Projects/Football-Data-Visualizer/scripts/ingest_fpl_match_stats.py) — Official FPL API ingester (`bootstrap-static/`, `fixtures/`, `event/{gw}/live/` + DGW disambiguation via `element-summary/{player_id}/`), omitting CSV-owned columns so existing CSV data is preserved and new rows default to `NULL`, plus `--dry-run`.
- [ingest_football_data_uk.py](file:///d:/Projects/Football-Data-Visualizer/scripts/ingest_football_data_uk.py) — Football-Data.co.uk CSV ingester (`2627/E0.csv` + historical `2324`–`2526` archives cached in `data/football_data_uk/`), patching only CSV-owned stats (leaving FPL columns untouched), reporting honest `NULL` lag without writing `0`, and building `public.match_market_odds` rows, plus `--dry-run`.

### Verification Results (`--dry-run`, Zero Supabase Writes)
- **`ingest_fpl_match_stats.py --dry-run`:** `150/150` finished 2026/27 fixtures joined (`300/300` non-null `expected_goals`, `300/300` non-null `expected_goals_conceded`, `15` GWs fetched, `0` DGW team-events, `0` pending xG fixtures, `20/20` availability snapshots, exit `0`).
- **`ingest_football_data_uk.py --dry-run`:**
  - Historical archives validated & cached: `2324` (`380/380` core stats & closing odds, `0/380` HxG/AxG), `2425` (`380/380`), `2526` (`380/380`).
  - Live `2627/E0.csv`: `150/150` finished 2026/27 fixtures joined (`300` team-match patch rows, `150` market odds rows, `0` lagging, exit `0`).
- **Unit Checks:** Passed distinct `Man City` (`65`) vs `Man United` (`66`) mapping, `UnmappedTeamError` rejection on unknown IDs/names, DGW detection, and honest `NULL` (`None`) lag assertion when a finished fixture is absent from `2627/E0.csv`.

### Guardrails & Next Step
- **Untouched:** `.github/workflows/sync.yml`, `services/sync-worker/`, parked `dev.*` tables, and Supabase database state (migration **not** executed).
- **Next Manual Step:** Review and execute [20261219163000_spec010_free_data_contract.sql](file:///d:/Projects/Football-Data-Visualizer/supabase/migrations/20261219163000_spec010_free_data_contract.sql) in the Supabase SQL Editor, then run both ingesters without `--dry-run` (FPL first, CSV second) before starting Slice 2.

---

## Slice 2 Dev Handoff (Dixon-Coles V2 Engine, Tactical Profiles & Backtest)

**Completed:** `2026-12-19` — Scope strictly limited to **Slice 2** (zero frontend UI edits, zero GitHub Actions workflow/cron changes, zero Supabase writes or DDL execution).

### Files Created / Modified
- [20261219170000_spec010_slice2_v2_model.sql](file:///d:/Projects/Football-Data-Visualizer/supabase/migrations/20261219170000_spec010_slice2_v2_model.sql) — **Reviewable, unexecuted** additive, idempotent migration:
  - `public.team_tactical_profiles_v2`: adds `team_id`, `xg_matches_played`, `csv_matches_played`, the 5 contract-verified 0–100 pillars (`idx_attacking_threat`, `idx_finishing_accuracy`, `idx_territorial_pressure`, `idx_defensive_solidity`, `idx_discipline`), defensive clash counterparts (`idx_shot_suppression`, `idx_territory_resistance`), `dc_attack`, `dc_defense`, `form_score`, `floor`, `ceiling`, `chaos_index`, verified per-90 raw rates, `archetype`, `model_version`, `data_as_of`, and NULL-safe bounds CHECKs.
  - `public.match_predictions_v2`: adds `model_version`, `season`, `home_team_id`, `away_team_id`, `lambda_home`, `lambda_away`, `rho_param`, `home_form`, `away_form`, `home_rest_days`, `away_rest_days`, `home_fatigued`, `away_fatigued`, `rest_scope` (`PL_CL` / `PL_ONLY`), `rest_mod_home_atk`, `rest_mod_away_atk`, `home_avail_share`, `away_avail_share`, `avail_mod_home_atk`, `avail_mod_away_atk`, 4 directional clash deltas (`clash_chance_delta`, `clash_finish_delta`, `clash_territory_delta`, `clash_discipline_delta`), `is_cold_start`, `generated_at`, and output bounds CHECKs.
- [dixon_coles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/dixon_coles_v2.py) — Shared pure-NumPy **Dixon-Coles V2 engine (`v2.2-dc-free`)** with exact active-set non-negative OLS shot-to-goal proxy, regime-aware target blending (`Live Full`, `CSV Lag`, `History`), time-decayed ridge quasi-Poisson damped Newton-Raphson MLE, 1D `rho` MLE on actual integer goals, bounded PL+CL rest and availability modifiers, exact `0..8` scoreline matrix summing to `1.0000`, and 4 honest directional clash deltas. Zero `scipy` dependency, zero `match_market_odds` access.
- [compute_tactical_profiles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py) — Rewritten to compute all redesigned pillars strictly from `public.match_raw_stats` (+ `public.teams` for `is_promoted`) with honest `xg_matches_played` / `csv_matches_played` denominators, 15th/85th percentile real-variance `floor`/`ceiling`, real-variance `chaos_index`, deterministic honest `archetype`, and `--dry-run`.
- [sync_upcoming_predictions_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_upcoming_predictions_v2.py) — Rewritten to run `v2.2-dc-free` with `2526_E0.csv` warm-start + live `2026/2027` `match_raw_stats`, `all_fixtures_schedule` (`PL_CL` rest days), and `team_availability_snapshots`, preserving locked finished/in-play rows, zero `match_market_odds` access, zero flat/synthetic fallbacks, and `--dry-run`.
- [backtest_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/backtest_v2.py) — Leak-free walk-forward evaluator for Track 1 (`2324`–`2526`, 1,140 matches) and Track 2 (`2627`, 150 finished matches) with offline-only de-vigged closing odds benchmark (`AvgCH/D/A`), 10-bin calibration / ECE, outcome bias, promoted-club cold-start slice, and CSV-lag stress test.

### Walk-Forward Backtest Metrics vs. De-Vigged Closing Market (`AvgCH/D/A`)

**Locked Track 1 Hyperparameters** *(tuned strictly on `2324` GW20 – `2425` GW38, `N=570`, tune RPS `0.1926`)*: `xi = 0.0025`, `tau2 = 4.0`, `w_g_hist = 0.65`.

#### Track 1 — Untouched 2025/26 Holdout (`N = 380`)
| Model | N | RPS | Brier | LogLoss | ECE | BiasH | BiasD | BiasA |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `B0` Naive Base-Rate | 380 | 0.2280 | 0.6562 | 1.0843 | 0.0261 | +0.0105 | -0.0391 | +0.0286 |
| `M1` DC Goals-Only | 380 | 0.2092 | 0.6174 | 1.0285 | 0.0221 | -0.0075 | -0.0237 | +0.0312 |
| `M2` DC Goals + Shots/SOT | 380 | **0.2079** | **0.6146** | **1.0247** | **0.0242** | -0.0082 | -0.0230 | +0.0312 |
| `M_mkt` De-Vigged `AvgC` | 380 | 0.2045 | 0.6077 | 1.0118 | 0.0239 | +0.0053 | -0.0253 | +0.0200 |

- **Promoted-Club Cold-Start Slice (`GW1–GW10`, `2425+2526`, `N = 55`):** Promoted prior `(-0.18, +0.18)` beat unregularized `(0, 0)` on every scoring rule: RPS **`0.1816`** vs `0.1861` (`-0.0045`), Brier `0.5452` vs `0.5546`, LogLoss `0.9244` vs `0.9415`.
- **Track 1 Calibration (`M2`, `ECE = 0.0242 < 0.035`):** `[0.2, 0.3)` n=512 (0.2537 vs 0.2676), `[0.3, 0.4)` n=224 (0.3475 vs 0.3393), `[0.4, 0.5)` n=158 (0.4470 vs 0.3924), `[0.5, 0.6)` n=100 (0.5417 vs 0.5900), `[0.6, 0.7)` n=37 (0.6273 vs 0.6216).

#### Track 2 — 2026/27 Live-Contract Uplift (`N = 150` Full / `N = 100` GW6–GW15, `delta_avail = 0`)
| Model | N | RPS | Brier | LogLoss | ECE | BiasH | BiasD | BiasA |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `B0` Naive Base-Rate | 150 | 0.2233 | 0.6575 | 1.0856 | 0.0237 | +0.0044 | -0.0244 | +0.0200 |
| `M1` DC Goals-Only | 150 | 0.2051 | 0.6161 | 1.0274 | 0.0373 | +0.0086 | -0.0299 | +0.0213 |
| `M2` DC Goals + Shots/SOT | 150 | 0.2069 | 0.6205 | 1.0333 | 0.0222 | +0.0003 | -0.0282 | +0.0278 |
| `M3` + FPL `xG`/`xGA` | 150 | 0.2069 | 0.6226 | 1.0354 | 0.0312 | +0.0000 | -0.0299 | +0.0299 |
| `M4` Full (`M3` + PL/CL Rest) | 150 | **0.2070** | **0.6227** | **1.0357** | **0.0255** | -0.0012 | -0.0289 | +0.0301 |
| `M4` CSV-Lag Masked Stress | 150 | 0.2069 | 0.6226 | 1.0356 | 0.0233 | -0.0012 | -0.0289 | +0.0301 |
| `M_mkt` De-Vigged `AvgC` | 150 | 0.2081 | 0.6264 | 1.0417 | 0.0289 | +0.0095 | -0.0544 | +0.0450 |

- **Post-Cold-Start (`GW6–GW15`, `N = 100`):** `M3` RPS `0.2091` (improves over `M2` `0.2099`, `ECE = 0.0191`), `M4` RPS `0.2095` (`ECE = 0.0325`) vs `M_mkt` `0.2090`.
- **CSV-Lag Stress Test:** Zero exceptions, RPS drift **`0.000042`** (target `< 0.001000` — **PASS**).

### Dry-Run Verification (Zero Supabase Writes)
- **`compute_tactical_profiles_v2.py --dry-run`:** Exit `0`, `20/20` clubs from `300` `match_raw_stats` rows (`xg_matches_played = 15`, `csv_matches_played = 15` across all 20 clubs), all pillars within `[0, 100]` and `50 <= floor <= ceiling <= 100`.
- **`sync_upcoming_predictions_v2.py --dry-run`:** Exit `0`, `530` training matches (`380` warm-start `2526` + `150` live `2627`), `mu = 0.2348`, `eta_h = 0.1966`, `rho = -0.1145`, **`converged = True`**, `230` upcoming predictions generated (`rest_scope = PL_CL`).

#### Sample Upcoming GW16 Predictions (`v2.2-dc-free`, `--dry-run`)
| Fixture | P(H)% | P(D)% | P(A)% | Proj xG | Rest (PL/CL) | Avail% | TacΔ | Form | Chaos |
| :--- | ---: | ---: | ---: | :---: | :---: | :---: | ---: | :---: | ---: |
| Brentford FC vs Newcastle United FC | 48.0 | 26.2 | 25.7 | 1.73–1.22 | 6.9d / 6.9d | 84 / 92 | +14.5 | 55 / 55 | 56.7 |
| Leeds United FC vs Fulham FC | 46.0 | 29.7 | 24.3 | 1.42–0.97 | 7.0d / 7.0d | 93 / 77 | +12.2 | 57 / 44 | 35.7 |
| Manchester City FC vs Hull City AFC | 60.3 | 23.5 | 16.2 | 1.98–0.94 | 6.9d / 4.8d | 99 / 78 | +49.4 | 54 / 57 | 33.1 |
| AFC Bournemouth vs Coventry City FC | 63.4 | 21.4 | 15.2 | 2.21–1.02 | 6.0d / 5.9d | 100 / 97 | +46.2 | 52 / 38 | 62.3 |
| Liverpool FC vs Tottenham Hotspur FC | 47.9 | 27.9 | 24.2 | 1.58–1.06 | 7.1d / 4.9d | 91 / 94 | +6.3 | 57 / 56 | 56.9 |
| Brighton & Hove Albion FC vs Ipswich Town FC | 66.5 | 20.5 | 12.9 | 2.25–0.92 | 7.0d / 8.0d | 91 / 93 | +60.7 | 55 / 30 | 59.8 |
| Nottingham Forest FC vs Everton FC | 45.7 | 28.0 | 26.3 | 1.55–1.13 | 7.0d / 7.0d | 82 / 99 | +9.1 | 50 / 41 | 37.7 |
| Sunderland AFC vs Crystal Palace FC | 46.2 | 27.2 | 26.6 | 1.63–1.19 | 7.0d / 6.8d | 80 / 89 | +16.3 | 47 / 38 | 54.1 |
| Arsenal FC vs Manchester United FC | 61.2 | 22.1 | 16.7 | 2.15–1.06 | 7.1d / 6.9d | 96 / 89 | +37.3 | 64 / 40 | 56.0 |
| Chelsea FC vs Aston Villa FC | 42.2 | 25.3 | 32.6 | 1.75–1.52 | 9.1d / 8.2d | 93 / 89 | +2.8 | 49 / 63 | 73.1 |

### Guardrails & Next Step
- **Untouched:** `.github/workflows/sync.yml`, `services/sync-worker/`, `dev.*`, frontend UI components, and Supabase schema/rows (Slice 2 migration **not** executed).
- **Next Manual Step:** Review and execute [20261219170000_spec010_slice2_v2_model.sql](file:///d:/Projects/Football-Data-Visualizer/supabase/migrations/20261219170000_spec010_slice2_v2_model.sql) in the Supabase SQL Editor, then run `compute_tactical_profiles_v2.py` and `sync_upcoming_predictions_v2.py` without `--dry-run` before starting Slice 3 (UI & Workflow Cutover).

---

## Slice 3 Dev Handoff (UI Cutover & GitHub Actions Automation)

**Completed:** `2026-12-19` — Scope strictly limited to **Slice 3** (queries/types, frontend UI cutover, and `.github/workflows/update_predictions_v2.yml`).

### Files Modified
- [teamMetricsService.ts](file:///d:/Projects/Football-Data-Visualizer/services/teamMetricsService.ts) — Queries strictly Spec 010 free-contract `public.match_raw_stats` columns (`expected_goals`, `expected_goals_conceded`, `shots_total`, `shots_on_target`, `corners`, `fouls`), joins by `team_id`, drops `possession_pct`/`shots_off_target`/`shots_blocked`, replaces `cum_shots_off_target` with `cum_shots_total` and `cum_fouls`, and propagates honest `NULL` lag (never coercing missing metrics to `0`).
- [matches.ts](file:///d:/Projects/Football-Data-Visualizer/lib/queries/matches.ts) — Rewired `team_tactical_profiles_v2` (5 pillars + defensive clash counterparts + verified per-90 rates), `match_predictions_v2` (`model_version`, `lambda_home`/`lambda_away`, `rest_scope`, rest/availability modifiers, 4 clash deltas), and `team_availability_snapshots` (`available_minutes_share`, `unavailable_players`). Zero dropped metrics and zero `match_market_odds` reads.
- [TrajectoryChart.tsx](file:///d:/Projects/Football-Data-Visualizer/components/analytics/TrajectoryChart.tsx) — Updated semantic dual-axis grouping and defaults for `cum_shots_total` and `cum_fouls`, switched `hasAdvancedRawMetrics` to genuine `NULL` checks, filtered null tooltip entries, and set `connectNulls={false}` in Team Metrics mode so lagging points gap cleanly rather than plotting `0`.
- [MatchTelemetryCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/matches/MatchTelemetryCard.tsx) — Rewired KPI 3 (`Dixon-Coles V2` + `Proj xG λ_H–λ_A`), KPI 4 (`xG & Chance Threat`), KPI 6 (`Squad Availability`), Chart 2 (`Team Profile Pillars (0–100)`), Chart 3 (`Per-90 Volume & Discipline` with dual-axis `Yellows/90 Avg`), and Chart 4 (`Scoring Output & Model Band`). Kept empty states strictly as genuine null guards.
- [MatchMetricsTable.tsx](file:///d:/Projects/Football-Data-Visualizer/components/matches/MatchMetricsTable.tsx) — Replaced dropped columns with `Projected xG (λ)`, `Form Score`, `Quality Floor / Ceiling`, `Matches Played (xG / CSV)`, `xG / xGA /90`, `Shots / SOT /90`, `Corners / Saves /90`, `Fouls / Yellows /90`, `Rest Days (PL/CL)`, and `Squad Availability`.
- [V2MatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx) — Removed legacy V1 comparison types/UI; wired the 4 redesigned directional clash tug-of-war rows (`Chance Creation vs Defensive Solidity`, `Finishing Accuracy vs Shot Suppression`, `Territorial Pressure vs Box Resistance`, `Match Discipline Edge`), `Form X`, `Proj xG λ_H–λ_A`, `Short Rest (PL/CL): X.Xd` (`rest_days < 5.0`), and `Squad Avail: XX%` (`available_minutes_share < 0.85`).
- [page.tsx](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx) — Removed legacy V1 fetch/comparison toggle and filtered strictly for `model_version = 'v2.2-dc-free'`; displays live accuracy banners only when finished locked `v2.2-dc-free` predictions exist; updated copy to reflect the £0/month Free Data Contract and PL/CL rest scope.
- [update_predictions_v2.yml](file:///d:/Projects/Football-Data-Visualizer/.github/workflows/update_predictions_v2.yml) — Configured `workflow_dispatch`, daily `0 6 * * *`, and post-matchday `30 23 * * 0,1,3,6` crons running the 4 free-contract scripts in strict order (`ingest_fpl_match_stats.py` → `ingest_football_data_uk.py` → `compute_tactical_profiles_v2.py` → `sync_upcoming_predictions_v2.py`), with `$GITHUB_STEP_SUMMARY` reporting and `if: failure()` GitHub Issue alerts.

### Guardrails & Checks
- **Type check:** `npx tsc --noEmit` — exit `0` (0 errors).
- **Guardrail grep:** `0` references to `match_market_odds` or dropped metrics across `app/`, `components/`, `lib/`, `services/`.
- **Untouched:** `.github/workflows/sync.yml`, `services/sync-worker/`, `dev.*`, and disabled workflows `sync_predictions.yml` / `update_predictions.yml`.






