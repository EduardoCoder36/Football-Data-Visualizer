# 001 — SplitPitch UI Refresh & Summer Stadium Rebrand

## Goal

Rebrand the application to **SplitPitch** (*"Every matchday, measured against history"*) and refresh the UI to feel brighter, welcoming, and evocative of being inside a football stadium on a clear summer's day — inspired by classic Football Manager cover aesthetics without sacrificing clarity or data readability.

Specifically, this feature delivers:
- **System-aware Light & Dark theming** with a non-intrusive theme toggle (respecting `prefers-color-scheme` on first visit, defaulting to Light when no preference is set, and persisting manual choices in `localStorage`).
- **Lightweight CSS/SVG summer stadium atmosphere** (sunlit sky-to-pitch gradients, subtle turf/pitch geometry, and crisp frosted surfaces in Light mode; cohesive floodlit `#0D1117` / `#161B22` night-stadium atmosphere in Dark mode).
- **SplitPitch brand identity** extracted from the brand hero sheet: the top-left split pitch/analytics icon as a crisp SVG logo and favicon, brand palette tokens (`#00C853` Analytics Green, `#00D2FC` Baseline Cyan, `#0D1117` Pitch Black, `#161B22` Dark Stadium, plus bright daylight counterparts), and paired **Light** and **Dark** hero card treatments.
- **Redesigned Home Page (`/`)** featuring the SplitPitch logo and tagline, a short welcoming beta/updates notice with a `hello@splitpitch.co.uk` feedback link, three active primary feature links (**Visualisations & Comparisons**, **Predictions**, **Player Stats**), and four roadmap placeholder cards (**FPL Recommendations**, **Blog**, **Create Your Own Model**, **Manage Your Club**).
- All implementation work performed on a **new Git branch** (e.g., `feat/splitpitch-ui-refresh`).

---

## User Flow

1. **First Visit & Automatic Theme Resolution**
   - A user opens SplitPitch (`/`).
   - Without prompting for any permissions, an inline theme initialization script checks `localStorage` for a saved preference; if none exists, it inspects `window.matchMedia('(prefers-color-scheme: dark)')` and defaults to **Light** mode if no dark preference is detected.
   - The page renders immediately in the resolved theme without a jarring dark-to-light flash (FOUC).

2. **Viewing the Summer Stadium Home Page (`/`)**
   - In **Light mode**, the user is greeted by a bright, airy "clear summer's day inside a stadium" CSS/SVG backdrop (soft sunlit sky transitioning toward subtle pitch-turf greens and faint geometric pitch markings) behind clean, high-contrast translucent cards.
   - In **Dark mode**, the backdrop shifts to a floodlit night-stadium aesthetic built on the brand sheet's `#0D1117` (Pitch Black) and `#161B22` (Dark Stadium) palette with `#00C853` and `#00D2FC` accents.
   - **Header / Top Bar**: Displays the SplitPitch top-left icon logo + **SPLIT PITCH** wordmark (linking to `/`), quick navigation links, and a **Light / Dark theme toggle** button.
   - **Hero Card (Light & Dark Variants)**: Features the SplitPitch logo, wordmark, tagline (*"Every matchday, measured against history"*), and a clean split-pitch / cumulative analytics visual inspired by the brand hero card, styled natively for both Light and Dark themes.
   - **Welcome & Feedback Banner**: A compact, friendly note letting visitors know SplitPitch is actively evolving and constantly being updated, inviting feedback and suggestions via a clickable `hello@splitpitch.co.uk` (`mailto:hello@splitpitch.co.uk`) link.
   - **Active Feature Cards (Primary Navigation)**:
     - **Visualisations & Comparisons** → navigates to `/visualizer`
     - **Predictions** → navigates to `/v2`
     - **Player Stats** → navigates to `/players`
   - **Coming Soon / Placeholder Cards**:
     - Four clearly labelled roadmap cards (**FPL Recommendations**, **Blog**, **Create Your Own Model**, **Manage Your Club**) displaying a subtle "Coming Soon" badge, brief teaser copy, and non-clickable / disabled styling so users understand they are planned features rather than broken links.

3. **Switching Themes**
   - Clicking the theme toggle in the header immediately switches between Light and Dark modes, updates the `dark` class on `<html>`, swaps the hero card and stadium backdrop styling, and saves the user's choice to `localStorage`.
   - Reloading or navigating to another route preserves the selected theme.

