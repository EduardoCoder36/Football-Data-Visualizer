# 006 — Trajectory Charts Rolling 8-Match Zoom

## Goal
Add a **Rolling 8** zoom option (showing the most recent 8 matchdays) alongside the existing **Season-to-Date** and **Full Season** views on `TrajectoryChart`, giving users a focused short-term form window in both **Comparison** and **Team Metrics** modes.

## User Flow
1. User navigates to the Visualizer page (`app/visualizer/page.tsx`) where `TrajectoryChart` renders.
2. In the chart header (replacing the previous binary zoom toggle button), the user sees a 3-way segmented control:
   - **Rolling 8**
   - **Season-to-Date** (default selected)
   - **Full Season**
3. **Selecting Rolling 8**:
   - **Comparison mode**:
     - X-axis zooms to `[Math.max(1, maxGW - 7), maxGW]`, where `maxGW` is the latest matchday played among the currently selected teams.
     - If fewer than 8 matchdays have been played (`maxGW < 8`), the window clamps to `[1, maxGW]` (or `[1, Math.max(1, maxGW)]`).
     - Plotted values remain cumulative season totals (PTS / GF / GA).
     - Y-axis auto-scales tightly to the visible `[min, max]` range across all selected teams within the active 8-match window (with a small padding buffer so top/bottom lines and football nodes are not clipped).
     - Header status label displays the active range (e.g., `Rolling 8: GW 15–22`).
   - **Team Metrics mode**:
     - X-axis zooms to `[Math.max(1, maxVisibleTeamMetricsGW - 7), maxVisibleTeamMetricsGW]`, clamping start at `1` if fewer than 8 matchdays are available.
     - Left and right Y-axes (`metricAxisConfig.leftDomain`, `metricAxisConfig.rightDomain`, and `singleMatchRightYDomain`) auto-scale to the visible values within the active 8-match window so short-term trends and per-match bars remain legible.
     - Header status label displays the active range (e.g., `Rolling 8: GW 15–22`).
4. **Switching between Season-to-Date and Full Season**:
   - **Season-to-Date** preserves the existing zoomed behavior (`GW 1` through current matchday).
   - **Full Season** preserves the existing full 38-matchday view (`GW 1–38`).
5. **Switching view modes or teams**:
   - The selected zoom mode persists when toggling between **Comparison** and **Team Metrics**, or when changing selected teams/metrics.
   - Changing zoom mode triggers a clean chart re-animation (`bounceAnimKey` and `seriesCoordsRef` reset) and updates X-axis `tickCount` appropriately (e.g., `<= 8` ticks in Rolling 8 so every matchday in the window is cleanly labeled without duplicate/fractional ticks).

## Technical Notes
- **Primary File**: `components/analytics/TrajectoryChart.tsx`
- **State & Types**:
  - Replace `const [isZoomed, setIsZoomed] = useState(true)` with a typed zoom state:
    `type TrajectoryZoomMode = "rolling_8" | "season_to_date" | "full_season";`
    defaulting to `"season_to_date"`.
  - Include `zoomMode` in the `useEffect` dependency array that resets `seriesCoordsRef.current = {}` and increments `bounceAnimKey`.
- **Domain & Filtering Calculations**:
  - **Comparison mode**:
    - Compute `comparisonXDomain`:
      - `rolling_8`: `[Math.max(1, maxComparisonGamesPlayed - 7), Math.max(1, maxComparisonGamesPlayed)]`
      - `season_to_date`: `[1, Math.max(5, Math.min(38, maxComparisonGamesPlayed + 1))]`
      - `full_season`: `[1, 38]`
    - Compute `comparisonYDomain` for `rolling_8` by scanning `comparisonChartData` rows within `[xStart, xEnd]` across all `selectedTeamIds` to find `[visibleMin, visibleMax]`, adding small integer padding (e.g., `Math.max(0, visibleMin - pad)` to `visibleMax + pad`) while ensuring non-zero span when `visibleMin === visibleMax`.
    - When rendering data/lines/dots in `rolling_8`, filter or slice `comparisonChartData` (or guard `renderFootballNode` / `domain` with `allowDataOverflow={true}` and line-draw bounds) so points outside `[xStart, xEnd]` do not distort the SVG path or travelling football animation.
  - **Team Metrics mode**:
    - Compute `teamMetricsXDomain`:
      - `rolling_8`: `[Math.max(1, maxVisibleTeamMetricsGW - 7), Math.max(1, maxVisibleTeamMetricsGW)]`
      - `season_to_date`: `[1, maxVisibleTeamMetricsGW]`
      - `full_season`: `[1, 38]`
    - Update `metricAxisConfig` (`leftDomain`, `rightDomain`) and `singleMatchRightYDomain` computations to derive min/max from the visible window `[xStart, xEnd]` when `zoomMode === "rolling_8"`.
- **UI & Styling**:
  - Replace the single zoom button in the chart header (`TrajectoryChart.tsx`) with a Tailwind-styled 3-button segmented control matching the existing `Comparison` / `Team Metrics` mode switcher styling (`bg-slate-900/80 border border-slate-800 rounded-xl p-1`, active pill highlighted).
  - Ensure no database schema, API route, or `.env*` files are modified (per `.agent/rules/splitpitch.md`).

## Acceptance Criteria
- [ ] `TrajectoryChart` displays a 3-way segmented control with options **Rolling 8**, **Season-to-Date**, and **Full Season**, with **Season-to-Date** selected by default.
- [ ] In **Comparison** mode with **Rolling 8** active, the X-axis spans `[max(1, maxGW - 7), maxGW]` based on the latest matchday played among selected teams, and plots cumulative season values.
- [ ] In **Comparison** mode with **Rolling 8** active, the Y-axis auto-scales to the visible min–max range within the 8-match window (with padding so lines/nodes are not clipped).
- [ ] In **Team Metrics** mode with **Rolling 8** active, the X-axis spans `[max(1, maxVisibleGW - 7), maxVisibleGW]` and the active Y-axis domain(s) auto-scale to the visible window.
- [ ] When fewer than 8 matchdays have been played (`maxGW < 8`), **Rolling 8** clamps the start of the X-axis to GW 1 without errors or empty negative gameweeks.
- [ ] Switching between **Rolling 8**, **Season-to-Date**, and **Full Season** updates the X-axis ticks cleanly (no fractional gameweek ticks), updates the header range label, and resets/replays the chart line-draw animation without console errors.
- [ ] Selected zoom mode persists when switching between **Comparison** and **Team Metrics** view modes or changing selected teams/metrics.
- [ ] `npm run build` / TypeScript typecheck passes with zero errors.
