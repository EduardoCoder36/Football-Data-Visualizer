# Spec 021: Pre-Launch Pass 3 — Home Page Polish, Graph Expand Mode & Matches Upgrades

## Goal
Complete final pre-launch polish across three high-traffic destinations:
1. **Home Page (`/`):** Replace the decorative hero SVG and redundant standalone Cumulative Goals section with a crisp, high-signal front page featuring a **live Average Chance xG (`xG per Shot`) vs. Last Season** chart in the Hero Card, a deterministic **Featured "Big Game"** from the next upcoming gameweek (GW 17), a live **Predictions Accuracy Tracker CTA** (`/v2`), a 3-pick **FPL Recommendations Spotlight** with plain-English "Why" copy, a compact **SplitPitch XI Preview**, and a lightweight **Footer Discovery Strip**.
2. **Visualisations (`/visualizer`):** Add an **in-page Expand / Collapse** toggle (no fullscreen modal, backdrop dimming, or scroll/focus trap) that widens the chart container near full viewport width with extra vertical height while keeping all controls active, and verify `Season-to-Date` renders the full solid current-season line cleanly through the latest completed matchweek.
3. **Matches (`/matches`):** Auto-advance the default gameweek to the next upcoming matchweek (GW 17, resilient against postponed fixtures pinning an old week) and add a **`Post-Match | Pre-Match`** segmented toggle on completed fixtures so visitors can compare locked pre-match projections and pre-kickoff form against what actually happened.

> **Scope Guardrails:**
> - **No SQL / DDL migrations** — read-only queries against existing `public` and `dev` tables only.
> - **Zero official club crests** anywhere (custom SVG badges `<GenericTeamCrest />` and `<ClubKitSvg />` only, with canonical TLAs normalized via `resolveCanonicalTla()`).
> - **Zero technical jargon** on public copy (no `Dixon-Coles`, `DefCon`, `CBIT`, `CBIRT`, `xPts`, `BPS`, `EASE`, `relegated_replacements`, `lambda`, `rho`, `Softmax`, or `clash delta`). Plain-English **"Expected Goals (xG)"** and **"Average Chance xG (xG per Shot)"** ARE explicitly permitted.

---

## Live Data & Storage Audit (Verified Prior to Dev)

### 1. Hero Shot Quality Coverage (`2025/2026` vs. `2026/2027`)
- **`public.match_raw_stats` (`2026/2027`):** `320` rows / `160` finished fixtures (GW 1–16), 100% non-null `expected_goals` & `shots_total` → `489.96` xG, `4,447` shots → **`0.110` Avg Chance xG**, **`27.8` Shots/Match**.
- **`public.match_raw_stats` (`2025/2026`):** `0` rows.
- **`dev.match_raw_stats` (`2025/2026`):** `760` rows / `380` finished fixtures, 100% non-null `expected_goals` & `shots_total` (readable via anon key using `{ db: { schema: 'dev' } }`). Because `dev.match_raw_stats` stores Understat `fixture_id` and `team_name`/`opponent_name`/`is_home` rather than `team_id`, joining to `public.fixtures` (`2025/2026`) by canonical `(home_team, away_team)` club names matches **380 / 380 fixtures (0 unmatched)**.
- **Through GW 16 (160 matches each):** `2025/2026` = **`0.121` Avg Chance xG** & **`24.1` Shots/Match** (full 380-match season: `0.122` xG/shot, `25.1` shots/match) vs. `2026/2027` = **`0.110` Avg Chance xG** & **`27.8` Shots/Match** (`−0.011` xG/shot / `−8.8%` chance quality, `+3.7` shots/match).
- **Decision:** Full YoY coverage is live in Supabase — render the **Primary YoY Average Chance xG** chart (no fallback required).

