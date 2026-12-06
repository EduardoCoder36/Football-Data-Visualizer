# 009 — Match Telemetry Cards & Gameweek Explorer

## Goal
Introduce a rich **Match Telemetry Card** for every fixture in the database—featuring a bold match header, a 6-metric color-accented KPI strip across the top, and a 2×2 grid of 4 Recharts feature charts below—accessible via a new `/matches` Gameweek Explorer page (with expandable fixture cards and a detailed DB-metrics table below each card) and featured as a full live card on the Home page (`app/page.tsx`).

## User Flow
1. **Home Page Featured Match Card (`/`)**:
   - In the `Interesting Stats of the Week` section of `app/page.tsx` (replacing the current `WEEKLY_STAT_PLACEHOLDERS` grid), the user sees **1 full Match Telemetry Card** for a standout fixture from the latest completed or live gameweek.
   - A compact fixture switcher (2–3 standout matches from that week, e.g. biggest swing, highest-scoring, or tightest tactical clash) lets the user toggle which featured card is displayed inline, alongside a `Browse All Matchweeks →` link to `/matches`.
   - If no finished/live fixtures exist yet for the active season, the section falls back cleanly to the earliest scheduled matchweek or an informative empty state.

2. **Gameweek Explorer (`/matches`)**:
   - The user navigates to **Matches** (`/matches`) from `SiteHeader`.
   - A horizontal Gameweek scroller (`GW 1` – `GW 38`) auto-centers on the current/latest active matchweek on load and lets the user switch between any gameweek.
   - Below the scroller, all fixtures for the selected gameweek are listed as clean, scannable fixture rows showing Home & Away crests, club names, kickoff/status badge (`FINISHED`, `LIVE`, `SCHEDULED`, `POSTPONED`), full-time score (or `vs`), and half-time score when available.
   - Clicking any fixture row expands it inline (accordion-style) to reveal:
     1. The full **Match Telemetry Card** (header metadata + 6 top KPIs + 4 feature charts in a 2×2 grid).
     2. A **Detailed Match & Club Metrics Table** directly beneath the 4 charts displaying all additional DB-held metrics side-by-side (Home vs. Away).
   - Users can expand/collapse individual fixtures (and optionally toggle "Expand All" / collapse) and switch gameweeks without losing responsiveness.

## Technical Notes
- **Data Sources (Existing DB Only — No Schema Changes)**:
  - `fixtures` (`types/database.ts`): `home_team_id`, `away_team_id`, `home_score`, `away_score`, `half_time_home_score`, `half_time_away_score`, `prior_home_score`, `prior_away_score`, `is_promoted_replacement`, `status`, `kickoff`, `matchday`, `season`.
  - `teams`: `id`, `name`, `short_name`, `tla`, `crest_url`, `is_promoted`.
  - `team_trajectories`: `games_played`, `cumulative_points`, `cumulative_goals_for`, `cumulative_goals_against`, `baseline_points`, `baseline_goals_for`, `baseline_goals_against`, `same_opponent_points`, `same_opponent_goals_for`, `same_opponent_goals_against`.
  - `team_tactical_profiles`: `matches_played`, `possession`, `goals_scored`, `tackles_won`, `interceptions`, `crosses`, `fouls`, `yellow_cards`, `tkl_int_p90`, `crosses_p90`, `fouls_p90`, `score_control`, `score_transition`, `score_direct`, `archetype`, `chaos_index`, `floor`, `ceiling`.
  - `players`: Squad FM 1–100 ratings and season per-90 stats aggregated per team (`lib/queries/players.ts` / `lib/utils/fmRating.ts`).
  - Existing tactical prediction / clash calculations used by `/v2` (`services/teamMetricsService.ts` / V2 prediction logic) for Home/Draw/Away probabilities.

