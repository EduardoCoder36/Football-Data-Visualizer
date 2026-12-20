# 012 — Predictions Page Public UI Cleanup & Underlying Form

## Goal

Simplify the public `/v2` Predictions page ([page.tsx](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx), [V2MatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx), and supporting loaders) into a clean, fan-facing experience focused on visual cues—win/draw/loss probabilities, 5-level underlying performance form, directional tactical matchups, and live Last 5 Premier League results—while removing model-internal jargon (`v2.2-dc-free`, Dixon-Coles, data-source names, `Proj xG`, `Floor–Ceil`, `Chaos Rating`, `Squad Avail %`, raw `TIMED` status, and `(PL/CL)` day counts) and keeping all backend columns and `model_version = 'v2.2-dc-free'` filtering intact for a future private Admin Interrogation view.

## User Flow

1. **Page Header & Status Copy**
   - When a fan opens `/v2`, they see the **Tactical Matchday Intelligence** heading with plain-English copy (e.g., *"Dynamic predictions based on real-world form, player availability, and tactical style."*).
   - No `DIXON-COLES V2 • V2.2-DC-FREE` pill or pulsing green dot appears in the header.
   - The **Dynamic Forecast Notice** on upcoming gameweeks uses fan-friendly language explaining that predictions update regularly as form, injuries, and match schedules evolve (no mention of FPL, Football-Data.co.uk, xG/xGA, or PL/CL rest windows).
   - The **Cumulative Accuracy Banner** (`Next Live Matchweek` card), loading states, empty/rebuilding states, and page footer contain no `v2.2-dc-free`, Dixon-Coles, or Free Data Contract references.

2. **Collapsed Match Card**
   - Displays kickoff date/time (`UTC`), `GW {n}`, and the **Tactical Matchup** badge/crest.
   - **`Proj xG` (`λ_H–λ_A`) is hidden** on the collapsed/public card.
   - **Raw API status `TIMED` is removed** from upcoming fixtures (clean kickoff date/time in the top bar; the center badge shows `VS` without `TIMED` underneath). Meaningful statuses remain visible where applicable: e.g., `LIVE` / `IN_PLAY` and `FT` for finished matches (instead of raw `FINISHED`).
   - **`Floor–Ceil` text is hidden** on collapsed cards.
   - **`Short Rest (PL/CL): X.Xd` is simplified** to a clean **`Short Rest`** visual badge (no `(PL/CL)` scope text and no decimal day count).
   - **`Squad Avail: XX%` is removed**. A clean **"Key Player Out"** badge component/slot is scaffolded in its place, returning `null` (completely hidden) when no key absences are provided—zero "coming soon" or placeholder clutter.
   - **5-Level Underlying Form Indicator** replaces `Form X` text for both home and away teams:
     - Renders 5 rising signal/momentum bars (visually distinct from circular W/D/L result dots), with the raw numeric score hidden.
     - Mapped to 5 centered threshold bands on `form_score` (0–100):
       - Level 1 (Very Low): `< 35`
       - Level 2 (Low): `35–44.99` (i.e., `>= 35 && < 45`)
       - Level 3 (Neutral): `45–54.99` (i.e., `>= 45 && < 55`)
       - Level 4 (Strong): `55–64.99` (i.e., `>= 55 && < 65`)
       - Level 5 (Elite): `>= 65`
     - Includes an accessible **hover + tap/focus tooltip** (via a subtle info trigger or interactive button with `aria-describedby` / `aria-expanded`) explaining in plain English that form measures underlying performance (chances created vs. conceded) regardless of match results. Clicking/tapping toggles cleanly on mobile without breaking layout; `Escape` or outside click closes it.
   - **Probability Bar** (`Home %` / `Draw %` / `Away %`) remains unchanged.
   - **Expand Toggle Button** is shortened to **"Matchup & Form"** (when collapsed) / **"Hide Matchup & Form"** (when expanded), fitting cleanly on mobile and desktop. H2H is deferred from the label and UI.

