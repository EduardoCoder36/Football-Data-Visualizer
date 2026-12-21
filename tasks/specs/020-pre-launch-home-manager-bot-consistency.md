# Spec 020: Pre-Launch Pass 2 — Home Refresh, Live Goals Chart, Manager Teaser, Bot Consistency & Mobile Team Strip

## Goal
Complete SplitPitch's final pre-launch polish across four coordinated areas:
1. Enforce strict **SplitPitch XI** bot consistency so players flagged **In Decline** can never be drafted or transferred in, and are proactively prioritized for transfer out on Free Transfers (GW 18+), with a clean pre-deadline **GW 17** rebuild synced identically to `public` and `dev`.
2. Refresh the **Home page (`/`)** by removing stale `Player Stats` links/roadmap clutter, adding a **live interactive Premier League Cumulative Goals & Expected Goals (xG)** chart backed by real Supabase match data, and showcasing all 5 current SplitPitch product destinations.
3. Introduce a lightweight **`Manager — Coming Soon` teaser (`/manager`)** and compact **`Manager` + `Soon`** pill badge in desktop and mobile navigation.
4. Convert the **`/visualizer` mobile club selector** (`< lg`) into a compact **2-row horizontal scrollable strip** with smooth edge fades and zero page-level horizontal overflow while preserving the desktop `2 × 10` grid.

> **Scope Guardrails:**
> - **No SQL / DDL migrations** — reuse existing `public` and `dev` tables (`fixtures`, `match_raw_stats`, `fpl_recommendations`, `fpl_model_team_*`).
> - **Zero official club crests** anywhere (custom SVG badges / kits only).
> - **Zero technical jargon** on public pages (no `Dixon-Coles`, `DefCon`, `CBIT`, `CBIRT`, `xPts`, `BPS`, `EASE`, `relegated_replacements`, `Softmax`, `clash deltas`). Plain-English **"Expected Goals (xG)"** IS explicitly permitted on the Home page cumulative goals chart.

---

## User Flow

### 1. SplitPitch XI Bot Consistency (`In Decline` Rule)
- On launch (and any pre-deadline `--rebuild-upcoming` run for an `upcoming` GW), `scripts/sync_fpl_model_team.py` reads active `fpl_recommendations` where `category = 'decline'` and **forbids drafting** any flagged player.
- From GW 18+ onward, weekly transfer planning **forbids buying** any `In Decline` player and lowers the Free Transfer hurdle (`+1.5` 5-GW projected points vs `+4.0` neutral hold) so owned `In Decline` players are proactively moved on behind injury priorities (with a disciplined `+6.5` hurdle for `-4` hits).
- Pre-deadline GW 17 (`status = 'upcoming'`) is cleanly rebuilt with zero orphaned picks, validated for full 2026/27 FPL legality (`£100.0m`, `2/5/5/3`, `<= 3/club`, valid XI/C/VC, `0` `In Decline` players), and synced identically to both `public` and `dev` schemas.
- `/admin` (`FplModelSection.tsx`) documents the `In Decline` exclusion, `--rebuild-upcoming` safety rule, and GW 18+ proactive transfer-out priority.

### 2. Home Page Refresh (`/`) & Live League Cumulative Goals Chart
- Visiting `/` renders the updated SplitPitch Hero Card (no fake static `+6 pts vs baseline` badge, no `player stats` copy) over the global `<StadiumBackdrop />`.
- Directly below the Hero Card, visitors interact with the **Premier League Cumulative Goals** Recharts line chart powered by real Supabase data (`fixtures` for `2026/2027` & `2025/2026` plus `match_raw_stats` for `2026/2027` xG):
  - **4-KPI Headline Strip:** Total Goals (`2026/27`), Pace vs. Last Season (`+X / -X`), Goals per Match, and vs. Expected Goals.
  - **Comparison Pill Toggle:** `vs Last Season` (default) | `vs Expected Goals (xG)`.
  - **Graceful Partial Data Handling:** Null-safe curves without `NaN` or flatlines; clear coverage label if xG is unavailable for any finished match.
  - **Right-Edge Breathing Room:** X-axis extends to `latestGw + 1` with explicit margin/padding so the final plotted point never clips.
