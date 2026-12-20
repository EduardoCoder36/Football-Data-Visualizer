# 014 — Matches Page Redesign

## Goal

Redesign and declutter `/matches` into a fan-friendly **Match Insights** experience that cleanly separates **Post-Match** recaps (strictly what happened in finished fixtures) from **Pre-Match** breakdowns (4 focused Recharts visualizations, 6 scaffolded KPI placeholder cards, and a tightened 11-row colour-coded comparison table), while unifying the matchweek pill scroller with `/v2`.

> **Scope constraint:** Read-only frontend refactor only. Zero changes to Supabase schema, SQL migrations, Python scripts, `.github/workflows/`, `services/sync-worker/`, or `dev.*`.

## User Flow

1. **Page Header & Copy**
   - User navigates to `/matches` and sees clean, fan-friendly **"Match Insights"** header copy matching `/v2`'s tone (replacing the technical badge/subtitle about telemetry cards, tactical pillar clashes, pressing rates, and FM ratings).
2. **Matchweek Selector (Parity with `/v2`)**
   - User browses GW 1–38 in a horizontal pill scroller with hidden native scrollbars and accessible smooth-scrolling left/right chevron buttons (`disabled` at scroll edges, full Light & Dark mode support).
   - Initial mount auto-centers the active/default matchweek pill; clicking any pill updates the visible fixture list and collapses expanded rows.
   - User can still jump directly to the active round or toggle Expand All / Collapse All.
3. **Fixture List & Status-Aware Card Expansion**
   - Expanding a fixture accordion renders a card tailored to `match.status`:
     - **`FINISHED` → Post-Match Card:** Focused strictly on *what happened in that match*. Shows final scoreline, half-time score (when present), match xG, and verified per-match stats from `public.match_raw_stats` (`shots_total`, `shots_on_target`, `goalkeeper_saves`, `corners`, `fouls`, `yellow_cards`, `red_cards`). No pre-match forecasts, win probabilities, tactical pillars, or comparison table clutter.
       - *Graceful fallback:* If a finished fixture's `match_raw_stats` rows are not populated yet (or partially populated, e.g. xG present from FPL but CSV shots/corners lagging), render available stats and show an honest neutral empty-state note (`"Detailed match stats are not available yet for this fixture."` / `"—"` per missing stat). Never fabricate zeros.
     - **`SCHEDULED` (and other upcoming statuses) → Pre-Match Card:** Renders the 4-chart Pre-Match grid, 6 KPI placeholder cards, and the tightened 11-row colour-coded comparison table.
     - **`IN_PLAY` / `PAUSED` / `LIVE`:** Show the **live scoreline banner** (plus `HT` score if available) at the top with a live status pill, alongside the Pre-Match context (4 graphs + 6 KPI placeholders + 11-row comparison table) labelled clearly as pre-match context so in-progress games aren't misread as finished recaps or purely upcoming fixtures.
     - **`POSTPONED` / `CANCELLED`:** Show a prominent neutral status banner (`Postponed` / `Cancelled`) in the header and render the Pre-Match context cards/table as reference with a concise note that the fixture date is postponed/cancelled (no final match recap stats).
4. **Pre-Match 4-Chart Grid (2×2 on desktop, stacked on mobile)**
   - **Graph 1 — Attack:** Both teams' **Goals Scored vs. xG** (bar comparison).
   - **Graph 2 — Defence:** Both teams' **Goals Conceded vs. xGA** (bar comparison).
   - **Graph 3 — Last 5 Momentum:** Last 5 Premier League games **xG vs. xGA** trend for both teams strictly **prior to kickoff** (`kickoff < match.kickoff`, `status === 'FINISHED'`, `season === currentSeason`). Uses honest empty/partial states if fewer than 5 finished games or xG rows exist.
   - **Graph 4 — Home vs. Away Split:** Home team's **Home** performance vs. Away team's **Away** performance (PPG and xG / xGA per 90 computed strictly from `fixtures` and `match_raw_stats` for `currentSeason`).
