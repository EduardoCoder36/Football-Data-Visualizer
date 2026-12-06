# 002 — Light-Mode Surface Softening & Predictions / Player Stats Card Polish

## Goal

Polish the Light-mode experience on `feat/splitpitch-ui-refresh` by addressing two visual issues identified during the light-mode review:

1. **Soften light-mode surfaces globally**: Tone down the overly bright summer-stadium light-mode backdrop/canvas into a calmer **muted summer-stadium mist** (slightly deeper sky-slate/sage canvas and softer sun glow) with crisper white card borders and subtle shadows so cards separate cleanly from the page background with less glare.
2. **Convert dark cards & panels on Predictions and Player Stats to adaptive Light/Dark styling**: Switch all dark-hardcoded match cards, player cards, filter bars, telemetry/attribute panels, SVG radar chart styling, and semantic rating/outcome badges across `/v2`, `/predictions`, `/players`, and `/players/[id]` to crisp light-mode styling when Light mode is active, while preserving their existing dark-mode appearance when Dark mode is active.

`/visualizer` cards and charts are intentionally out of scope for this pass (the route only inherits the softened global light-mode canvas).

---

## User Flow

1. **Browsing in Light Mode (Global Canvas & Separation)**
   - A user opens SplitPitch in Light mode (`/` or any sub-route).
   - The summer-stadium backdrop renders with a calmer, slightly deeper sunlit sky-slate to soft sage-mist gradient and toned-down sun glow — keeping the daylight stadium atmosphere while eliminating glare.
   - White surface cards (`bg-white` / `bg-white/95`) stand out distinctly against the muted canvas thanks to crisp slate borders and subtle elevation shadows.

2. **Viewing Predictions (`/v2` and `/predictions`) in Light Mode**
   - Navigating to `/v2` (primary Predictions dashboard) or `/predictions` (legacy V1 Predictions view) displays light-mode filter/header panels, gameweek selector pills, model comparison toggle controls, and light-mode match prediction cards (`V2MatchCard`, `MatchPredictionCard`).
   - Expanding a `V2MatchCard` tactical breakdown or enabling **Model Comparison** reveals light-styled inner sub-panels, probability bars, confidence/chaos indicators, and readable semantic badges (e.g., Hit / Double Chance / Miss, Home/Draw/Away accents) tuned for WCAG AA contrast on light surfaces.
   - Loading, empty, and error states on both routes render in light-mode card/banner styling.

3. **Browsing Player Stats (`/players` and `/players/[id]`) in Light Mode**
   - Navigating to `/players` displays a light-mode directory filter bar (search input, position filter pills, club selector, pagination controls) and light-mode player cards (`PlayerDirectoryClient`) with crisp borders, readable position badges (`GKP`, `DEF`, `MID`, `FWD`), and light-contrast FM overall rating badges.
   - Clicking any player opens `/players/[id]`, where `PlayerHeroHeader`, `RadarChart`, `SeasonTelemetryCard`, `AttributeGrid`, and `RegenAvatar` containers all render as cohesive light-mode panels with high-contrast labels, subtle light grid rings on the SVG radar chart, and light-tuned FM attribute badges/bars.

4. **Switching to Dark Mode (Regression Safety)**
   - Toggling the header Theme Toggle to **Dark** mode immediately restores the existing floodlit `#0D1117` / `#161B22` backdrop and dark card/panel styling across `/`, `/v2`, `/predictions`, `/players`, and `/players/[id]` without visual regressions or unreadable text.

5. **Edge Cases**
   - **Mobile viewports (`375px`) & desktop (`1280px+`)**: All updated cards, filter bars, gameweek pills, and player detail grids maintain clean spacing, readable contrast, and zero horizontal overflow in both themes.
   - **Missing/null prediction or player data**: Fallback states (TBD dates, missing probabilities, unplayed fixtures, "Player Profile Not Found") remain clearly legible in both Light and Dark modes.
   - **Reduced motion (`prefers-reduced-motion: reduce`)**: Hover and theme transitions continue to respect reduced-motion preferences.

---

## Technical Notes