- Below the chart, **Explore SplitPitch** presents 5 crisp, plain-English showcase cards:
  1. Visualisations & Comparisons (`/visualizer`)
  2. Match Predictions (`/v2`)
  3. FPL Hub & SplitPitch XI (`/fpl-recommendations`)
  4. Matches & Post-Match Insights (`/matches`)
  5. SplitPitch Manager — Coming Soon (`/manager`, styled with an unmistakable *"Coming Soon"* badge)
- Stale `Player Stats` card/CTA and outdated Roadmap cards (`FPL Recommendations`, `Manage Your Club`, etc.) are completely removed.

### 3. `Manager — Coming Soon` Teaser (`/manager` + Navigation)
- Desktop and mobile headers display **`Manager`** paired with a compact **`Soon`** pill badge without wrapping or cramping.
- `/manager` matches SplitPitch's Light/Dark Hero Card + `<StadiumBackdrop />` aesthetic with a custom 2D tactical pitch SVG mockup, 4 plain-English feature preview cards (*Fictional Squads*, *Live Weekend 2D Matchday Simulation*, *Open Transfer Market*, *Smart Assistant Manager Rules*), and an early-access note for founding testers (no broken forms, no new DB tables).

### 4. Visualisations Mobile Club Selector (`TeamSelectorBar.tsx`)
- **Desktop (`lg`+):** Preserves the exact non-scrolling `2 × 10` club grid.
- **Mobile / Small Screens (`< lg` / `390×844`):** Displays all 20 clubs in a compact **2-row horizontal scrollable strip** (`grid-rows-2 grid-flow-col`) inside an `overflow-x-auto` container with `.sp-thin-scrollbar`, scroll-driven fade hints (`.sp-scroll-fade-x`), and a `"Swipe for all 20 clubs →"` cue.
- Zero page-level horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`), unique canonical TLAs, custom SVG badges, and comfortable tap targets.

---

## Technical Notes
- **Bot Consistency (`scripts/sync_fpl_model_team.py`):**
  - Bump `MODEL_VERSION = "splitpitch-xi-v1.1-2627"`.
  - Add `FT_DECLINE_GAIN_THRESHOLD = 1.5` and `HIT_DECLINE_GAIN_THRESHOLD = 6.5`.
  - Fetch `fpl_recommendations` from `public`, build `decline_ids`, attach `is_in_decline` to player pool dicts and departed placeholders.
  - Exclude `is_in_decline` from `build_inaugural_squad` and transfer-in candidates in `plan_next_gw_from_previous`.
  - Prioritize healthy `is_in_decline` outs ahead of neutral holds on Free Transfers (`priority_rank = 1`, injuries `2`, neutral `0`).
  - Add `--rebuild-upcoming` flag gated strictly to `status == 'upcoming'` and pre-kickoff GWs, deleting prior `(season, gw)` picks & transfers before upserting in both `public` and `dev` schemas.
  - Enforce zero `In Decline` overlap inside `validate_squad_legality` for launch squads.
- **Home Goals Query & Chart:**
  - `lib/queries/leagueGoals.ts`: Server-side Supabase query (`cache: 'no-store'`) computing cumulative goals by matchweek (`1..latestGw`) for `currentSeason` and `previousSeason`, plus null-safe cumulative `expected_goals` for `currentSeason`.
  - `components/home/LeagueGoalsChartSection.tsx`: Client Recharts `LineChart` with theme-aware tokens, 4-KPI strip, `vs Last Season` | `vs Expected Goals (xG)` pill toggle, right-edge X-axis buffer, and interactive hover tooltips.
- **Home Refresh & Manager Teaser:**
  - `app/page.tsx`, `components/brand/SplitPitchHeroCard.tsx`, `app/layout.tsx`: Remove `Player Stats` references & stale metrics, wire live goals chart + `latestGw`, and display the 5-card Explore SplitPitch grid.
  - `components/layout/SiteHeader.tsx`, `app/manager/page.tsx`: Add `Manager` + `Soon` nav item and `/manager` teaser route.
- **Mobile Club Selector & Scroll Fade:**
  - `styles/globals.css`: Register `@property --sp-fade-start` / `--sp-fade-end` and mobile-scoped `.sp-scroll-fade-x` scroll-driven inline mask utility.
  - `components/analytics/TeamSelectorBar.tsx`: Mobile 2-row horizontal scroll strip (`< lg`) with desktop `2 × 10` grid (`lg+`) intact.
- **Admin Documentation:**
  - `components/admin/FplModelSection.tsx`: Document `In Decline` hard exclusion, `--rebuild-upcoming`, and GW 18+ proactive sell thresholds.

---

## Acceptance Criteria (Gherkin)

```gherkin
Feature: Pre-Launch Pass 2 — Home Refresh, Live Goals Chart, Manager Teaser, Bot Consistency & Mobile Team Strip

  Scenario: SplitPitch XI excludes In Decline players and maintains dual-schema parity
    Given active fpl_recommendations contain players flagged "decline" (including Barnes)
    When the bot runs with "--season 2026/2027 --rebuild-upcoming" before GW 17 kickoff
    Then public and dev schemas store identical GW 17 rows in fpl_model_team_weeks, fpl_model_team_picks, and fpl_model_team_transfers
    And the GW 17 squad contains exactly 15 legal picks (2 GK, 5 DEF, 5 MID, 3 FWD, <= £100.0m, <= 3/club, valid XI/C/VC)
    And zero players in the 15-man squad overlap with "In Decline" recommendations (Barnes is absent)
    And future locked or scored gameweeks are never mutated

  Scenario: Home page showcases live Cumulative Goals and Expected Goals (xG)
    Given a user visits "/" in Light Mode or Dark Mode
    Then the Hero Card and live Premier League Cumulative Goals chart render real Supabase curves for this season vs last season
    And toggling to "vs Expected Goals (xG)" switches the comparison line cleanly with zero NaN or broken curves
    And hovering over a matchweek displays an interactive tooltip with exact totals
    And the final matchweek point has breathing room and never clips against the right edge
    And "Player Stats" does not appear anywhere on the Home page
    And all 5 Explore SplitPitch cards link to /visualizer, /v2, /fpl-recommendations, /matches, and /manager (with Coming Soon badge)

  Scenario: Manager teaser route and navigation badge render cleanly
    Given a user views desktop (1440x900) or mobile (390x844) navigation
    Then "Manager" appears with a compact "Soon" pill badge without wrapping or cramping
    When the user navigates to "/manager"
    Then the page returns HTTP 200 and renders the Hero Card, 4 feature preview cards, and early-access note in Light and Dark modes

  Scenario: Visualizer club selector is a 2-row horizontal scrollable strip on mobile and 2x10 on desktop
    Given a user views "/visualizer" at 390x844
    Then the 20 club badges render in exactly 2 horizontal rows inside a scrollable container
    And the selector scrolls horizontally within its container with zero page-level horizontal overflow (scrollWidth <= innerWidth)
    When the user views "/visualizer" at 1440x900
    Then the club selector renders as a non-scrolling 2 x 10 grid

  Scenario: Zero jargon, zero official crests, and clean production build
    Given SSR HTML is checked for "/", "/manager", "/visualizer", "/matches", "/v2", and "/fpl-recommendations"
    Then every route returns HTTP 200 with zero "NaN"/"undefined" values
    And zero official club crest URLs or banned technical jargon appear on public pages
    And "npx tsc --noEmit" and "npm run build" exit with code 0
```
