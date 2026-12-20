# 015 — Post-Match Insights & Visuals

## Goal

Upgrade `PostMatchCard.tsx` for `FINISHED` fixtures on `/matches` with **4 fan-friendly plain-English insight cards** and **2 responsive Recharts visualizations** while keeping the existing **8-row Post-Match stat comparison bars** intact. Every insight verdict and threshold is grounded in real current-season `public.match_raw_stats` distributions rather than arbitrary guesses, and missing/older data degrades cleanly without `NaN` values, fabricated zeros, or broken charts.

> **Scope constraint:** Read-only frontend / TypeScript change only. Zero modifications to Supabase schema, SQL migrations, Python scripts, `.github/workflows/`, `services/sync-worker/`, `dev.*`, or `FeaturedMatchSection.tsx`.

---

## Codebase & Real-Data Audit (`2026/2027` Season)

Snapshot inspected directly from `public.fixtures`, `public.match_raw_stats`, and `public.match_predictions_v2` (read-only) before drafting this spec:

- **Fixture & raw-stat coverage (`2026/2027`):**
  - 380 total fixtures; **155 `FINISHED`**.
  - `match_raw_stats`: **300 rows** → **150 `FINISHED` matches** have both Home & Away raw stats, **0** partial, **5** newly finished fixtures pending sync.
  - `shots_total === 0` occurs **0 times** so far; `shots_on_target === 0` occurs **9 times** (291 / 300 rows > 0). Guards are still required for both.
- **`match_predictions_v2` historical retention:**
  - 230 rows exist for `2026/2027`, all loaded into `match.predictionV2` already by `getMatchesExplorerData()` in `lib/queries/matches.ts`.
  - **5 `FINISHED` matches** (all in Matchday 16) have a saved prediction snapshot; **150 `FINISHED` matches** (Matchdays 1–15) do **not**, because the V2 prediction pipeline started at GW 16.
  - Probabilities (`prob_home`, `prob_draw`, `prob_away`) are stored as **`0–1` decimals** (e.g. `0.214` = `21.4%`).
- **Season averages already in `lib/queries/matches.ts`:**
  - `MatchTeamSnapshot.seasonXgTotals` already aggregates `games_with_xg`, `xg_total`, and `xga_total` from `match_raw_stats`.
  - `shots_total` season averages are **not** yet exposed from `match_raw_stats` on `MatchTeamSnapshot` (only `tactical.shots_p90` from `team_tactical_profiles_v2`). Computing `seasonRawAverages` directly from the already-fetched `rawStatsRows` requires **zero extra Supabase queries**.
- **Empirical `2026/2027` distributions (300 team-match rows across 150 matches):**

| Metric | Count | Min | p10 | p25 | p50 | p75 | p90 | Max | Mean |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `goals - xG` (team-match) | 300 | −2.50 | −1.37 | −0.85 | −0.23 | +0.51 | +1.30 | +3.91 | −0.13 |
| `xG / shots_total` | 300 | 0.023 | 0.057 | 0.073 | 0.105 | 0.137 | 0.172 | 0.285 | 0.110 |
| `shots_total` | 300 | 2 | 7 | 10 | 13 | 17 | 21 | 34 | 13.86 |
| `shots_on_target` | 300 | 0 | 2 | 3 | 4 | 6 | 7 | 11 | 4.39 |
| `goalkeeper_saves` | 300 | 0 | 1 | 2 | 3 | 4 | 5 | 9 | 2.96 |
| `opp xG - goals conceded` | 300 | −3.91 | −1.30 | −0.51 | +0.23 | +0.85 | +1.37 | +2.50 | +0.13 |
| `goals / shots_on_target` | 291 | 0.00 | 0.00 | 0.00 | 0.33 | 0.50 | 0.67 | 2.00 | 0.33 |
| `|home xG - away xG|` | 150 | 0.02 | 0.16 | 0.34 | 0.73 | 1.30 | 1.84 | 4.18 | 0.93 |