### 2. Pre-Match vs. Post-Match Storage on `/matches`
- Neither `fixtures` nor `match_predictions_v2` stores persisted narrative prose columns (`pre_match_summary` / `post_match_summary`).
- **Post-Match insights** (`lib/matches/postMatchInsights.ts`) are computed live from `match_raw_stats` + `match_predictions_v2` + `fixtures`.
- **Pre-Match forecast snapshots** (`prob_home`, `prob_draw`, `prob_away`, `lambda_home`, `lambda_away`, `home_rest_days`, `away_rest_days`, `home_avail_share`, `away_avail_share`) are locked in `match_predictions_v2` (`model_version = 'v2.2-dc-free'`) for **GW 16+** (absent for GW 1–15).
- **Pre-kickoff trend charts** (`lastTenCumulative`, `lastFiveXg`, `venueSplit`) are computed strictly for finished fixtures with `kickoff < match.kickoff`.
- **Future pipeline note:** Pre-match narrative prose is *not* overwritten because none is stored in the database; if editorial pre-match commentary is desired in the future, add a dedicated `pre_match_summary` column (and optional `post_match_summary` column) to a future migration rather than writing in place. For Pass 3, wire the `Post-Match | Pre-Match` toggle using real locked forecast snapshots (GW 16+) and strictly pre-kickoff context/KPI totals (zero fabricated prose).