### Branch & Scope Constraints
- Implement on the existing feature branch `feat/splitpitch-ui-refresh` (do not commit directly to `main`).
- Follow `.agent/rules/splitpitch.md`: Next.js App Router, strict TypeScript, Tailwind CSS (`darkMode: 'class'`), no new third-party dependencies, and **no** changes to database schemas, Supabase migrations, `.env*`, or `next.config.js`.
- **Out of scope**: Do not refactor `/visualizer` cards or analytics charts (`app/visualizer/page.tsx`, `components/analytics/*`, `components/charts/*`); `/visualizer` only inherits the softened global light-mode canvas automatically.

### 1. Global Light-Mode Surface Softening
- [`styles/globals.css`](file:///d:/Projects/Football-Data-Visualizer/styles/globals.css):
  - Tone down `--sp-sky`, `--sp-canvas-light`, and `--sp-turf-tint` slightly (e.g., shifting from near-white `#F6FBF8` / `#E8F5FE` / `#EEF7F1` to a calmer daylight mist such as `#D4E7F5` / `#E7EFF0` / `#DCEBE3` or equivalent balanced muted tones) so pure/near-white cards visibly pop without glare.
  - Slightly strengthen `--sp-surface-light` opacity (e.g., `rgba(255, 255, 255, 0.94)`) and `--sp-border-light` contrast (e.g., `rgba(148, 163, 184, 0.45)` / `slate-300/80`) for clearer card separation.
- [`components/layout/StadiumBackdrop.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/layout/StadiumBackdrop.tsx):
  - Soften the light-mode base gradient (`from-[#DFF2FE] via-[#F4FBF8] to-[#E6F5EC]`) to match the muted summer-stadium mist palette.
  - Reduce the intensity/opacity of the warm yellow sun glow (`rgba(254, 249, 195, ...)`), keeping the summer-daylight stadium motif subtle and glare-free while keeping the Dark-mode backdrop unchanged.
- [`components/layout/SiteHeader.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/layout/SiteHeader.tsx) & [`app/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/page.tsx):
  - Verify header and Home page white cards have crisp borders (`border-slate-300/80` or `border-slate-200/90` with subtle shadow) against the softened canvas in Light mode; adjust borders/shadows if needed for consistent separation.

### 2. Predictions Routes (`/v2` & `/predictions`)
- [`app/v2/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/v2/page.tsx):
  - Convert dark-hardcoded control bars, gameweek selector strip/pills, model comparison toggle panel, summary banners, and loading/error/empty containers to light-first classes paired with `dark:` equivalents preserving current dark styling.
- [`components/models/V2MatchCard.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/models/V2MatchCard.tsx):
  - Replace hardcoded dark card/sub-panel backgrounds (`bg-neutral-900*`, `bg-zinc-900*`, `bg-slate-900*`), dark borders, and light-on-dark text classes with adaptive light-first + `dark:` variants (white/95 card surface, soft slate-50/100 inner stat wells, slate-200/300 borders, slate-900 primary text, slate-600 secondary text in Light mode; existing dark surfaces in Dark mode).
  - Tune probability bars, tactical delta/chaos badges, and comparison callouts for WCAG AA contrast in Light mode (e.g., `emerald-700`/`sky-700`/`amber-700`/`rose-700` text on soft tinted light backgrounds, with `dark:text-*-300/400` preserved).
- [`app/predictions/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/predictions/page.tsx) & [`components/models/MatchPredictionCard.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/models/MatchPredictionCard.tsx):
  - Convert gameweek pills, accuracy summary panel, and `MatchPredictionCard` surface/text/outcome badges (`✓ Hit`, Double Chance, Miss) to light-first + `dark:` variants.

### 3. Player Stats Routes (`/players` & `/players/[id]`)
- [`app/players/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/players/page.tsx) & [`components/player/PlayerDirectoryClient.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/PlayerDirectoryClient.tsx):
  - Convert search/filter bar, input/select fields, position tabs, pagination controls, and player directory cards to light-first + `dark:` styling.
  - Update `POSITION_BADGE_CLASSES` to use light-readable contrast (`amber-700`/`sky-700`/`emerald-700`/`rose-700` on soft light tints) with `dark:` overrides preserving current dark badge styling.
- [`lib/utils/fmRating.ts`](file:///d:/Projects/Football-Data-Visualizer/lib/utils/fmRating.ts):
  - Update `getFmBadgeClasses`, `getFmBarColorClass`, and `getFmOvrRingClasses` to emit light-first Tailwind classes paired with `dark:` classes so FM ratings (85+, 70–84, 55–69, <55) and OVR rings are legible on white cards while remaining unchanged in Dark mode.
- [`app/players/[id]/page.tsx`](file:///d:/Projects/Football-Data-Visualizer/app/players/[id]/page.tsx) and player detail components:
  - [`components/player/PlayerHeroHeader.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/PlayerHeroHeader.tsx): Light-mode hero panel surface, readable club/position metadata, and adaptive OVR ring.
  - [`components/player/RadarChart.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/RadarChart.tsx): Light-mode card container + Tailwind/CSS-driven SVG stroke/fill/label colors (`stroke-slate-300 dark:stroke-zinc-700`, readable axis labels and value pills in Light mode).
  - [`components/player/SeasonTelemetryCard.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/SeasonTelemetryCard.tsx): Light-mode card and inner stat tiles with crisp borders and contrast-tuned accents.
  - [`components/player/AttributeGrid.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/AttributeGrid.tsx): Light-mode category panels, attribute rows, progress bar tracks (`bg-slate-200 dark:bg-zinc-800`), and light-tuned FM badges.
  - [`components/player/RegenAvatar.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/player/RegenAvatar.tsx): Ensure avatar frame/background blends cleanly on both light and dark cards.

---

## Acceptance Criteria

- [ ] **Softened global light-mode canvas**: `styles/globals.css` and `components/layout/StadiumBackdrop.tsx` tone down the light-mode canvas/backdrop into a calmer muted summer-stadium mist (reduced glare/brightness compared to the prior `#DFF2FE`/`#F4FBF8` palette) while keeping the subtle daylight stadium motif and leaving Dark mode (`#0D1117` / `#161B22`) unchanged.
- [ ] **Clear card separation in Light mode**: White surface cards across `/`, `/v2`, `/predictions`, `/players`, and `/players/[id]` have distinct separation from the softened light canvas via crisp borders and subtle shadows.
- [ ] **`/v2` light-mode conversion**: All match cards (`V2MatchCard`, including expanded tactical details and Model Comparison panels), gameweek selectors, filter/toggle bars, and loading/error/empty states render in light-mode styling when Light mode is active, and retain dark-mode styling when Dark mode is active.
- [ ] **`/predictions` light-mode conversion**: All `MatchPredictionCard` cards, accuracy banners, gameweek selectors, and outcome badges (`Hit`, Double Chance, Miss) render in light-mode styling when Light mode is active, and retain dark-mode styling when Dark mode is active.
- [ ] **`/players` light-mode conversion**: The player directory filter bar (search input, position pills, club dropdown, pagination) and all player cards render in light-mode styling in Light mode and dark-mode styling in Dark mode.
- [ ] **`/players/[id]` light-mode conversion**: `PlayerHeroHeader`, `RadarChart` (container + SVG grid/labels), `SeasonTelemetryCard`, `AttributeGrid`, and `RegenAvatar` frames render in cohesive light-mode styling in Light mode and dark-mode styling in Dark mode.
- [ ] **Semantic badge & control contrast**: Position badges, FM attribute/OVR rating badges (`lib/utils/fmRating.ts`), probability bars, and filter/gameweek pills achieve legible WCAG AA contrast in both Light and Dark modes (no pale/pastel text on white backgrounds or dark text on dark surfaces).
- [ ] **Scope boundary respected**: `/visualizer` cards and charts are not refactored in this change (only inheriting the softened global light-mode backdrop).
- [ ] **Responsive & clean build**: Both Light and Dark modes render without horizontal overflow at `375px` (mobile) and `1280px+` (desktop) across `/`, `/v2`, `/predictions`, `/players`, and `/players/[id]`, and `npm run build` completes with zero TypeScript or Next.js build errors.
