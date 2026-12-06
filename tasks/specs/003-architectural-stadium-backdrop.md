# 003 — Three-Zone Architectural Stadium Backdrop

## Goal

Upgrade [`components/layout/StadiumBackdrop.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/layout/StadiumBackdrop.tsx) on `feat/splitpitch-ui-refresh` into a subtle, three-zone architectural stadium backdrop inspired by a matchday view from the pitch—built strictly with pure CSS gradients and minimal geometric SVG (no bitmap or wallpaper images).

The redesign replaces the current abstract ambient gradient/wireframe pitch with three clean, balanced vertical thirds:
1. **Top (~33%)**: Soft sky gradient framed by a subtle, curved stadium roof rim.
2. **Middle (~33%)**: Muted, stepped horizontal / gently curved bands representing tiered stadium stands.
3. **Bottom (~33%)**: Softly tinted, alternating horizontal mown grass pitch bands with a minimal halfway line and centre circle cue.

Both Light mode (daytime matchday) and Dark mode (floodlit night stadium) share full architectural parity, while keeping contrast and opacity restrained so foreground cards, charts, and tables across `/`, `/visualizer`, `/v2`, and `/players` remain crisp and WCAG AA legible.

---

## User Flow

1. **Viewing Any Route in Light Mode (Daytime Matchday)**
   - A user lands on `/`, `/visualizer`, `/v2`, `/predictions`, `/players`, or `/players/[id]` in Light mode.
   - Behind the header and page content, the viewport-fixed backdrop (`fixed inset-0 -z-10`) presents three balanced horizontal zones (~33% each):
     - **Sky & Roof Rim**: A soft daytime sky-blue gradient anchored by a clean, gently curved stadium roof fascia/rim arch and a subtle ambient daylight glow.
     - **Tiered Stands**: Broad, muted stepped bands in soft slate/cool-grey tones with gentle architectural curvature suggesting upper and lower stadium tiers (without dense seating grids or busy fine lines).
     - **Mown Pitch**: Softly tinted sage/turf alternating horizontal mowing bands with a faint, clean halfway line and centre circle cue.
   - Foreground white cards, charts, tables, and controls sit cleanly on top with zero visual clutter or legibility loss.

2. **Toggling to Dark Mode (Floodlit Night Stadium)**
   - The user switches to Dark mode via the header Theme Toggle (or arrives with a dark OS preference).
   - The backdrop renders the exact same three-zone stadium architecture in a matching night-stadium palette:
     - **Night Sky & Roof Rim**: Deep pitch-black/midnight-navy sky (`#0D1117`–`#101826`) framed by a subtle dark-slate roof rim and soft twin ambient floodlight glows (emerald/cyan).
     - **Tiered Stands**: Dark charcoal/slate stepped horizontal/gently curved tier bands with restrained tonal separation.
     - **Floodlit Pitch**: Deep dark-emerald alternating horizontal mown grass bands with a faint, clean halfway line and centre circle cue.
   - All dark-mode cards, charts, and text across `/`, `/visualizer`, `/v2`, and `/players` maintain crisp separation and WCAG AA readability.

3. **Ambient Shimmer & Reduced Motion**
   - On standard motion settings, the backdrop's sunlight (Light) / twin floodlight (Dark) ambient glow layers exhibit a slow, ultra-subtle CSS opacity/shimmer animation so the stadium feels alive without distracting from data.
   - When the user has `prefers-reduced-motion: reduce` enabled, the ambient shimmer animation is completely disabled and the backdrop remains static.

4. **Responsive Behavior & Edge Cases**
   - **Desktop (`1280px+`) & Ultrawide**: The SVG (`preserveAspectRatio="xMidYMid slice"`) spans the full viewport cleanly with balanced thirds and zero letterboxing or horizontal overflow.
   - **Mobile (`375px`)**: The center-cropped SVG keeps the roof arch apex, middle stand tiers, and pitch centre circle cleanly framed in the viewport, with slightly softened opacity (`sm:` breakpoint step-up) so compact mobile card stacks remain effortless to read while scrolling.
   - **Scrolling & Pointer Interaction**: Because the backdrop is `fixed inset-0 -z-10 pointer-events-none select-none` with `aria-hidden="true"`, it never intercepts clicks, scroll events, text selection, or screen-reader navigation.

---

## Technical Notes

### Branch & Guardrails
- Implement on the existing feature branch `feat/splitpitch-ui-refresh`.
- Follow [`.agent/rules/splitpitch.md`](file:///d:/Projects/Football-Data-Visualizer/.agent/rules/splitpitch.md): Next.js App Router, strict TypeScript, Tailwind CSS (`darkMode: 'class'`), zero new dependencies, and **no** changes to database schemas, `.env*`, or `next.config.js`.
- **No bitmap/raster assets**: Use pure CSS gradients, Tailwind utility classes, and inline minimal geometric SVG only.

### Files to Update
- [`components/layout/StadiumBackdrop.tsx`](file:///d:/Projects/Football-Data-Visualizer/components/layout/StadiumBackdrop.tsx) (primary target):
  - Maintain the outer wrapper contract: `aria-hidden="true"` and `className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"`.
  - Structure the backdrop into three balanced vertical zones (~33% top sky + roof rim, ~33% middle tiered stands, ~33% bottom mown pitch) using CSS linear gradients + a clean inline SVG (`viewBox="0 0 1440 900"`, `preserveAspectRatio="xMidYMid slice"`).
  - **Zone 1 (Top ~0–300 in SVG / ~0–33% viewport)**:
    - Light mode: Soft sky-blue gradient harmonizing with `--sp-sky` (`#D4E7F5`), topped by a smooth curved stadium roof rim/canopy silhouette and soft sun-glow layer.
    - Dark mode: Deep night-sky gradient (`#0D1117` / `#10161F`), matching curved dark-slate roof rim, and soft twin ambient floodlight glows (brand green / baseline cyan at restrained opacity).
  - **Zone 2 (Middle ~300–600 in SVG / ~33–66% viewport)**:
    - Broad, stepped horizontal/gently curved bands (e.g., 3–4 clean architectural tiers with subtle fascia/shadow separation) in muted cool-slate/grey tones for Light mode and dark charcoal/slate tones for Dark mode.
    - Avoid dense seating rows, fine hatch lines, or high-contrast strokes.
  - **Zone 3 (Bottom ~600–900 in SVG / ~66–100% viewport)**:
    - Alternating horizontal mown grass bands in restrained turf/sage tints (Light) and deep dark-emerald tints (Dark).
    - Minimal geometric pitch cues: a crisp, low-opacity halfway line and centre circle (plus subtle touchline/horizon edge separating stands from pitch); omit cluttered penalty-box/grid detail if it adds visual noise.
  - **Mobile opacity softening**: Apply slightly lower SVG/detail opacity on `< sm` viewports (e.g., `opacity-75 sm:opacity-95` or equivalent) so mobile card stacks stay clean.
- [`styles/globals.css`](file:///d:/Projects/Football-Data-Visualizer/styles/globals.css) (optional, minimal):
  - Add a single lightweight `@keyframes` rule (e.g., `stadium-shimmer`) for the slow ambient sunlight/floodlight glow pulse, paired with a `@media (prefers-reduced-motion: reduce)` rule (or Tailwind `motion-safe:` / `motion-reduce:animate-none`) that disables the animation completely.
  - Keep existing `--sp-*` semantic tokens intact (no breaking changes to Spec 002 surface tokens).

### Performance & Accessibility
- Keep SVG DOM node count minimal (clean `<path>`, `<rect>`, `<line>`, `<circle>`, and `<defs>` gradients only—no expensive SVG `<filter>` blur chains; keep CSS blur limited to the 2 ambient glow divs).
- Verify no layout shift (CLS = 0) and zero hydration warnings in Next.js App Router (`StadiumBackdrop` remains a pure server/static-compatible component with no client-side state required).

---

## Acceptance Criteria

- [ ] **Pure CSS + minimal SVG implementation**: `components/layout/StadiumBackdrop.tsx` renders the three-zone stadium backdrop using only CSS gradients and lightweight inline geometric SVG—no bitmap/raster images, no external assets, and no new npm dependencies.
- [ ] **Balanced three-zone architecture (~33% / ~33% / ~33%)**:
  - Top third renders a soft sky gradient framed by a clean, gently curved stadium roof rim.
  - Middle third renders broad, muted, stepped horizontal / gently curved bands representing tiered stadium stands (no dense seating grids or noisy fine lines).
  - Bottom third renders softly tinted alternating horizontal mown grass bands with a minimal halfway line and centre circle cue.
- [ ] **Full Light & Dark mode architectural parity**: Light mode displays the daytime sky / soft slate stands / sage-turf pitch palette, and Dark mode mirrors the same three-zone structure in a deep night-sky / charcoal-slate stands / dark-emerald floodlit pitch palette with soft twin floodlight glows.
- [ ] **Subtle ambient shimmer & reduced-motion compliance**: Sunlight (Light) and floodlight (Dark) ambient glow layers animate with a gentle, non-distracting CSS shimmer that is completely disabled when `prefers-reduced-motion: reduce` is active.
- [ ] **Card legibility & WCAG AA preserved**: Across `/`, `/visualizer`, `/v2`, and `/players`, foreground cards, charts, tables, and text remain crisp and legible in both Light and Dark modes without background contrast interference.
- [ ] **Responsive framing & accessibility contract**: The backdrop retains `pointer-events-none`, `select-none`, `fixed inset-0 -z-10`, and `aria-hidden="true"`; renders cleanly with center-cropped SVG framing (`xMidYMid slice`) and softened mobile opacity at `375px` as well as `1280px+` desktop viewports with zero horizontal overflow.
- [ ] **Clean build**: `npm run build` passes with zero TypeScript, lint, or Next.js build errors on `feat/splitpitch-ui-refresh`.