4. **Navigating to Sub-Pages**
   - Clicking **Visualisations & Comparisons** (`/visualizer`), **Predictions** (`/v2`), or **Player Stats** (`/players`) loads the corresponding tool with the shared SplitPitch header/branding intact and readable contrast in the active theme (no broken text-on-background collisions).

5. **Edge Cases**
   - **Reduced motion (`prefers-reduced-motion: reduce`)**: Any subtle background shimmer or hover transitions respect reduced-motion preferences.
   - **Mobile & narrow viewports**: Header, hero card, welcome notice, active feature grid, and placeholder grid stack cleanly without horizontal overflow.
   - **Legacy route `/predictions`**: Remains accessible via direct URL (no route deletion), even though the primary Home page Predictions link points to `/v2`.

---

## Technical Notes

### Git Branching
- Create and switch to a dedicated feature branch before making any code edits (e.g., `git checkout -b feat/splitpitch-ui-refresh`). Do not commit directly to `main`.

### Brand Assets & Design Tokens
- **Reference brand sheet**: Extracted from the uploaded SplitPitch brand sheet:
  - **Logo mark**: Recreate the **top-left icon** from the 4-icon grid (rounded square containing a diagonally split green pitch on the upper-left and a dark/cyan-grid analytics line chart with upward green & cyan trajectories on the lower-right) as a reusable React SVG component (`components/brand/SplitPitchLogo.tsx`) and static SVG favicon (`app/icon.svg`).
  - **Tagline**: `Every matchday, measured against history`
  - **Dark palette tokens**:
    - Pitch Black: `#0D1117`
    - Dark Stadium: `#161B22`
    - Analytics Green: `#00C853`
    - Baseline Cyan: `#00D2FC`
    - Data White: `#FFFFFF`
  - **Light palette tokens (daytime summer stadium)**:
    - Sunlit Sky / Canvas: soft sky-blue to crisp off-white gradient (e.g., `#E8F5FE` → `#F6FBF8` → `#EEF7F1`)
    - Surface Cards: bright translucent white (`bg-white/85` with subtle border `border-slate-200/80` and soft shadow)
    - Primary Ink: deep slate/pitch charcoal (`#0F172A` / `#1E293B`) for WCAG AA contrast
    - Accents: `#00A846` / `#00C853` (Analytics Green) and `#0284C7` / `#00B8E6` (Baseline Sky/Cyan) tuned for light-background legibility.

### Files & Component Structure
- `tailwind.config.js`: Enable `darkMode: 'class'` and optionally register SplitPitch brand color tokens under `theme.extend.colors`.
- `styles/globals.css`: Replace hardcoded dark `html, body` background/text colors (`#09090b` / `#f4f4f5`) with CSS custom properties or Tailwind light/dark classes so both themes render cleanly.
- `app/layout.tsx`:
  - Update `metadata` (`title`: `SplitPitch — Every matchday, measured against history`, updated `description`).
  - Remove hardcoded `className="dark"` on `<html>` (add `suppressHydrationWarning`).
  - Include a minimal, non-blocking inline script in `<head>` to set the `dark` class before hydration based on `localStorage` or `prefers-color-scheme` (defaulting to light).
  - Wrap `{children}` with a `ThemeProvider` (`components/theme/ThemeProvider.tsx`) and shared `StadiumBackdrop` (`components/layout/StadiumBackdrop.tsx`) + `SiteHeader` (`components/layout/SiteHeader.tsx`).
