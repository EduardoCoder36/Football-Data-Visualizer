# Spec 022: Pre-Launch Pass 4 — Final Copy, Form Rating & Last Year's Result Sign-Off

## Goal
Close out the final micro-polish items before soft launch across the Home page (`/`) and Matches page (`/matches`):
1. **Home Featured Big Game (`HomeBigGameCard.tsx`):** Match `/v2` Predictions' exact form rating source, calculation, and badge styling via a shared `<UnderlyingFormBars />` component; remove selection jargon (`Combined Rank #...` and `Picked by lowest combined league position...`); clarify `xG / xGA` units as per-game averages (`xG/game` · `xGA/game`).
2. **Home Hero Graph & Copy (`HeroShotQualityChart.tsx`, `SplitPitchHeroCard.tsx`):** Rename `"Average Chance xG (xG per Shot)"` → **`Average Chance Quality`**; keep `"Premier League shot quality: 2026/27 vs. 2025/26"`; remove `"Zoomed Y-axis"` copy while keeping the focused Y-axis scale intact; replace `MW` terminology with `GW` across `/`.
3. **Home Predictions Tracker (`HomePredictionsTrackerCard.tsx`):** Update copy to clearly explain dynamic factors and automatic pre-kickoff locking without editorial phrasing (`"honestly"`).
4. **Matches (`/matches` — `PreMatchCard.tsx`, `PreMatchForecastSnapshot.tsx`, `MatchMetricsTable.tsx`, `lib/queries/matches.ts`):** Remove all Rest & Fatigue / Rest Days panels and replace the Rest & Fatigue KPI card with **Last Year's Result** showing the matching 2025/26 fixture (Home vs. Away order and final scoreline) with custom `<GenericTeamCrest />` SVG badges, reusing `relegated_replacements` for promoted clubs with clean fan-facing proxy labeling.

> **Scope Guardrails:**
> - **No SQL / DDL migrations** and **no Python pipeline changes**.
> - **Do NOT touch** `/visualizer` Expand/Collapse button or `/fpl-recommendations`.
> - **Zero official club crests** anywhere (custom SVG `<GenericTeamCrest />` only, canonical TLAs via `resolveCanonicalTla()`).
> - **Zero technical jargon** on public copy (no `relegated_replacements`, `Dixon-Coles`, `lambda`, `rho`, etc.).

---

## Verified Data & Logic Audit

### 1. Featured Big Game `xG / xGA` Units (`lib/queries/homeOverview.ts`)
- `last5GoalsFor` and `last5GoalsAgainst` are **5-match totals** summed across `recent5` (`history.slice(-5)`).
- `last5AvgXg` and `last5AvgXga` are **per-game averages** computed as `roundTo(xgSum / xgCount, 2)` and `roundTo(xgaSum / xgaCount, 2)`.
- **Label update:** Change `xG {val} / xGA {val}` → `xG/game {val} · xGA/game {val}` so units are unmistakable alongside `Scored {total} · Conceded {total}`.

### 2. `/v2` Form Rating Source & Shared Component
- Source: `match_predictions_v2.home_form` / `match_predictions_v2.away_form` with fallback to `team_tactical_profiles_v2.form_score` (exact parity with `V2MatchCard.tsx` lines 832–833).
- Calculation (`getFormBarLevel`): `<35` → 1 (`Very Low`), `<45` → 2 (`Low`), `<55` → 3 (`Neutral`), `<65` → 4 (`Strong`), `>=65` → 5 (`Elite`).
- Component extraction: Move `getFormBarLevel`, `FORM_LEVEL_META`, `FORM_BAR_HEIGHTS`, `useTooltipState`, and `UnderlyingFormBars` into `components/models/UnderlyingFormBars.tsx`. Add optional `showLabel?: boolean` (default `false` so `/v2` remains pixel-identical; `true` on `HomeBigGameCard.tsx` so the rating tier label displays cleanly beside the 5 bars and info icon).

### 3. Matches (`/matches`) — Last Year's Result & Promoted/Relegated Proxy Mapping
- Reuses `public.relegated_replacements` (`promoted_team_id`, `relegated_team_id` filtered by `season = currentSeason`), the exact same table and mapping pattern used by `FixtureResultsTable.tsx` and `services/teamMetricsService.ts`.
- Matches `public.fixtures` where `season = previousSeason` and `status = 'FINISHED'` on exact `(lookupHomeId, lookupAwayId)` order (Home vs. Away preserved).
- When a promoted club is substituted: displays the historical fixture's actual clubs/crests/scoreline with a subtle fan-facing proxy note (`Proxy: {RELEGATED_TLA} for {PROMOTED_TLA}`, or `Proxy: {H_TLA} & {A_TLA}` if both clubs were promoted). Zero raw internal keys are exposed.

---