5. **Pre-Match 6 KPI Cards (Placeholders)**
   - Render 6 clean, evenly proportioned placeholder insight cards in a responsive grid (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`) matching SplitPitch's Light & Dark surfaces.
   - Each card uses honest placeholder state (e.g., `"Insight Pending"` / `"—"` / subtle muted label) with **zero fake or misleading numbers**, scaffolded for future match-insight verdicts.
6. **Pre-Match Comparison Table (Exact 11-Row Order & Colour Coding)**
   - Remove all legacy rows (`Pace Delta vs Baseline`, `Prior-Season Fixture Score`, `Projected xG (λ)`, `Form Score`, `Quality Floor / Ceiling`, `Matches Played`, `Saves /90`, `Yellows /90`, combined pipe-delimited rows).
   - Render **only** these 11 rows in this exact order:

| # | Row Label | Source Field(s) | Colouring Rule |
|---:|---|---|---|
| 1 | **Season Points** | `trajectoryAtMatchday.cumulative_points` (or prior-to-matchday total from `fixtures`) | Higher = green, lower = red, tie = amber |
| 2 | **Goals Scored** | `trajectoryAtMatchday.cumulative_goals_for` (or `goals_p90` — see open note) | Higher = green, lower = red, tie = amber |
| 3 | **xG** | Season total from `match_raw_stats.expected_goals` (or `xg_p90 * xg_matches_played`) | Higher = green, lower = red, tie = amber |
| 4 | **Goals Conceded** | `trajectoryAtMatchday.cumulative_goals_against` | **Inverted:** Lower = green, higher = red, tie = amber |
| 5 | **xGA** | Season total from `match_raw_stats.expected_goals_conceded` (or `xga_p90 * xg_matches_played`) | **Inverted:** Lower = green, higher = red, tie = amber |
| 6 | **Tactical Archetype** | `team_tactical_profiles_v2.archetype` | **Neutral** (no green/red/amber status colouring) |
| 7 | **Corners per 90** | `team_tactical_profiles_v2.corners_p90` | Higher = green, lower = red, tie = amber |
| 8 | **Fouls per 90** | `team_tactical_profiles_v2.fouls_p90` | **Inverted:** Lower = green, higher = red, tie = amber |
| 9 | **Rest Days** | `match_predictions_v2.home_rest_days` / `away_rest_days` (with `rest_scope` label) | Higher = green, lower = red, tie = amber |
| 10 | **Squad Availability** | `team_availability_snapshots.available_minutes_share` (with `unavailable_players` count) | Higher = green, lower = red, tie = amber |
| 11 | **Win Probability** | `match_predictions_v2.prob_home` / `prob_away` (closing summary row at bottom; draw shown neutrally in subtitle/badge if desired) | Higher = green, lower = red, tie = amber |

   - If either side is missing (`null` / `—`), **do not** apply green/red/amber comparison colouring to that row—render neutral styling.

## Technical Notes

### Verified Files & Components Inspected
- `app/matches/page.tsx` — Server Component rendering page header + `MatchesExplorerClient`.
- `components/matches/MatchesExplorerClient.tsx` — Horizontal GW scroller (currently uses `scrollbar-thin`, no chevron buttons) + fixture accordion list expanding `MatchTelemetryCard` + `MatchMetricsTable`.
- `components/matches/MatchTelemetryCard.tsx` — Legacy 6-KPI + 4-chart card (also imported by `components/home/FeaturedMatchSection.tsx`).
- `components/matches/MatchMetricsTable.tsx` — Legacy 16-row comparison table without colour coding.
- `app/v2/page.tsx` (lines 542–659) — Reference matchweek pill scroller using hidden native scrollbar (`[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`), `handleScrollBy`, `canScrollLeft`/`canScrollRight`, `Resize`/`scroll` listener, accessible chevron buttons (`aria-label="Scroll matchweeks left"` / `"Scroll matchweeks right"`), and disabled edge opacity.
- `lib/queries/matches.ts` — Currently queries `fixtures`, `teams`, `team_trajectories`, `team_tactical_profiles_v2`, `match_predictions_v2`, and `team_availability_snapshots`. Does **not** currently query `match_raw_stats`.
- `components/home/FeaturedMatchSection.tsx` — Consumes `MatchTelemetryCard` directly; update or keep compatible with a non-breaking export/wrapper when implementing `/dev`.

### Verified Database Schema & Free-Data Contract Coverage
Verified directly against `supabase/migrations/20261219163000_spec010_free_data_contract.sql`, `supabase/migrations/20261219170000_spec010_slice2_v2_model.sql`, `scripts/ingest_football_data_uk.py`, and `scripts/ingest_fpl_match_stats.py`:

- **`public.fixtures`** (`types/database.ts`):
  - `id`, `season`, `matchday`, `home_team_id`, `away_team_id`, `home_score`, `away_score`, `half_time_home_score`, `half_time_away_score`, `status` (`'SCHEDULED' | 'LIVE' | 'IN_PLAY' | 'PAUSED' | 'FINISHED' | 'POSTPONED' | 'CANCELLED'`), `kickoff`.
- **`public.match_raw_stats`** (per-team-per-fixture rows, unique on `(fixture_id, team_id)`):
  - **Active & populated free-contract columns:**
    - `fixture_id`, `team_id`, `opponent_team_id`, `season`, `match_date`
    - `expected_goals`, `expected_goals_conceded`, `xg_source` (`'fpl_api' | 'fpl_element_summary'`)
    - `shots_total`, `shots_on_target`, `goalkeeper_saves`, `corners`, `fouls`, `yellow_cards`, `red_cards`, `stats_source` (`'football_data_uk_csv'`)
  - **Retired API-Football columns (MUST remain `NULL` — DO NOT render):**
    - `possession_pct`, `shots_off_target`, `shots_blocked`, `shots_inside_box`, `shots_outside_box`, `passes_total`, `passes_accurate`, `pass_accuracy_pct`, `offsides`
  - **Post-Match Card decision:** Omit Possession and all retired columns entirely so the UI never displays perpetual empty/fake bars. Show only verified free-contract stats (`expected_goals`, `shots_total`, `shots_on_target`, `goalkeeper_saves`, `corners`, `fouls`, `yellow_cards`, `red_cards`) alongside `fixtures` scores.
- **`public.team_tactical_profiles_v2`**:
  - `archetype`, `xg_p90`, `xga_p90`, `goals_p90`, `goals_against_p90`, `xg_matches_played`, `csv_matches_played`, `shots_p90`, `sot_p90`, `corners_p90`, `fouls_p90`, `yellows_p90`, `reds_p90`, `saves_p90`.
- **`public.match_predictions_v2`**:
  - `prob_home`, `prob_draw`, `prob_away`, `home_rest_days`, `away_rest_days`, `home_fatigued`, `away_fatigued`, `rest_scope` (`'PL_CL' | 'PL_ONLY'`), `home_avail_share`, `away_avail_share`, `model_version`.
- **`public.team_availability_snapshots`**:
  - `team_id`, `fpl_event`, `squad_total_players`, `available_players`, `doubtful_players`, `unavailable_players`, `available_minutes_share`, `synced_at`.

### Planned Data & Component Architecture (for `/dev`)
- **Shared Scroller Component:** Extract `components/matches/MatchweekScroller.tsx` (or `components/ui/MatchweekScroller.tsx`) matching `app/v2/page.tsx`'s exact scroller behavior and styling so `/matches` shares parity with `/v2` (optional follow-up to reuse inside `app/v2/page.tsx` without duplicating code).
- **Additive Query in `lib/queries/matches.ts`:**
  - Add a read-only query to `public.match_raw_stats` scoped to `season = currentSeason`, selecting only the active free-contract columns (`fixture_id, team_id, opponent_team_id, season, match_date, expected_goals, expected_goals_conceded, shots_total, shots_on_target, goalkeeper_saves, corners, fouls, yellow_cards, red_cards`).
  - Attach `rawStats: MatchRawStatsSummary | null` to `home` and `away` on `MatchTelemetryData` for Post-Match cards.
  - Derive strictly-prior (`kickoff < match.kickoff`, `FINISHED`) **Last 5 xG vs. xGA** series (`lastFiveXg`) for both teams.
  - Derive **Home vs. Away Split** metrics (`homeSplit`, `awaySplit`: games played, PPG, goals/90, xG/90, xGA/90 computed strictly from `currentSeason` finished `fixtures` + `match_raw_stats`, prior to kickoff).
- **Card Split:**
  - `components/matches/PostMatchCard.tsx` — Dedicated finished-match recap card (scoreline, HT, xG, verified match stats comparison bars/rows, honest empty/partial fallback).
  - `components/matches/PreMatchCard.tsx` — Dedicated pre-match card (header, 6 KPI placeholder cards, 4-chart Recharts 2×2 grid, live/postponed banner support).
  - `components/matches/MatchMetricsTable.tsx` — Tightened 11-row colour-coded comparison table (green/red/amber WCAG-compliant Light & Dark classes; neutral for `Tactical Archetype` and missing values).
  - `components/matches/MatchesExplorerClient.tsx` — Uses `MatchweekScroller` and routes expanded fixtures to `PostMatchCard` (when `status === 'FINISHED'`) or `PreMatchCard` + `MatchMetricsTable` (all other statuses).
  - Keep `components/home/FeaturedMatchSection.tsx` compiling and rendering cleanly (either adopting the new card split via a thin wrapper or preserving `MatchTelemetryCard` exports).

### Confirmed Decisions
1. **Home page (`components/home/FeaturedMatchSection.tsx`):** Keep on `MatchTelemetryCard` as-is (untouched and regression-free). Scope the new `PostMatchCard` / `PreMatchCard` split strictly to `/matches`.
2. **Units (Graphs 1–2 & Comparison Table rows 2–5):** Use **season totals** for Goals Scored, xG, Goals Conceded, and xGA.

### Guardrails
- Strictly follow `.agent/rules/splitpitch.md` (strict TypeScript, Recharts, Tailwind CSS, modular structure).
- Zero changes to Supabase schema, Python scripts, `.github/workflows/`, `services/sync-worker/`, or `dev.*`.
- WCAG AA contrast in both Light and Dark modes for all colour-coded cells (green / red / amber), badges, chevrons, and chart labels across desktop and mobile.

## Acceptance Criteria

- [ ] `/matches` header replaces the legacy technical badge/subtitle with clean, fan-friendly **"Match Insights"** copy aligned with `/v2`'s tone.
- [ ] `/matches` matchweek selector uses the exact same scrolling pattern as `/v2`: hidden native scrollbar, smooth-scrolling accessible left/right chevron buttons (`aria-label`), disabled states at scroll edges, auto-centering of selected matchweek, and Light/Dark mode parity.
- [ ] Expanding a `FINISHED` fixture renders a dedicated **Post-Match Card** showing only *what happened in that match* (final scoreline, HT score when available, match xG, and active `match_raw_stats` fields: shots, shots on target, saves, corners, fouls, yellow/red cards) with zero pre-match forecasts or comparison table clutter.
- [ ] Retired API-Football columns (`possession_pct`, `passes_*`, `offsides`, `shots_off_target`, `shots_blocked`, `shots_inside_box`, `shots_outside_box`) are never rendered or faked as `0` on the Post-Match Card.
- [ ] Finished fixtures missing `match_raw_stats` (or with partial lag between FPL xG and CSV stats) display an honest fallback state without crashing or fabricating numbers.
- [ ] `SCHEDULED` fixtures render the **Pre-Match Card** containing the 4-chart grid, 6 KPI placeholder cards, and 11-row colour-coded comparison table.
- [ ] `IN_PLAY` / `PAUSED` / `LIVE` fixtures display the live scoreline banner alongside clearly labelled pre-match context; `POSTPONED` / `CANCELLED` fixtures display a clear neutral status notice alongside reference pre-match context.
- [ ] Pre-Match 4-chart grid renders via Recharts with Light/Dark theme support and honest empty states:
  - [ ] Graph 1 — Attack (Goals Scored vs. xG, both teams)
  - [ ] Graph 2 — Defence (Goals Conceded vs. xGA, both teams)
  - [ ] Graph 3 — Last 5 Momentum (last 5 PL games xG vs. xGA strictly prior to kickoff, both teams)
  - [ ] Graph 4 — Home vs. Away Split (home team's Home vs. away team's Away performance)
- [ ] Pre-Match view renders 6 clean, responsive **placeholder** KPI insight cards with zero fake/misleading numbers in both Light and Dark modes.
- [ ] Pre-Match Comparison Table contains **only** the 11 specified rows in the exact specified order (Season Points, Goals Scored, xG, Goals Conceded, xGA, Tactical Archetype, Corners per 90, Fouls per 90, Rest Days, Squad Availability, Win Probability) with all legacy rows removed.
- [ ] Comparison Table colour coding matches rules strictly: standard (higher = green, lower = red, tie = amber), inverted for Goals Conceded / xGA / Fouls per 90 (lower = green, higher = red, tie = amber), strictly neutral for Tactical Archetype and any row with missing values.
- [ ] `components/home/FeaturedMatchSection.tsx` continues to build and render cleanly with zero regressions.
- [ ] WCAG-compliant Light & Dark mode contrast verified on desktop and mobile viewports.
- [ ] Zero modifications to Supabase schema/migrations, Python scripts, `.github/workflows/`, `services/sync-worker/`, or `dev.*`.
- [ ] `npx tsc --noEmit` and `npm run build` pass (during `/dev`).

## Dev Handoff

- **Status:** Implemented and ready for QA review.
- **Confirmed decisions recorded:**
  1. `components/home/FeaturedMatchSection.tsx` kept on `MatchTelemetryCard` as-is (untouched).
  2. Graphs 1–2 and Comparison Table rows 2–5 (`Goals Scored`, `xG`, `Goals Conceded`, `xGA`) use **season totals**.
- **Files created:**
  - `components/matches/MatchweekScroller.tsx` — Shared GW 1–38 horizontal pill scroller with hidden native scrollbar, accessible smooth-scrolling left/right chevron buttons (`aria-label`), disabled edge states, auto-centering, and Light/Dark mode parity.
  - `components/matches/PostMatchCard.tsx` — Finished-match recap card showing final scoreline, HT score, and active populated `public.match_raw_stats` columns only (`expected_goals`, `expected_goals_conceded`, `shots_total`, `shots_on_target`, `goalkeeper_saves`, `corners`, `fouls`, `yellow_cards`, `red_cards`) with graceful empty and partial fallbacks (zero retired columns).
  - `components/matches/PreMatchCard.tsx` — Upcoming/live/postponed context card with live/postponed status banners, 6 clean KPI placeholder cards (zero fake numbers), and the 4-chart Recharts grid (Attack season totals, Defence season totals, Last 5 xG vs. xGA strictly prior to kickoff, Home vs. Away split).
- **Files modified:**
  - `lib/queries/matches.ts` — Added read-only `public.match_raw_stats` query scoped to `season = currentSeason` (active free-contract columns only) and attached `rawStats`, `seasonXgTotals`, `lastFiveXg`, and `venueSplit` to both teams on `MatchTelemetryData`.
  - `components/matches/MatchMetricsTable.tsx` — Rebuilt to the exact 11-row order with WCAG-compliant Light & Dark colour coding (inverted for `Goals Conceded`, `xGA`, `Fouls per 90`; neutral for `Tactical Archetype` and missing values; `Win Probability` closing row with neutral draw pill).
  - `components/matches/MatchesExplorerClient.tsx` — Switched to shared `MatchweekScroller` and routed `FINISHED` fixtures to `PostMatchCard`, all other statuses to `PreMatchCard` + `MatchMetricsTable`.
  - `app/matches/page.tsx` — Replaced technical badge/subtitle with fan-friendly **"Match Insights"** copy.
  - `app/v2/page.tsx` — Reused shared `MatchweekScroller` to eliminate duplicated scroll/chevron logic.
- **Verification run:**
  - `npx tsc --noEmit` — passed (exit code 0).
  - `npm run build` — passed (exit code 0; `/matches` and `/v2` built cleanly).
- **Guardrails:** Zero changes to Supabase schema/migrations, Python scripts, `.github/workflows/`, `services/sync-worker/`, or `dev.*`. Not committed or pushed.