### 3. GW 17 Featured Big Game & Live Home Benchmarks
- **Standings rule (`min(home_rank + away_rank)`, tie-break `min(home_rank, away_rank)`, then earliest kickoff):**
  - Winner for GW 17: **Newcastle United (#8, 25 pts) vs. Manchester City (#2, 31 pts)** — combined rank `10` (`fixture_id: 560707`, kickoff `2026-12-26T20:00:00+00:00`).
  - Forecast (`v2.2-dc-free`): Projected xG `1.30 — 1.66`, probabilities `29%` Home / `27%` Draw / `45%` Away.
- **Predictions Accuracy (`/v2` parity):** `10` evaluated finished matches (GW 16) → **Top Picks `6/10` (`60%`)**, **Double Chance `8/10` (`80%`)**.
- **FPL Spotlight (top bucket pick):** On the Rise: **Haaland** (`MCI`), In Decline: **Virgil** (`LIV`), Long Shot: **Gyökeres** (`ARS`).
- **SplitPitch XI active week:** **GW 17** (`upcoming`, `3-5-2`, `£100.0m`, `bank: £0.0m`, `proj: 65.8 pts`, Captain `Haaland`, Vice-Captain `B.Fernandes`, `0` `In Decline` players).

---

## User Flow

### 1. Home Page (`/`)
- **A. Hero Card + Live Shot Quality Graph:** Left column displays the SplitPitch lockup, season badge (`Through MW 16`), plain-English intro, and primary CTAs (`/visualizer`, `/fpl-recommendations`). Right column renders a live Recharts `LineChart` of cumulative **Average Chance xG (`xG per Shot`)** for `2026/2027` vs. `2025/2026` on a focused/zoomed Y-axis (not `0–1.0`), paired with compact callout stats for **Average Chance xG** and **Shots per Match**, hover tooltips, and a 1-line dynamic takeaway.
- **B. Featured "Big Game" (GW 17):** Displays Newcastle United (`#8`) vs. Manchester City (`#2`) with custom SVG crests, league rank & points pills, projected Expected Goals (xG), Win/Draw/Away probability bar, side-by-side 5-match Form Cards (`W`/`D`/`L` badges + recent scoring/conceding and avg xG/xGA trend), and direct links to `/matches` and `/v2`.
- **C. Predictions Accuracy Tracker CTA:** Positioned directly alongside the Big Game on desktop (below on mobile), displaying exact live **Top Picks** (`60%`, `6/10`) and **Double Chance** (`80%`, `8/10`) stats with a prominent `Explore Match Predictions →` CTA to `/v2`.
- **D. FPL Recommendations Spotlight:** 3-column desktop (stacked mobile) row showing **1 On the Rise** (Buy), **1 In Decline** (Sell), and **1 Long Shot** (High-Risk Punt) with club crest, position/tier/price/ownership, next 3 fixture chips, a plain-English **"Why"** box, and a link to `/fpl-recommendations`.
- **E. SplitPitch XI Preview:** Compact autonomous £100m squad pitch card showing the active GW (`GW 17`), formation (`3-5-2`), Captain/Vice-Captain badges, running score vs. FPL Average once scored (projected points while upcoming), all 11 starters on a custom 2D pitch, and `Open Full Squad & Bench →` linking to `/fpl-recommendations`.
- **F. Footer Discovery Strip & Feedback Banner:** Lightweight 3-link discovery strip for **Visualisations & Comparisons** (`/visualizer`), **Matches** (`/matches`), and **SplitPitch Manager — Coming Soon** (`/manager`), plus the existing `hello@splitpitch.co.uk` welcome strip and footer.

### 2. Visualisations (`/visualizer`) — In-Page Expand / Collapse Mode
- Desktop (`lg+`) chart toolbar includes an **Expand** button (icon + label) that toggles to **Collapse**.
- Expanding widens the chart card in-page out of the `max-w-7xl` column to near full viewport width with increased chart height (`460–600px`), keeping normal page scroll, the sticky header, and all controls (`Team Comparison / Team Metrics`, `Rolling 8 / Season-to-Date / Full Season`, `Points / Goals Scored / Goals Conceded`, `Side-by-Side | Combined`) active — **no modal overlay, dimming, or focus trap**.
- Hidden cleanly on narrow mobile screens (`< lg`).
- `Season-to-Date` slices data arrays cleanly up to the latest completed matchweek and disables line re-draw clipping on expand/collapse transitions so the solid current-season line renders end-to-end through GW 16.

### 3. Matches (`/matches`) — Auto-Advance Default GW & Post/Pre-Match Toggle
- Default GW resolves dynamically to the earliest live or future-dated scheduled gameweek (`GW 17`), protecting against an old postponed fixture pinning the page to a previous week. Past gameweeks (`GW 16`) remain one click away in the GW scroller.
- Expanded completed fixtures (`status === 'FINISHED'`) render a clean segmented toggle defaulting to **`Post-Match`**:
  - **`Post-Match`**: Existing `<PostMatchCard />` full-time stats, insights, and visuals.
  - **`Pre-Match`**: `<PreMatchForecastSnapshot />` (comparing locked pre-match projected xG and Win/Draw/Away probabilities against the actual result on GW 16+, or an honest historical note on GW 1–15) followed by `<PreMatchCard isHistoricalPreMatch />` showing strictly pre-kickoff KPIs, rest days, squad availability, form curves, and venue splits.

---

## Technical Notes
- **New Server Queries:**
  - `lib/queries/leagueShotQuality.ts`: Queries `public.match_raw_stats` (`2026/2027`) + `dev.match_raw_stats` (`2025/2026`) joined to `public.fixtures` via canonical club names (`cache: 'no-store'`). Computes cumulative `avgChanceXg` & `shotsPerMatch` curves plus zoomed Y-axis domain.
  - `lib/queries/homeOverview.ts`: Aggregates standings, GW 17 Featured Big Game + 5-match Form Cards, live Predictions Accuracy (`/v2` parity), top 3 FPL Spotlight Picks, and SplitPitch XI preview.
- **Updated Queries:**
  - `lib/queries/matches.ts`: Adds `cache: 'no-store'`, normalizes `team.tla` via `resolveCanonicalTla()`, exports shared `resolveDefaultMatchday()`, and computes `preKickoffTotals` strictly `< kickoffMs`.
- **New Home Components:**
  - `components/home/HeroShotQualityChart.tsx`
  - `components/home/HomeBigGameCard.tsx`
  - `components/home/HomePredictionsTrackerCard.tsx`
  - `components/home/HomeFplSpotlightSection.tsx`
  - `components/home/HomeSplitPitchXiPreview.tsx`
- **Updated Home & Visualizer & Matches Components:**
  - `components/brand/SplitPitchHeroCard.tsx`, `app/page.tsx`
  - `app/visualizer/page.tsx`, `components/analytics/TrajectoryChart.tsx`
  - `components/matches/PreMatchForecastSnapshot.tsx` (new), `components/matches/PreMatchCard.tsx`, `components/matches/MatchesExplorerClient.tsx`
- **Unused Legacy Home Sections:** `components/home/LeagueGoalsChartSection.tsx`, `lib/queries/leagueGoals.ts`, and `components/home/FeaturedMatchSection.tsx` are no longer rendered on `/` (left in repo untouched to keep the diff scoped cleanly).

---

## Acceptance Criteria (Gherkin)

```gherkin
Feature: Pre-Launch Pass 3 — Home Page Polish, Graph Expand Mode & Matches Upgrades

  Scenario: Home hero renders live Average Chance xG vs last season
    Given a user visits "/" in Light Mode or Dark Mode
    Then the Hero Card displays a live Recharts line chart comparing 2026/27 vs 2025/26 Average Chance xG (xG per Shot)
    And the Y-axis is zoomed around the active data range (not 0 to 1.0) so the gap is clearly visible
    And compact callouts show Average Chance xG (0.110 vs 0.121) and Shots per Match (27.8 vs 24.1)
    And hovering over a matchweek displays an interactive tooltip with exact figures
    And the redundant standalone Cumulative Goals section is absent

  Scenario: Home page displays GW 17 Big Game, live Predictions Accuracy, 3 FPL Picks, SplitPitch XI & Discovery Strip
    Given a user visits "/"
    Then the Featured Big Game is Newcastle United (#8) vs Manchester City (#2) based on lowest combined league position
    And both clubs show custom SVG crests, league position pills, Form Cards, and projected xG with win/draw/away probabilities
    And the Predictions Tracker card displays exact live Top Picks (60%, 6/10) and Double Chance (80%, 8/10) figures linking to /v2
    And 3 FPL Spotlight cards show 1 On the Rise, 1 In Decline, and 1 Long Shot with plain-English "Why" copy
    And the SplitPitch XI preview shows the GW 17 3-5-2 starting XI with Captain/Vice-Captain and an "Open Full Squad & Bench →" link
    And a compact discovery strip links to /visualizer, /matches, and /manager

  Scenario: Visualizer supports in-page Expand and Collapse with complete Season-to-Date curves
    Given a desktop user (1440x900) visits "/visualizer"
    When the user clicks "Expand"
    Then the chart container widens near full viewport width in-page with no modal overlay, backdrop dimming, or scroll lock
    And all chart controls remain usable and the button label changes to "Collapse"
    And Season-to-Date plots a full solid current-season line through the latest completed matchweek in both Side-by-Side and Combined views
    When the user clicks "Collapse"
    Then the chart cleanly returns to its default max-width container
    And on mobile (390x844) the Expand toggle is hidden with zero horizontal overflow

  Scenario: Matches defaults to GW 17 and completed matches toggle Post-Match vs Pre-Match
    Given GW 16 is complete and GW 17 is upcoming
    When a user visits "/matches"
    Then GW 17 is selected by default
    When the user selects GW 16 and expands a finished fixture
    Then "Post-Match" is selected by default showing full-time stats and insights
    When the user clicks "Pre-Match"
    Then the locked pre-match forecast snapshot (projected xG & win/draw/away probabilities vs actual result) and pre-kickoff context charts render cleanly

  Scenario: Quality, jargon, crest, and responsive verification
    Given SSR HTML and rendered DOM are checked on "/", "/visualizer", "/matches", "/v2", "/fpl-recommendations", and "/manager"
    Then all routes return HTTP 200 with zero NaN/undefined, zero official crest URLs, zero "Player Stats" links on "/", and zero banned jargon
    And Light (1440x900), Dark (1440x900), and Mobile (390x844) layouts pass with zero clipping or horizontal overflow
    And "npx tsc --noEmit" and "npm run build" exit with code 0
```