## Requirements & Files Changed

| Area | File | Summary |
|---|---|---|
| Shared Form Rating | `components/models/UnderlyingFormBars.tsx` (new) | Extracted `/v2` form bars, tier metadata, tooltip hook, optional `showLabel` prop. |
| Shared Form Rating | `components/models/V2MatchCard.tsx` | Import `UnderlyingFormBars` and `useTooltipState` from `./UnderlyingFormBars`. |
| Home Data | `lib/queries/homeOverview.ts` | Add `formScore` to `HomeBigGameTeam` from `match_predictions_v2` (`home_form`/`away_form`) + `team_tactical_profiles_v2` fallback. |
| Home Big Game | `components/home/HomeBigGameCard.tsx` | Render `<UnderlyingFormBars showLabel />` for both clubs; remove `Combined Rank #...` and `Picked by lowest combined...`; update label to `xG/game · xGA/game`. |
| Home Hero Chart | `components/home/HeroShotQualityChart.tsx` | Rename title to `Average Chance Quality`; remove `Zoomed Y-axis` text (keep focused Y-axis domain); replace `MW` / `Matchweek` with `GW`. |
| Home Hero Card | `components/brand/SplitPitchHeroCard.tsx` | Replace `MW {displayGw}` with `GW {displayGw}`. |
| Home Tracker | `components/home/HomePredictionsTrackerCard.tsx` | Update copy to dynamic factors + automatic pre-kickoff lock wording. |
| Matches Data | `lib/queries/matches.ts` | Fetch `previousSeason` finished fixtures & `relegated_replacements`; attach `lastSeasonMeeting` to each match. |
| Matches Pre-Match | `components/matches/PreMatchCard.tsx` | Remove `Rest & Fatigue` card; render `Last Year's Result` with custom SVG crests and proxy note; preserve `Squad Health`. |
| Matches Snapshot | `components/matches/PreMatchForecastSnapshot.tsx` | Remove `Rest:` chip. |
| Matches Table | `components/matches/MatchMetricsTable.tsx` | Remove `Rest Days` row and unused `restScopeTag`. |

---

## Acceptance Criteria (Gherkin)

```gherkin
Feature: Pre-Launch Pass 4 — Final Copy, Form Rating & Last Year's Result Sign-Off

  Scenario: Home hero displays Average Chance Quality and GW consistency
    Given a user visits "/" in Light Mode or Dark Mode
    Then the Hero chart title reads "Average Chance Quality"
    And the subtext reads "Premier League shot quality: 2026/27 vs. 2025/26"
    And no text mentioning "zoomed y axis" appears anywhere on the page
    And the chart still uses its focused Y-axis domain
    And season/chart labels use "GW 16" rather than "MW 16" or "MW16"

  Scenario: Home Featured Big Game displays /v2 form ratings and clear units
    Given a user visits "/"
    Then both Featured Big Game clubs display the shared /v2 form rating bars with tier labels
    And "Combined Rank" and "Picked by lowest combined" do not appear anywhere on the page
    And the 5-match form mini cards label per-game expected goals as "xG/game" and "xGA/game"

  Scenario: Home Predictions Tracker displays updated lock copy
    Given a user visits "/"
    Then the Predictions Tracker reads "Every forecast dynamically factors in current form, injuries, and rest days, then locks automatically before kickoff."
    And the word "honestly" does not appear on "/"

  Scenario: Matches page replaces Rest & Fatigue with Last Year's Result
    Given a user visits "/matches" and expands an upcoming GW 17 fixture
    Then no "Rest & Fatigue" card, "Rest Days" row, or "Rest:" chip is rendered
    And the "Last Year's Result" card displays the matching 2025/26 fixture scoreline with custom SVG club badges
    And promoted-club fixtures use the relegated replacement proxy mapping with a clean fan-facing proxy note
    And no raw internal key such as "relegated_replacements" appears anywhere
```

---

## QA Gate Checklist
- [ ] `npx tsc --noEmit` exits `0`
- [ ] `npm run build` exits `0`
- [ ] SSR smoke test returns `HTTP 200` on `/`, `/matches`, `/v2`
- [ ] Zero `NaN`, `undefined`, official crest URLs, `relegated_replacements`, `"honestly"`, `"Combined Rank"`, `"Picked by lowest combined"`, `"zoomed y axis"`, `"MW16"`, `"MW 16"` on `/`
- [ ] Zero `"Rest & Fatigue"`, `"Rest Days"`, or `"Fatigue"` panels on `/matches`
- [ ] Browser Visual QA PASS across Desktop Light (`1440×900`), Desktop Dark (`1440×900`), and Mobile (`390×844`) on `/` and `/matches` (standard + promoted-club GW 17 fixtures)
- [ ] Clean commit to `main` (unrelated pre-existing files untouched)