> Note: `goals / shots_on_target` reaches `2.00` in rare matches with own goals (`goals > shots_on_target`), so the Shot Funnel must never assume strictly monotonic bar heights or clamp percentages silently without explaining own goals/data.

---

## User Flow

1. **Expanding a `FINISHED` Fixture on `/matches`**
   - User expands any `FINISHED` fixture accordion in `MatchesExplorerClient.tsx`, rendering the upgraded `PostMatchCard`.
   - The **existing Final Scoreline header** (Full Time badge, Matchweek, kickoff, crests, scoreline, `HT` score, match `xG`) remains unchanged.
2. **Reading the 4 Fan-Friendly Insight Cards** (responsive grid: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`, placed above or alongside the visuals and clearly separated from raw stats):
   - **1. Did the Scoreline Lie?**
     - Compares actual goals vs. match `xG` for both teams (and the net `xG` margin vs. the result).
     - Verdict examples grounded in `goals - xG` (`p10 = -1.37`, `p25 = -0.85`, `p75 = +0.51`, `p90 = +1.30`) and `|home xG - away xG|` (`p50 = 0.73`):
       - **Smash & Grab:** Winning team lost the `xG` battle by `>= 0.75` (`> p50` match gap) while scoring `>= 1` more goal than conceded.
       - **Clinical:** Team scored `>= +1.0` above `xG` (~top 15%, approaching `p90`).
       - **Wasteful:** Team scored `<= -1.0` below `xG` (~bottom 15%, approaching `p10`).
       - **Fair Result:** Both teams finished within `±0.75` of their `xG` and the result aligns with the `xG` balance (or `|home xG - away xG| < 0.50` in a draw).
     - Supporting line shows concise numbers, e.g., `ARS 2–1 CHE · 1.24 vs 2.08 xG`.
     - Missing `score` or `xG` for either team → displays `—` with neutral `"xG data pending"` copy.
   - **2. Chance Quality vs. Volume**
     - Uses `xG / shots_total` (strictly guarded with `shots_total > 0`) for Home & Away.
     - Plain-English classification grounded in quartiles (`p25 = 0.073`, `p50 = 0.105`, `p75 = 0.137`):
       - **`>= 0.14` xG/shot:** *Big chances* / *High quality*
       - **`0.08–0.139` xG/shot:** *Balanced mix*
       - **`< 0.08` xG/shot:** *Long-range / Low quality*
     - Supporting line compares both clubs, e.g. `0.16 vs 0.07 xG/shot`.
     - If `shots_total` is `null`, `0`, or `expected_goals` is `null` for a side, show `—` for that side rather than `NaN` or `Infinity`.
   - **3. Keeper Impact**
     - Combines `goalkeeper_saves` (`p50 = 3`, `p90 = 5`) and **goals prevented** (`opponent_xg - goals_conceded`, where `opponent_xg` prefers the opponent's `expected_goals` with fallback to the team's `expected_goals_conceded`; `p75 = +0.85`, `p90 = +1.37`, `p10 = -1.30`).
     - Highlights the standout or busiest keeper in the match:
       - **Standout Display:** `goalsPrevented >= +1.0` (top ~15%) **or** (`saves >= 5` and `goalsPrevented >= +0.5`).
       - **Busy Night:** `saves >= 5` (`>= p90`) with `goalsPrevented` between `-0.5` and `+0.5`.
       - **Tough Night:** `goalsPrevented <= -1.0` (bottom ~15%) when neither keeper had a standout display.
       - **Quiet / Routine:** All other complete pairs.
     - Supporting line shows concise numbers, e.g. `6 saves · +1.4 goals prevented (Home)`.
     - Missing `saves`, `opp xG`, or `goals_conceded` → degrade gracefully (show whichever metric exists, or `—` when both are absent).
   - **4. Pre-Match Shock Factor**
     - Uses `match.predictionV2` (`prob_home`, `prob_draw`, `prob_away`, stored as `0–1` decimals) compared against the final result (`H`, `D`, `A`).
     - Computes `outcomeProb = Math.round(p * 100)` for the actual outcome:
       - **`< 25%`:** *Big Upset* (e.g. `"Big upset — given just 19% pre-match"`)
       - **`25%–39%`:** *Mild Surprise* (e.g. `"Slight surprise — given 32% pre-match"`)
       - **`>= 40%` (or actual outcome matched `predictionV2.favored`):** *Went to Form* (e.g. `"Went to form — favoured at 54%"`)
     - Supporting line shows compact `H / D / A` pre-match split (e.g. `Pre-match: 54% · 24% · 22%`).
     - **Older fixtures without a row (GW 1–15 today):** Show `—` with neutral label `"No pre-match snapshot saved for this earlier fixture"` (no error, no broken badge, no fake fallback probability).
3. **Reading the 2 Post-Match Visuals** (Recharts, 2-column grid on desktop `lg:grid-cols-2`, stacked on mobile, Light & Dark theme-aware via `useTheme()`):
   - **Visual 1 — The Shot Funnel**
     - Grouped/side-by-side Recharts `BarChart` comparing **Home vs. Away** across three stages: **Total Shots → Shots on Target → Goals**.
     - Uses SplitPitch's established Home (`#0284c7` / `#38bdf8`) and Away (`#ea580c` / `#fb923c`) palettes with accessible contrast.
     - Clear tooltip + compact caption showing step conversion rates (e.g. `% on target` = `sot / shots_total`, `% of target scored` = `goals / sot`, guarded against `0` denominators).
     - Edge case: if `goals > shots_on_target` (own goal), render the true bar values without clamping and add a subtle footnote (`"Goals can exceed shots on target when own goals occur."`).
     - If neither team has `shots_total` or `shots_on_target`, show a dashed `ChartEmptyState` note instead of an empty chart.
   - **Visual 2 — Today vs. Their Usual Self**
     - Compact Recharts comparison (`BarChart`) contrasting **this match's `xG` and `shots_total`** against each team's **current-season per-game average from `match_raw_stats`** (`Home Match` vs `Home Avg`, `Away Match` vs `Away Avg`).
     - Can use two compact paired sub-charts (one for `xG`, one for `Shots`) inside the same card so `xG` (scale ~0–4) and `Shots` (scale ~0–35) each have an honest, readable Y-axis without distorting either metric.
     - Compact delta pills/caption show `↑ +0.6 xG vs avg` / `↓ -3 shots vs avg` (answering *"Did they play above or below their normal level?"*).
     - Strictly guards `games_with_xg > 0` and `games_with_shots > 0`; if either team lacks season averages, render `—` / partial state or `ChartEmptyState` when unavailable.
4. **Existing 8-Row Post-Match Stat Comparison Bars**
   - Preserved **intact** below the insights & visuals (`Expected Goals (xG)`, `Shots`, `Shots on Target`, `Goalkeeper Saves`, `Corners`, `Fouls`, `Yellow Cards`, `Red Cards`), including its existing `isPartial` pill and empty state when `match_raw_stats` is missing.
5. **No-Stats Fallback**
   - If a `FINISHED` fixture has no `match_raw_stats` row yet (like the 5 newly finished GW 16 matches), the scoreline header, the Pre-Match Shock Factor card (if `predictionV2` exists!), and the honest empty-state notes render cleanly without throwing or showing `NaN`.

---

## Technical Notes

- **Files to touch during `/dev` (strictly scoped):**
  - [lib/queries/matches.ts](file:///d:/Projects/Football-Data-Visualizer/lib/queries/matches.ts) — Add an optional/additive `SeasonRawAverages` summary (`games_with_xg`, `xg_avg`, `games_with_shots`, `shots_avg`) onto `MatchTeamSnapshot`, computed inside `getMatchesExplorerData()` from the already-fetched `rawStatsRows` (no new Supabase queries). Keep `rawStats`, `seasonXgTotals`, and `predictionV2` untouched.
  - [components/matches/PostMatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/matches/PostMatchCard.tsx) — Add the 4 Insight Cards and 2 Recharts visuals above the existing 8-row comparison bars. Reuse the same Light/Dark theme constants (`#0284c7` / `#38bdf8` Home, `#ea580c` / `#fb923c` Away, adaptive axis/grid/tooltip colors via `useTheme()`).
  - *(Optional helper extraction)* A small pure helper module `lib/matches/postMatchInsights.ts` (strictly typed, no React imports) for the 4 verdict calculators, conversion helpers, and null/zero guards so logic stays clean, modular, and easy to unit-check.
- **Files explicitly NOT to modify:**
  - Any SQL migration or Supabase schema
  - Python scripts, `.github/workflows/`, `services/sync-worker/`, `dev.*`
  - `FeaturedMatchSection.tsx` (and `PreMatchCard.tsx`, `MatchMetricsTable.tsx`, `MatchweekScroller.tsx`)
  - `.env*`, `next.config.js`, deployment configs
- **Data-safety & typing constraints:**
  - Strict TypeScript (`no any`).
  - Guard every division (`shots_total > 0`, `shots_on_target > 0`, `games_with_xg > 0`, `games_with_shots > 0`) and finite-number check (`Number.isFinite`) before formatting or passing to Recharts.
  - Convert `match_predictions_v2` probabilities from `0–1` decimals to percentages explicitly (`val * 100`).
  - Opponent `xG` lookup for Keeper Impact: prefer `opponent.rawStats?.expected_goals`, fall back to `team.rawStats?.expected_goals_conceded`, else `null`.
  - Season average scope: `match_raw_stats` rows for `currentSeason` only (same pool already queried in `getMatchesExplorerData()`).
  - Keep Light & Dark mode WCAG AA contrast on all badges, verdicts, axis ticks, labels, and tooltips.

---

## Acceptance Criteria

- [ ] Existing Final Scoreline header and **8-row Post-Match stat comparison bars** (xG, Shots, Shots on Target, Goalkeeper Saves, Corners, Fouls, Yellow Cards, Red Cards) remain intact on `FINISHED` fixtures.
- [ ] All **4 Insight Cards** render in a responsive grid (`1` col mobile, `2` col tablet, `4` col desktop) with plain-English verdicts, concise supporting numbers, and neutral `—` fallbacks when source fields are missing.
- [ ] Verdict thresholds match the grounded `2026/2027` distributions documented in this spec (`±1.0` goals−xG for Clinical/Wasteful, `0.08` / `0.14` xG/shot bands, `>= 5` saves / `±1.0` goals prevented for Keeper Impact, `< 25%` / `25–39%` / `>= 40%` or favored for Shock Factor).
- [ ] **Pre-Match Shock Factor** handles GW 1–15 fixtures without a `match_predictions_v2` row cleanly (`—` + `"No pre-match snapshot saved for this earlier fixture"`), and correctly converts `0–1` decimal probabilities to percentages on fixtures that have a row (e.g. GW 16+).
- [ ] **The Shot Funnel** renders Home vs. Away `Total Shots → Shots on Target → Goals` in Recharts with guarded conversion percentages, handles `shots_total = 0` / `shots_on_target = 0` without `NaN`/`Infinity`, and does not break when `goals > shots_on_target` (own goals).
- [ ] **Today vs. Their Usual Self** compares each team's match `xG` and `shots_total` against their own current-season per-game averages computed from `match_raw_stats` (zero extra Supabase queries), using separate readable Y-axes for `xG` and `Shots`.
- [ ] Both Recharts visuals are responsive across desktop & mobile viewports and maintain readable WCAG-compliant contrast in both Light and Dark modes.
- [ ] Expanding a `FINISHED` fixture with missing `match_raw_stats` (e.g. newly finished GW 16 match) renders cleanly with honest empty states, zero `NaN` values, and no console/hydration errors.
- [ ] `FeaturedMatchSection.tsx`, `PreMatchCard.tsx`, Supabase schema, Python scripts, `.github/workflows/`, `services/sync-worker/`, and `dev.*` remain untouched.
- [ ] `npx tsc --noEmit` and `npm run build` pass with zero errors during `/dev`.

---

## Confirmed Decisions

1. **Placement inside `PostMatchCard.tsx`:** Keep the existing **8-row Post-Match stat comparison bars on top**, and render the new **4 Fan-Friendly Insight Cards** and **2 Recharts Visuals** cleanly **below** them.
2. **Threshold Tuning:** Keep the percentile-grounded thresholds from the audit, with two guards:
   - **Keeper Impact:** Require `goalkeeper_saves >= 3` alongside `>= +1.0` goals prevented (or `>= 5` saves with `>= +0.5`) to trigger *"Standout Display"*, so a quiet keeper isn't credited for opponent misses.
   - **Pre-Match Shock Factor:** If the match ended in a draw and the pre-match gap `|homeProb - awayProb| < 0.15`, label it *"Tight Contest"* (*"Went to form — evenly matched pre-match"*) rather than *"Mild Surprise"*.
3. **Own-Goal Edge Case (Shot Funnel):** Ensure the **Shot Funnel** (`Total Shots → Shots on Target → Goals`) renders accurately even when an own goal causes `Goals > Shots on Target` or `shots_on_target === 0` (no broken scaling or clamped bars; subtle footnote displayed when `Goals > Shots on Target`).

---

## Dev Handoff

### Files Modified / Added
- [lib/queries/matches.ts](file:///d:/Projects/Football-Data-Visualizer/lib/queries/matches.ts) — Added `SeasonRawAverages` (`games_with_xg`, `xg_avg`, `games_with_shots`, `shots_avg`) onto `MatchTeamSnapshot`, computed inside `getMatchesExplorerData()` from the already-fetched `rawStatsRows` (zero extra Supabase queries).
- [lib/matches/postMatchInsights.ts](file:///d:/Projects/Football-Data-Visualizer/lib/matches/postMatchInsights.ts) — New pure, strictly typed helper module (no React imports) implementing the 4 insight calculators (`Did the Scoreline Lie?`, `Chance Quality vs. Volume`, `Keeper Impact`, `Pre-Match Shock Factor`), `buildShotFunnelSummary`, and `buildUsualSelfSummary` with full null/zero/finite guards and Confirmed Decisions #2 and #3.
- [components/matches/PostMatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/matches/PostMatchCard.tsx) — Preserved the Final Scoreline header and 8-row Post-Match stat comparison bars on top; added the 4 Fan-Friendly Insight Cards (`1 / 2 / 4` responsive grid) and 2 theme-aware Recharts visuals (`The Shot Funnel`, `Today vs. Their Usual Self` with separate paired `xG` and `Shots` Y-axes and delta pills) below them.

### Guardrails Verified
- Untouched: Supabase schema/SQL, Python scripts, `.github/workflows/`, `services/sync-worker/`, `dev.*`, `FeaturedMatchSection.tsx`, `PreMatchCard.tsx`, `MatchMetricsTable.tsx`, `MatchweekScroller.tsx`, `.env*`, `next.config.js`.
- No git commit or push performed.

### Notes for QA
- Verify GW 1–15 `FINISHED` fixtures show `—` + `"No pre-match snapshot saved for this earlier fixture"` on the Shock Factor card while GW 16+ fixtures with `match_predictions_v2` show converted percentages (and *"Tight Contest"* on balanced draws).
- Verify newly finished GW 16 fixtures missing `match_raw_stats` render the scoreline header, 8-row empty state, Shock Factor card (if snapshot exists), and dashed `ChartEmptyState` blocks with zero `NaN` values.
- Verify Light & Dark mode contrast on desktop and mobile viewports, especially the `DeltaPill` badges, `TONE_BADGE_CLASSES`, and Recharts axes/tooltips.