- **Match Telemetry Card Component (`components/matches/MatchTelemetryCard.tsx`)**:
  - **Visual Style**: Inspired by dark telemetry dashboards while supporting SplitPitch Light/Dark theme tokens (`dark:bg-brand-black/90`, crisp slate borders, high-contrast typography, tabular numerals).
  - **Header & Metadata Bar**: Matchup title (`HOME TLA vs AWAY TLA` / full names + crests), subtitle (`Season • Matchweek X • Stadium / Status`), and compact metadata strip (Kickoff, HT score, Prior-season equivalent score, Archetype matchup).
  - **Top 6-KPI Strip** (responsive 2×3 on mobile/tablet, 6-across on desktop, each with a distinct colored top accent bar):
    1. *Scoreline & HT* (Cyan): `FT` score (or `SCHEDULED`) + `HT` & `Prior` subtext.
    2. *Points & Pace Swing* (Red/Pink): Match points earned (`+3 / 0 / +1`) + delta vs. prior-season/baseline pace.
    3. *Model Probabilities (V2)* (Orange): `H% / D% / A%` + favoured side.
    4. *Possession & Control* (Purple): `Home% vs Away%` possession + `score_control` comparison.
    5. *Tactical Edge & Chaos* (Green): `score_transition` / `score_direct` edge + combined `chaos_index`.
    6. *Squad FM Rating* (Amber): Team average & top player FM rating (1–100) from `players`.
  - **Bottom 4 Feature Charts (2×2 Grid using Recharts `ResponsiveContainer`)**:
    1. *Season Points Trajectory (GW 1–N)*: Dual-line chart comparing Home vs. Away `cumulative_points` up to the fixture's matchday, with dashed `baseline_points` reference overlays.
    2. *Tactical Pillar Clash*: Multi-series comparison across `score_control`, `score_transition`, `score_direct`, `possession`, and `chaos_index` for Home vs. Away.
    3. *Per-90 Pressing & Discipline*: `ComposedChart` (bars + line) comparing Home vs. Away across `tkl_int_p90`, `crosses_p90`, `fouls_p90`, and `yellow_cards`.
    4. *Attacking Output & Rating Ceiling*: `ComposedChart` (bars + line) comparing Goals For / Goals Against (`team_trajectories` / `team_tactical_profiles`) alongside `floor`–`ceiling` ratings and top squad FM ratings.

- **Detailed Metrics Table (`components/matches/MatchMetricsTable.tsx`)**:
  - Rendered below the 4 charts inside expanded `/matches` cards.
  - Displays Home vs. Away values for all remaining DB metrics (`matches_played`, `archetype`, `goals_scored`, `tackles_won`, `interceptions`, `crosses`, `fouls`, `yellow_cards`, `floor`, `ceiling`, `same_opponent_points`, `same_opponent_goals_for`, `same_opponent_goals_against`, `prior_home_score`, `prior_away_score`).
  - Gracefully renders `—` when values are `null` (e.g. `SCHEDULED` fixtures or `is_promoted_replacement` teams without prior-season equivalents).

- **Routes & Navigation**:
  - New route `app/matches/page.tsx` (+ client container `components/matches/MatchesExplorerClient.tsx`).
  - Add `{ href: '/matches', label: 'Matches', shortLabel: 'Matches' }` to `NAV_LINKS` in `components/layout/SiteHeader.tsx` (verify 375px mobile nav fit).
  - Update `app/page.tsx` to replace `WEEKLY_STAT_PLACEHOLDERS` with the featured `MatchTelemetryCard` section.

- **Guardrails**:
  - **Do not** modify database schemas, SQL migrations, or `.env*` / `next.config.js` (per `.agent/rules/splitpitch.md`).
  - Reuse existing Supabase client, `teamMetricsService`, `fmRating`, and `GenericTeamCrest` utilities rather than duplicating logic.

## Acceptance Criteria
- [ ] A reusable `MatchTelemetryCard` component renders a match header, 6 color-accented top KPI cards, and a 2×2 grid of 4 Recharts charts using only existing DB tables (`fixtures`, `teams`, `team_trajectories`, `team_tactical_profiles`, `players`).
- [ ] A new `/matches` route is accessible from `SiteHeader` on both desktop and mobile (375px+ without horizontal overflow).
- [ ] `/matches` provides a Gameweek selector (`GW 1` – `GW 38`) that auto-centers on the current/latest matchweek and lists all fixtures for the selected gameweek.
- [ ] Clicking any fixture on `/matches` expands it to display the full `MatchTelemetryCard` and a side-by-side Home vs. Away metrics table below the charts containing the additional DB metrics.
- [ ] Scheduled/unplayed fixtures and promoted replacement teams with `null` prior-season fields render cleanly (`—` or `SCHEDULED`) without runtime errors or broken charts.
- [ ] The `Interesting Stats of the Week` section on `app/page.tsx` replaces the static `WEEKLY_STAT_PLACEHOLDERS` with 1 full featured `MatchTelemetryCard` from the latest active/completed gameweek, a switcher for 2–3 standout fixtures, and a link to `/matches`.
- [ ] Both Light and Dark modes render all KPI cards, Recharts axes/tooltips/legends, and tables with legible contrast.
- [ ] `npm run build` (or `next typegen && tsc --noEmit`) completes without TypeScript or build errors.