- `app/icon.svg`: Static SVG favicon matching the top-left SplitPitch icon.
- `components/brand/SplitPitchLogo.tsx`: Crisp, scalable SVG implementation of the top-left icon + optional `SPLIT PITCH` wordmark lockup (supporting Light and Dark variants).
- `components/brand/SplitPitchHeroCard.tsx`: Styled hero card component inspired by the attached brand sheet, featuring both a **Light** (daytime summer stadium) and **Dark** (`#0D1117` / `#161B22`) visual treatment with the split-pitch + cumulative points delta motif.
- `components/layout/StadiumBackdrop.tsx`: Lightweight pure CSS/SVG background component rendering a clear summer's day stadium atmosphere in Light mode (sunlit sky glow, subtle stadium arc/horizon, faint pitch lines) and floodlit night-stadium atmosphere in Dark mode.
- `components/layout/SiteHeader.tsx`: Shared top bar with `SplitPitchLogo`, primary links (`Visualisations & Comparisons`, `Predictions`, `Player Stats`), and a `ThemeToggle` button (`components/theme/ThemeToggle.tsx`).
- `app/page.tsx`:
  - Replace the current dark-only portal layout with the refreshed SplitPitch Home page:
    1. `SplitPitchHeroCard` (logo, `SPLIT PITCH` title, *"Every matchday, measured against history"* tagline, Light/Dark visual treatment).
    2. Compact **Welcome & Feedback** callout mentioning ongoing updates and linking `hello@splitpitch.co.uk` (`mailto:hello@splitpitch.co.uk`).
    3. **Active Feature Grid** (3 prominent cards):
       - **Visualisations & Comparisons** (`/visualizer`)
       - **Predictions** (`/v2`)
       - **Player Stats** (`/players`)
    4. **On the Pitch Next / Roadmap Grid** (4 placeholder cards with "Coming Soon" badges, non-navigable):
       - **FPL Recommendations**
       - **Blog**
       - **Create Your Own Model**
       - **Manage Your Club**
    5. Refreshed SplitPitch footer.
- **Sub-pages (`app/visualizer/page.tsx`, `app/v2/page.tsx`, `app/players/page.tsx`, `app/players/[id]/page.tsx`, `app/predictions/page.tsx`)**:
  - Ensure outer wrappers do not force `bg-neutral-950` over the Light theme layout, or apply clean `dark:` variants where needed so navigating from the refreshed Home page feels cohesive and readable in both modes.

### Constraints & Guardrails
- Follow `.agent/rules/splitpitch.md`: Next.js App Router, strict TypeScript, Tailwind CSS, no unnecessary third-party UI/theme dependencies (implement lightweight React context + `localStorage` + `matchMedia` directly).
- Do **not** modify any database schemas, Supabase migrations, `.env*`, or `next.config.js`.
- Keep all styling and background assets lightweight (CSS/SVG only — no heavy raster stadium photos).

---

## Acceptance Criteria

- [ ] Work is committed on a **new Git branch** (not `main`).
- [ ] `app/layout.tsx` metadata and visible branding are updated to **SplitPitch** with the tagline *"Every matchday, measured against history"*.
- [ ] The **top-left icon** from the 4-icon brand sheet is recreated as a crisp SVG logo (`SplitPitchLogo`) and used in the header, hero card, and site favicon (`app/icon.svg`).
- [ ] A **Light / Dark theme toggle** is available in the header, respects OS `prefers-color-scheme` on first visit without permission prompts, defaults to **Light** when no preference is set, persists manual selection across reloads via `localStorage`, and avoids FOUC on load.
- [ ] The background uses a lightweight **CSS/SVG summer stadium** aesthetic in Light mode (bright, clear summer's day sky and subtle pitch geometry) and a cohesive dark-stadium (`#0D1117` / `#161B22`) aesthetic in Dark mode, with no heavy raster background images.
- [ ] The Home page (`/`) renders a **SplitPitch Hero Card** with both a **Light** version and a **Dark** version derived from the brand sheet's palette and visual motif.
- [ ] The Home page (`/`) includes a concise **welcome message** stating the site is constantly being updated and welcoming feedback/suggestions with a working `mailto:hello@splitpitch.co.uk` link.
- [ ] The Home page (`/`) presents the 3 active primary links with exact labels and destinations:
  - **Visualisations & Comparisons** → `/visualizer`
  - **Predictions** → `/v2`
  - **Player Stats** → `/players`
- [ ] The Home page (`/`) presents 4 clearly marked **Coming Soon** placeholder cards (non-broken / non-navigable):
  - **FPL Recommendations**
  - **Blog**
  - **Create Your Own Model**
  - **Manage Your Club**
- [ ] All primary links navigate without errors, and both Light and Dark modes maintain clear text contrast (WCAG AA) and responsive layout on mobile (`375px`) and desktop (`1280px+`) viewports.
- [ ] `npm run build` (TypeScript + Next.js production build) succeeds with zero errors.
