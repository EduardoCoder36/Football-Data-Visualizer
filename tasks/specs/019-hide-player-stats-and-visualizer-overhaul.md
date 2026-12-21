# Spec 019: Hide Player Stats & Visualisations Overhaul (Pre-Launch Pass 1)

## Goal
Hide `Player Stats` from the public navigation and redirect direct visits non-destructively (preserving all underlying query and component code for future restoration), while overhauling the **Visualisations & Comparisons** (`/visualizer`) page to match SplitPitch's current Light/Dark WCAG AA design system, replace all official club crests with custom generated SVG badges, eliminate awkward native scrollbars, default multi-club comparison to **Side-by-Side** charts with a **shared Y-axis** (plus a `Combined` toggle), and ensure the **Rolling 8-Week** chart stops at least one matchweek slot short of the right edge.

> **Scope Guardrails:**
> - **No SQL / DDL migrations** and **no Python pipeline changes**.
> - **Do NOT modify** `/` (Home page), `/fpl-recommendations`, or add a Manager teaser.
> - **Zero-jargon public copy:** No internal DB table names (`match_raw_stats`, `relegated_replacements`) or pipeline internals in visible UI copy or tooltips.

---

## User Flow

### 1. Player Stats Hidden (Non-Destructive)
- Users browsing desktop or mobile navigation see **Home**, **Visualisations & Comparisons**, **Matches**, **Predictions**, and **FPL Recommendations** — `Player Stats` is no longer listed.
- Direct navigation to `/players`, `/players/[id]`, or `/player-stats` performs a server-side redirect to `/`.
- All existing player queries, components, and JSX remain intact in the repository behind a single `PLAYER_STATS_PUBLIC_ENABLED = false` constant so the section can be restored cleanly later.

### 2. Visualisations & Comparisons — Unified SplitPitch Shell
- Visiting `/visualizer` renders the unified SplitPitch Hero Card (season badge pill, cyan subtitle pill, `Visualisations & Comparisons` heading, plain-English description, and 3-item line-style legend card) over the global `<StadiumBackdrop />` in both Light Mode (default) and Dark Mode.
- Below the Hero Card sits the **Club Selector Card** displaying all 20 Premier League clubs as custom generated `<GenericTeamCrest />` badges in a clean responsive grid (`5 columns` on mobile, `10 columns` on desktop) with zero scrollbars.
- Below the Club Selector sits the **Trajectory Chart Card** with segmented Light/Dark controls for view mode (`Team Comparison` | `Team Metrics`), zoom window (`Rolling 8` | `Season-to-Date` | `Full Season`), comparison metric (`Points` | `Goals Scored` | `Goals Conceded`), and comparison layout (`Side-by-Side` | `Combined`).
- Below the chart sits the **Match-by-Match Results** card (when a single club is selected) displaying custom generated `<GenericTeamCrest />` badges for all opponents (current season, last season same week, and equivalent fixture), zero nested vertical scrollbar on desktop, and clean thin horizontal scrolling only on narrow mobile viewports.

### 3. Team Comparison — Side-by-Side Default & Shared Y-Axis
- Comparing 2 clubs defaults to **Side-by-Side** mode (`lg:grid-cols-2` on desktop, cleanly stacked on mobile).
- Both Side-by-Side charts share the **exact same numeric Y-axis `[min, max]` domain and tick values** across `Rolling 8`, `Season-to-Date`, and `Full Season` so curves are visually honest and directly comparable.
- Clicking **Combined** cleanly overlays both clubs onto a single chart using the same shared Y-axis scale; clicking **Side-by-Side** switches back immediately.
- When 2 clubs are selected, the Results section prompts the user to pick one club and provides quick one-click club buttons with custom SVG badges.

### 4. Rolling 8-Week Right-Edge Buffer
- In `Rolling 8` mode (both Comparison and Team Metrics), the X-axis domain extends to `endGW + 1` while plotted data and axis ticks stop at `endGW`, combined with explicit X-axis right padding (`padding={{ left: 12, right: 16 }}`), guaranteeing at least one full matchweek slot of breathing room before the right edge on both desktop and mobile.

---

## Technical Notes
- **Hidden Player Stats & Redirects:**
  - `components/layout/SiteHeader.tsx`: Remove `{ href: '/players', label: 'Player Stats', shortLabel: 'Player Stats' }` from `NAV_LINKS`.
  - `app/players/page.tsx` & `app/players/[id]/page.tsx`: Guard with `const PLAYER_STATS_PUBLIC_ENABLED = false;` calling `redirect('/')`, preserving existing page code below.
  - `app/player-stats/page.tsx`: Lightweight server redirect alias calling `redirect('/')`.