3. **Expanded Card ("Matchup & Form")**
   - Shows the existing 4-row **Directional Tactical Clash Breakdown** with `MomentumMeter`.
   - Below the tactical breakdown, displays **Last 5 Premier League Games** for both home and away teams using finished `2026/2027` rows from `public.fixtures`:
     - Ordered **oldest-to-newest** (left-to-right), so the rightmost pill is the most recent match.
     - Filtered **strictly prior to that fixture's `utc_date` / `kickoff`** so past gameweek cards stay historically accurate.
     - Renders compact **W / D / L** pills with WCAG-compliant Light and Dark mode colors.
     - Each pill provides an accessible **hover + tap/focus tooltip** showing the match **scoreline, opponent name, and venue (`H` / `A`)** (e.g., `W 2–1 vs Arsenal (H)`).
     - Edge cases:
       - Fewer than 5 finished prior matches (early season): renders only the actual available pills (no fake/padded dots).
       - Zero finished prior matches (e.g., GW 1): displays a clean, subtle empty label such as `No prior PL matches yet`.
   - The expanded card footer no longer displays `Model: v2.2-dc-free`, `Rest Scope: PL/CL`, or `Chaos Rating: XX.X`.

## Technical Notes

### 1. Backend Form Calculation (`scripts/compute_tactical_profiles_v2.py`)
- Current state (verified):
  - `FORM_WINDOW = 8`, `FORM_DECAY = 0.85`, `FORM_PRIOR_K = 3.0`.
  - Per-match score `s_i` currently blends `0.45 * pts + 0.55 * xg_score`, falling back to `pts` when xG is missing ([compute_tactical_profiles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py#L305-L324)).
- **Confirmed non-impact on match probabilities:** In [sync_upcoming_predictions_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/sync_upcoming_predictions_v2.py#L346-L392), `hp["form_score"]` and `ap["form_score"]` are only written to `home_form` / `away_form` and are **never** passed into `predict_match(...)`. Updating `form_score` does **not** change Dixon-Coles `prob_home`, `prob_draw`, `prob_away`, `lambda_home`, or `lambda_away`.
- Required update in [compute_tactical_profiles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py):
  - Set `FORM_WINDOW = 5`.
  - Build the form series strictly from rows where both `expected_goals` and `expected_goals_conceded` are non-null (skip matches missing xG/xGA—do **not** fall back to `pts`).
  - Set per-match score purely to `xg_score = _map_linear(xg - xga, -2.5, 2.5, 0.0, 100.0)` (no `pts` blend).
  - Keep existing recency weighting (`FORM_DECAY = 0.85`) and shrinkage toward neutral `50.0` (`FORM_PRIOR_K = 3.0`) over the last `min(len(xg_perf_scores), 5)` matches; if zero xG rows exist for a team, default to `50.0`.
  - Keep all validation checks (`0.0 <= form_score <= 100.0`) and DB schema intact.
  - Note: [MatchMetricsTable.tsx](file:///d:/Projects/Football-Data-Visualizer/components/matches/MatchMetricsTable.tsx#L92-L93) on `/matches` reads `pred?.home_form ?? hTac?.form_score` and will automatically reflect the updated xG-only `form_score` without needing changes to `/matches`.

### 2. Data Loading (`app/v2/page.tsx`)
- **Preserve backend contracts:**
  - Keep `const MODEL_VERSION = 'v2.2-dc-free'` and `.eq('model_version', MODEL_VERSION)` filtering in both Supabase queries.
  - Keep all columns in `V2_PREDICTION_SELECT` and `V2_PROFILE_SELECT` intact (ready for the future private Admin Interrogation view; do **not** drop DB columns or alter SQL schema).
- **Load finished 2026/2027 fixtures for Last 5 PL Results:**
  - Add a parallel Supabase query in `fetchFullDataset()` against `public.fixtures` selecting `id, season, matchday, kickoff, status, home_team_id, away_team_id, home_score, away_score` where `status = 'FINISHED'` and `season = '2026/2027'` (or derive the active season string dynamically from the loaded `match_predictions_v2` rows' `season` field / match `season`, defaulting safely to `2026/2027`), ordered by `kickoff` ascending.
  - Build a lightweight lookup map of `team_id -> team_name` (from `profilesById` / `v2Predictions`) so opponent names display cleanly in tooltips without an extra query.
  - Derive a pure helper function (e.g., `getLastFiveResults(fixtures, teamId, beforeUtcDate, teamNameById)`) that filters to finished fixtures involving `teamId` with `kickoff < beforeUtcDate` and non-null `home_score`/`away_score`, takes the last 5, and returns typed items in **oldest-to-newest** order:
    ```ts
    export interface RecentMatchResult {
      fixtureId: number;
      result: 'W' | 'D' | 'L';
      scoreline: string; // e.g. "2–1" from team's perspective or "GF–GA"
      opponent: string;
      venue: 'H' | 'A';
      kickoff: string;
    }
    ```
  - Pass `homeRecentResults`, `awayRecentResults`, and optional `homeKeyAbsences?: string[]` / `awayKeyAbsences?: string[]` (currently omitted/`undefined`) to `V2MatchCard`.

### 3. UI Component Updates (`components/models/V2MatchCard.tsx`)
- **Status label helper (`getPublicStatusLabel(status)`):**
  - `TIMED` / `SCHEDULED` → `null` (hide label under `VS`).
  - `FINISHED` → `'FT'`.
  - `IN_PLAY` / `LIVE` → `'LIVE'`.
  - `PAUSED` → `'HT'` (or `'LIVE'`).
  - `POSTPONED` / `CANCELLED` / `SUSPENDED` → readable uppercase label if encountered.
- **`UnderlyingFormBars` sub-component:**
  - Maps `formScore` to integer level `1..5` using the centered bands: `<35 → 1`, `35–<45 → 2`, `45–<55 → 3`, `55–<65 → 4`, `>=65 → 5`.
  - Renders 5 rising vertical bars (increasing height, visually distinct from circular W/D/L dots), with WCAG-compliant Light/Dark active & inactive colors and `role="img"` / descriptive `aria-label` (without exposing raw numbers).
  - Includes an interactive info trigger (`button` with `type="button"`) providing a **hover + focus + click/tap tooltip** explaining in plain English that form measures underlying performance (chances created vs. conceded) regardless of match results.
- **`KeyPlayerOutBadge` scaffold sub-component:**
  - Accepts `absences?: string[] | null`.
  - Returns `null` when `!absences || absences.length === 0`.
  - Styled cleanly (rose/amber alert pill matching existing design tokens) for when the future Key Players Registry supplies real data.
- **`RecentFormStrip` sub-component (expanded card):**
  - Renders the home and away Last 5 PL Games lists side-by-side on desktop (stacked cleanly on mobile).
  - Oldest-to-newest order (left-to-right), with each pill being a focusable/tappable `<button type="button">` showing `W` / `D` / `L` and opening an accessible tooltip with `scoreline`, `opponent`, and `(H)`/`(A)`.
- **Removed/hidden elements from public `V2MatchCard` JSX:**
  - `Proj xG` badge (`lambda_home`–`lambda_away`)
  - `Floor {x} – Ceil {y}` text
  - `Form {x}` numeric badge
  - `Squad Avail: XX%` badge
  - `(PL/CL): X.Xd` inside the `Short Rest` badge (renders `Short Rest` only)
  - Raw `TIMED` status label
  - Expanded card footer containing `Model: v2.2-dc-free`, `Rest Scope: PL/CL`, and `Chaos Rating: XX.X`

### 4. Out of Scope & Guardrails
- **No DB migrations / schema changes** and **no edits to `.env*` or `next.config.js`**.
- **No fake data:** Do not fabricate injuries/key players or mock H2H records.
- **Future Specs:** Key Players Registry, Historic H2H ingestion & UI, `/matches` or `/visualizer` cleanup, and Supabase-Auth-gated Admin Interrogation route.
- **Accessibility & Theme Parity:** All new badges, bars, and tooltips must meet WCAG AA contrast in both Light and Dark mode and work cleanly on mobile (`375px+`) and desktop.

## Acceptance Criteria

- [x] **Header & Public Copy:** `/v2` no longer displays the `DIXON-COLES V2 • V2.2-DC-FREE` pill, green pulsing dot, Dixon-Coles/model-version strings, or data-source names (FPL, Football-Data.co.uk, PL/CL) anywhere in the hero, Dynamic Forecast Notice, accuracy banner subtext, loading/empty states, or footer.
- [x] **Fan-Friendly Intro:** Hero description reads with plain-English copy explaining dynamic predictions based on real-world form, player availability, and tactical style.
- [x] **Collapsed Card Cleanup:** `Proj xG`, `Floor–Ceil`, `Form X` text, `Squad Avail: XX%`, and raw `TIMED` status are not rendered on `/v2` match cards; `Short Rest` renders cleanly without `(PL/CL)` or decimal days; `FT` and `LIVE` render for finished/live fixtures.
- [x] **Backend Data Preserved:** `app/v2/page.tsx` still filters by `model_version = 'v2.2-dc-free'` and retains existing columns in `V2_PREDICTION_SELECT` and `V2_PROFILE_SELECT`; no database schema or SQL files are modified.
- [x] **Pure xG/xGA Form Calculation:** `scripts/compute_tactical_profiles_v2.py` sets `FORM_WINDOW = 5`, computes `form_score` purely from `expected_goals - expected_goals_conceded` (zero `pts` blend), skips rows missing xG/xGA, keeps `0.0–100.0` bounds, and does not alter `predict_match(...)` probabilities in `scripts/sync_upcoming_predictions_v2.py`.
- [x] **5-Level Form Indicator & Tooltip:** Both home and away teams display 5 rising signal bars mapped strictly to `<35 / 35–<45 / 45–<55 / 55–<65 / >=65`, with the raw numeric score hidden and a working hover + tap/focus tooltip explaining underlying performance in plain English.
- [x] **Key Player Out Scaffold:** `KeyPlayerOutBadge` is wired into `V2MatchCard.tsx` and renders `null` (invisible, no placeholder copy) when no key absences are provided.
- [x] **Expand Toggle Label:** Toggle button reads `"Matchup & Form"` (collapsed) / `"Hide Matchup & Form"` (expanded) with no H2H label and clean mobile/desktop wrapping.
- [x] **Expanded Card Footer Cleanup:** `Model: v2.2-dc-free`, `Rest Scope: PL/CL`, and `Chaos Rating` are removed from the expanded public card view.
- [x] **Live Last 5 PL Results:** Expanded card displays finished `2026/2027` rows from `public.fixtures` strictly prior to the fixture's kickoff date, ordered oldest-to-newest (left-to-right), with W/D/L pills (zero fake/padded dots for `<5` games) and accessible hover + tap/focus tooltips showing scoreline, opponent, and `(H)`/`(A)`.
- [x] **Light/Dark & Responsive Quality:** Visual contrast meets WCAG AA in both Light and Dark modes, and tooltips/strips do not overflow or clip on mobile (`375px`) or desktop viewports.
- [x] **Type Safety & Build:** `tsc --noEmit` (or `npm run build`) and any Python unit checks on `compute_tactical_profiles_v2.py` pass without errors.

## Dev Handoff

### Files Modified
- [compute_tactical_profiles_v2.py](file:///d:/Projects/Football-Data-Visualizer/scripts/compute_tactical_profiles_v2.py) — Set `FORM_WINDOW = 5` and separated `xg_perf_scores` so `form_score` is computed purely from `_map_linear(xg - xga, -2.5, 2.5, 0.0, 100.0)` over rows with non-null `expected_goals` and `expected_goals_conceded` (zero `pts` blend, missing xG rows skipped, recency decay `0.85`, prior `k = 3.0` toward `50.0`). Dominance (`d_list`) and event volume (`e_list`) series remain unchanged.
- [V2MatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx) — Removed `Proj xG`, `Floor–Ceil`, `Form X`, `Squad Avail: XX%`, `(PL/CL): X.Xd`, raw `TIMED` status, and the expanded footer (`Model`, `Rest Scope`, `Chaos Rating`). Added `getPublicStatusLabel`, `UnderlyingFormBars` (5 rising bars + hover/focus/tap tooltip with `Escape`/outside-click dismissal), `KeyPlayerOutBadge` (returns `null` when empty), `RecentFormStrip` + `ResultPill` (oldest-to-newest W/D/L pills with accessible tooltips), and renamed toggle to `"Matchup & Form"` / `"Hide Matchup & Form"`. Removed `overflow-hidden` from the root card wrapper so tooltips never clip.
- [page.tsx](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx) — Preserved `MODEL_VERSION = 'v2.2-dc-free'`, `.eq('model_version', MODEL_VERSION)` filters, `V2_PREDICTION_SELECT`, and `V2_PROFILE_SELECT`. Added parallel `public.fixtures` query for finished `2026/2027` rows, `teamNameById` map, and `getLastFiveResults(...)` helper filtering strictly prior to each fixture's `utc_date`. Cleaned all public-facing hero, loading, empty/rebuilding, accuracy banner, Dynamic Forecast Notice, and footer copy.

### 20-Club Dry-Run `form_score` Distribution (`--dry-run`, zero Supabase writes)
Loaded 300 raw team-match rows across 20 clubs (15 PL matches & 15 xG matches each):

| Club | `form_score` | Bar Tier |
| --- | ---: | --- |
| Aston Villa FC | 65.36 | 5 (Elite, `>=65`) |
| Arsenal FC | 60.34 | 4 (Strong, `55–<65`) |
| Liverpool FC | 59.54 | 4 (Strong, `55–<65`) |
| Manchester City FC | 57.70 | 4 (Strong, `55–<65`) |
| Tottenham Hotspur FC | 56.98 | 4 (Strong, `55–<65`) |
| Brighton & Hove Albion FC | 55.78 | 4 (Strong, `55–<65`) |
| Leeds United FC | 54.93 | 3 (Neutral, `45–<55`) |
| Newcastle United FC | 52.17 | 3 (Neutral, `45–<55`) |
| Manchester United FC | 50.38 | 3 (Neutral, `45–<55`) |
| Brentford FC | 49.31 | 3 (Neutral, `45–<55`) |
| Hull City AFC | 48.98 | 3 (Neutral, `45–<55`) |
| Chelsea FC | 48.64 | 3 (Neutral, `45–<55`) |
| AFC Bournemouth | 47.92 | 3 (Neutral, `45–<55`) |
| Fulham FC | 46.52 | 3 (Neutral, `45–<55`) |
| Nottingham Forest FC | 46.47 | 3 (Neutral, `45–<55`) |
| Everton FC | 43.49 | 2 (Low, `35–<45`) |
| Sunderland AFC | 42.34 | 2 (Low, `35–<45`) |
| Crystal Palace FC | 40.83 | 2 (Low, `35–<45`) |
| Ipswich Town FC | 37.52 | 2 (Low, `35–<45`) |
| Coventry City FC | 37.34 | 2 (Low, `35–<45`) |

**Tier Spread:**
- Tier 1 (`<35`): 0 clubs
- Tier 2 (`35–<45`): 5 clubs
- Tier 3 (`45–<55`): 9 clubs
- Tier 4 (`55–<65`): 5 clubs
- Tier 5 (`>=65`): 1 club

### Verification & Guardrails
- `npx tsc --noEmit`: Passed (exit 0)
- `npm run build`: Passed (exit 0; `/v2` prerendered cleanly at `13 kB` / `183 kB` First Load JS)
- Python unit check on `compute_profiles_from_rows` (pure xG skipping missing-xG rows + 0-xG default `50.0`): Passed (`PASS: 81.25 50.0`)
- No writes to Supabase, no schema/config changes, no git commit/push performed.

### Patch Note (QA Tooltip Fixes)
- [V2MatchCard.tsx](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx):
  - **WCAG 1.4.13 Hover Gaps Closed:** Wrapped both tooltips in outer positioned containers using padding (`pt-2` on `UnderlyingFormBars`, `pb-1.5` on `ResultPill`) instead of margin (`mt-2` / `mb-1.5`) so moving the pointer from the trigger into the tooltip never triggers `onMouseLeave`.
  - **Fixed `onFocus` + `onClick` Race Condition:** Replaced `useTooltipDismiss` with `useTooltipState`, separating transient hover (`isHovered`), keyboard-only focus (`isFocused`, ignoring pointer-triggered focus via `pointerDownRef` + `:focus-visible`), and pinned click/tap state (`isPinned`). First click/tap pins the tooltip open; second click/tap, `Escape`, or outside `pointerdown` closes it cleanly.
- **Verification:** `npx tsc --noEmit` (exit 0); `npm run build` (exit 0; `/v2` at `13.2 kB` / `184 kB` First Load JS). No Supabase writes, commits, pushes, or archiving performed.
