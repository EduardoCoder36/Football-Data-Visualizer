# 007 — Navigation Alignment & Prediction Matchweek Scroller

## Goal
Unify top-level page navigation into the sticky `SiteHeader` (including an explicit `Home` button), remove redundant in-page breadcrumb/navigation bars across top-level feature pages, discontinue public access to Legacy V1 Predictions (`/predictions`), and auto-center the active/current matchweek in the `/v2` Predictions horizontal scroller so users no longer have to scroll from GW 1 to reach the current week.

## User Flow
1. **Unified Header Navigation**:
   - From any page (`/`, `/visualizer`, `/v2`, `/players`, `/players/[id]`), the user sees the sticky `SiteHeader` at the top with `Home` (`/`), `Visualisations & Comparisons` (`/visualizer`), `Predictions` (`/v2`), and `Player Stats` (`/players`), plus the theme toggle.
   - On desktop and mobile (375px+ without horizontal overflow), the active route is highlighted in `SiteHeader`.
   - Clicking `Home` (or the SplitPitch logo) returns the user to `/`.
2. **Clean Page Headers**:
   - `/visualizer`, `/v2`, and `/players` no longer render redundant in-page top sub-bars or breadcrumb trails (`← Home / ...` and right-side cross-links), keeping focus directly on each page's content.
   - `/players/[id]` retains its contextual breadcrumb (`Home / ← Player Stats / [Team] / [Player Name]`) so users can navigate back to the player directory or filter by that player's club.
3. **Legacy V1 Discontinuation**:
   - All navigation links to `/predictions` (Legacy V1) are removed from `/v2` and across the app.
   - Navigating directly to `/predictions` redirects to `/v2` (so any stale bookmarks or links land on the active Predictions experience).
   - Note: The `Dual-Model Comparison` toggle inside `/v2` (comparing V2 vs. V1 odds inline on match cards) remains unaffected unless explicitly removed in a separate task.
4. **Centered Matchweek Scroller on `/v2`**:
   - When `/v2` loads and resolves the earliest upcoming/live matchweek (`earliestUpcomingMatchday`), the horizontal matchweek pill scroller (`GW 1` – `GW 38`) automatically scrolls so the current/live matchweek pill is centered horizontally within the scroller container.
   - Clicking **Jump to Live Round (GW X) →** or clicking any matchweek pill smoothly scrolls that selected matchweek pill into the horizontal center of the scroller (clamped naturally at the start/end of the list).

## Technical Notes
- **Header (`components/layout/SiteHeader.tsx`)**:
  - Add `{ href: '/', label: 'Home', shortLabel: 'Home' }` as the first entry in `NAV_LINKS`.
  - Ensure active-state matching for `/` uses exact equality (`pathname === '/'`) rather than `startsWith('/')` so `Home` is not highlighted on sub-routes.
  - Verify mobile nav pill layout fits cleanly at 375px width with 4 items (`Home`, `Visualisations`, `Predictions`, `Player Stats`) without horizontal overflow.
- **In-Page Navigation Removal**:
  - `app/visualizer/page.tsx`: Remove the `Top Sub-bar` (`div` containing `← Home / Visualisations & Comparisons` and `Player Stats →`, `Predictions →`) and clean up any unused `Link` import.
  - `app/v2/page.tsx`: Remove the `Navigation Breadcrumbs & Top Bar` (`div` containing `← Home / Predictions (V2)` and `Player Stats →`, `Legacy V1 Predictions →`, `Visualisations →`) and clean up any unused `Link` import.
  - `app/players/page.tsx`: Remove the `Top Navigation Bar` (`header` containing `← Home / Player Stats & Squad Scouting` and `Predictions`, `Visualisations` links) and clean up any unused `Link` import.
  - `app/players/[id]/page.tsx`: Keep the existing `Top Breadcrumb Navigation` intact.
- **Discontinuing `/predictions`**:
  - `app/predictions/page.tsx`: Replace or redirect to `/v2` using Next.js `redirect('/v2')` from `next/navigation` (or remove the page and add a Next.js redirect; `redirect('/v2')` in `app/predictions/page.tsx` avoids modifying `next.config.js` per `.agent/rules/splitpitch.md`).
- **Matchweek Scroller Auto-Centering (`app/v2/page.tsx`)**:
  - Attach a `ref` to the horizontal scroller container (`overflow-x-auto`) and a `Map<number, HTMLButtonElement>` (or `ref` callback) for each matchweek button.
  - In a `useEffect` keyed on `selectedMatchday` and `availableMatchdays` (or after predictions load), scroll the active button into the horizontal center of the container using `scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })` (or `container.scrollTo({ left: targetLeft, behavior: 'auto' | 'smooth' })` using `auto` on initial load and `smooth` on subsequent user clicks so the initial render doesn't visibly sweep from GW 1).
- **Guardrails**:
  - Do not modify database schemas, Supabase tables, or `next.config.js` (per `.agent/rules/splitpitch.md`).

## Acceptance Criteria
- [ ] `SiteHeader` displays `Home`, `Visualisations & Comparisons` (mobile: `Visualisations`), `Predictions`, and `Player Stats` in both desktop and mobile navigation bars.
- [ ] `Home` in `SiteHeader` is highlighted only when `pathname === '/'`, and sub-routes highlight only their corresponding nav item.
- [ ] Mobile `SiteHeader` renders all 4 nav pills at 375px viewport width without horizontal page overflow.
- [ ] `/visualizer`, `/v2`, and `/players` no longer render in-page breadcrumb trails or redundant top navigation bars.
- [ ] `/players/[id]` still renders its contextual breadcrumb (`Home / ← Player Stats / [Team] / [Player Name]`).
- [ ] No links to `/predictions` remain anywhere in the UI, and visiting `/predictions` directly redirects to `/v2`.
- [ ] On `/v2`, initial page load positions the horizontal matchweek scroller with the current/live matchweek (`earliestUpcomingMatchday`) centered in view rather than starting at GW 1.
- [ ] Clicking any matchweek pill or "Jump to Live Round" on `/v2` smoothly centers the selected matchweek pill in the horizontal scroller.
- [ ] `npm run build` (or `next typegen && tsc --noEmit`) passes with zero TypeScript or lint errors.