- **Theme-Aware Club Colors & Scrollbar Styling:**
  - `constants/teamColors.ts`: Add `TEAM_COLORS_LIGHT` and `getAccessibleTeamColor(teamId, index, isDark)` so pale clubs (e.g., Newcastle `#F1F5F9` → `#1E293B`, Tottenham `#38BDF8` → `#132257`, Wolves `#FDB913` → `#B45309`) maintain WCAG AA contrast on Light Mode chart surfaces.
  - `styles/globals.css`: Add `.sp-thin-scrollbar` with theme-adaptive `scrollbar-color` / `scrollbar-width: thin` and `@supports not (scrollbar-color: auto)` WebKit fallback.
- **Visualisations & Comparisons Components:**
  - `app/visualizer/page.tsx`: Drop `crest_url` query and `crestUrl` mapping; adopt SplitPitch `max-w-7xl` shell, Hero Card with ambient blurs & 3-item line legend, Light/Dark loading state, and single-team quick-select prompt.
  - `components/analytics/TeamSelectorBar.tsx`: Replace `overflow-x-auto` horizontal strip with responsive 5-col mobile / 10-col desktop grid using `<GenericTeamCrest />` and Light/Dark WCAG AA styling.
  - `components/charts/MetricToggle.tsx`: Convert to Light/Dark segmented pill control (`Points` | `Goals Scored` | `Goals Conceded`).
  - `components/charts/TeamMetricChips.tsx`: Theme-aware interactive metric chips with WCAG AA Light Mode contrast.
  - `components/analytics/TrajectoryChart.tsx`: Theme-aware chart chrome/grid/axes/tooltips/football nodes via `useTheme()`, `comparisonLayout` (`'side_by_side'` default | `'combined'`), shared numeric `computeSharedNumericYAxis` for all zoom modes, Rolling 8 `+1` trailing X-axis buffer slot in both Comparison and Team Metrics modes, and jargon-free copy.
  - `components/analytics/FixtureResultsTable.tsx`: Shared `supabase` client, fetch `(id, name, short_name, tla)` instead of `crest_url`, render `<GenericTeamCrest />` instead of `<img>`, remove `max-h-[600px] overflow-y-auto` scroll trap, desktop scroll-free table (`lg:overflow-x-visible`), mobile-only `.sp-thin-scrollbar` horizontal scroll, and Light/Dark WCAG AA styling.

---

## Acceptance Criteria (Gherkin)

```gherkin
Feature: Hide Player Stats & Visualisations Overhaul (Pre-Launch Pass 1)

  Scenario: Player Stats is removed from navigation and redirects cleanly
    Given a user loads any public page on desktop or mobile
    Then "Player Stats" does not appear in the primary or mobile navigation
    When a user requests "/players", "/players/1", or "/player-stats"
    Then the server responds with a redirect to "/"
    And the underlying Player Stats query and UI code remain preserved in the repository

  Scenario: Official club crests are completely absent from Visualisations and public pages
    Given a user views "/visualizer" including the Club Selector and Match-by-Match Results table
    Then every club crest renders via the custom SVG GenericTeamCrest component
    And zero official Premier League crest URLs or crest <img> tags exist on "/visualizer", "/matches", "/v2", or "/fpl-recommendations"

  Scenario: Unified SplitPitch shell and scrollbar cleanup in Light and Dark modes
    Given a user views "/visualizer" at 1440x900 in Light Mode and Dark Mode
    Then the page renders the SplitPitch Hero Card over the subtle StadiumBackdrop
    And text, chart axes, gridlines, tooltips, and table rows meet strong WCAG AA contrast in both themes
    And the Club Selector grid, chart cards, and Match-by-Match Results table show zero awkward native scrollbars on desktop

  Scenario: Comparison mode defaults to Side-by-Side with identical shared Y-axis and Combined toggle
    Given a user selects 2 Premier League clubs in Team Comparison mode
    Then the layout defaults to Side-by-Side (2-column grid on desktop, stacked on mobile)
    And both Side-by-Side charts display identical Y-axis minimum, maximum, and tick values across "Rolling 8", "Season-to-Date", and "Full Season"
    When the user clicks "Combined"
    Then both clubs render overlaid on a single chart using the same shared Y-axis scale
    When the user clicks "Side-by-Side"
    Then the view returns cleanly to two side-by-side charts

  Scenario: Rolling 8-Week chart stops at least one matchweek slot short of the right edge
    Given a user selects "Rolling 8" in Team Comparison (Side-by-Side or Combined) or Team Metrics mode
    Then the X-axis domain extends to at least endGW + 1 with explicit right padding
    And the final plotted matchweek point, marker, and tooltip never collide with or clip against the right edge on desktop or mobile

  Scenario: Mobile responsiveness without horizontal page overflow
    Given a user views "/visualizer" at 390x844
    Then document horizontal overflow is zero (scrollWidth <= innerWidth)
    And Side-by-Side charts stack vertically with legible labels and identical Y-axis bounds
    And the Match-by-Match Results table scrolls cleanly only within its own table region

  Scenario: Zero jargon and clean production build
    Given a user inspects "/visualizer" copy and tooltips
    Then zero internal database names ("match_raw_stats", "relegated_replacements") or "NaN"/"undefined" values appear
    And "npx tsc --noEmit" and "npm run build" exit cleanly with code 0
```
