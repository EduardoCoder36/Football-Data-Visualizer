# 004 — Player-Likeness Pixel Art Avatars

## Goal
Replace the randomized DiceBear pixel-art faces in `RegenAvatar` with deterministic, pixelated/stylized portraits derived from real player headshot photos—featuring each player's likeness (head and shoulders) and current club kit colours—across both the `/players` scouting directory and the `/players/[id]` profile header, while retaining the retro frame, scanline backdrop, club crest badge, and a club-coloured DiceBear fallback when a player photo is unavailable.

---

## User Flow

1. **Players & Scouting Directory (`/players`)**
   - User opens `/players` and browses or filters the player grid.
   - Each player card renders a `56×56` pixel-art avatar inside the existing retro framed container (scanline backdrop, club-palette top accent strip, and bottom-right `GenericTeamCrest` badge).
   - Instead of a generic randomized face, the avatar displays a crisp, pixelated head-and-shoulders likeness of the real player wearing/tinted with their current club's kit colours (`primary`, `secondary`, `trim` from `getClubCrestStyle`).
   - Avatars lazy-load smoothly as the user scrolls without layout shift.

2. **Player Profile Page (`/players/[id]`)**
   - User clicks a player card to navigate to `/players/[id]`.
   - `PlayerHeroHeader` renders the larger `104×104` pixel-art portrait with `priority` (eager) loading, matching the exact likeness shown on the directory card.

3. **Edge Cases & Fallbacks**
   - **Missing headshot / unknown player / network error:** If no source headshot exists for a player (e.g., academy or newly promoted players) or the portrait asset/generation fails to load (`onError`), `RegenAvatar` seamlessly falls back to the existing DiceBear `pixel-art` SVG seeded by `faceSeed` / `fallbackName`, styled with the player's club colours (club-tinted background/frame, top accent strip, and corner club crest badge).
   - **Club transfers / no club:** If `team` is `null`, the portrait and fallback use the default emerald `#10b981` accent without crashing; when `team` is present, kit colours and the corner crest update to reflect the player's current club.
   - **Light & Dark mode:** The pixel-art portrait, frame border, scanlines, and fallback remain legible and balanced in both Light and Dark themes.

---

## Technical Notes

- **Affected Components & Files:**
  - `components/player/RegenAvatar.tsx` — Extend props (e.g., `playerId`, `fplId`, or `portraitUrl`) to prioritize the player-likeness pixel-art sprite while preserving the existing retro frame, `[image-rendering:pixelated]`, scanline overlay, club accent strip, `GenericTeamCrest` corner badge, and DiceBear fallback on missing/errored portrait.
  - `components/player/PlayerDirectoryClient.tsx` — Pass player identifiers/portrait props to `RegenAvatar` in the directory grid (`size={56}`).
  - `components/player/PlayerHeroHeader.tsx` — Pass player identifiers/portrait props to `RegenAvatar` in the hero header (`size={104}`, `priority`).
  - `lib/queries/players.ts` — `PlayerListItem` and `PlayerProfileData` already expose `id`, `fpl_id`, `face_seed`, `web_name`, `full_name`, and `team` (`id`, `name`, `short_name`, `tla`, `primary_color`).
  - `components/analytics/GenericTeamCrest.tsx` — Reuse `getClubCrestStyle(team)` (`primary`, `secondary`, `trim`) for club kit colouring and corner crest rendering.

- **Pixelation & Kit-Colour Pipeline (Option A):**
  - Source real player headshots (e.g., mapped via `fpl_id` / player identifier from an existing football data source or pre-fetched asset pipeline) and convert them into low-resolution pixel-art portraits (e.g., `32×32` or `48×48` grid quantized to a clean retro palette, rendered with `image-rendering: pixelated` so pixels stay sharp at both `56px` and `104px`).
  - Pre-generate and cache sprites (e.g., static assets under `public/avatars/` or a cached Next.js route/build script) rather than running heavy external fetches on every client render, keeping directory pagination fast and resilient to upstream rate limits/CORS.
  - Apply/composite current club kit colours (`getClubCrestStyle(team)`) onto the torso/collar/kit region (or kit overlay) so the portrait reflects the player's current club even if the original headshot was taken in an older kit.

- **Constraints (`.agent/rules/splitpitch.md`):**
  - **Git workflow:** Implementation must be developed on a dedicated feature branch (e.g., `feat/004-player-likeness-pixel-avatars`) branched from `main`—do not commit directly to `main`.
  - **No database schema changes** (do not add columns or SQL migrations without explicit user confirmation); key sprites off existing `id` / `fpl_id` / `face_seed` fields.
  - Strictly typed TypeScript, Tailwind CSS styling, no unnecessary heavy dependencies.

---

## Acceptance Criteria

- [ ] Implementation is completed on a dedicated feature branch (`feat/004-player-likeness-pixel-avatars`) rather than directly on `main`.
- [ ] On `/players`, player cards display pixelated head-and-shoulders portraits that visibly resemble the actual real-world players rather than randomized DiceBear faces.
- [ ] On `/players/[id]`, `PlayerHeroHeader` displays the same player-likeness pixel-art portrait at `104×104` with eager (`priority`) loading and crisp pixelated rendering (`image-rendering: pixelated`).
- [ ] Each player's pixel-art portrait reflects their current club's kit colours (sourced via `getClubCrestStyle` / `teamColor`) alongside the existing retro frame, scanline backdrop, club accent strip, and `GenericTeamCrest` corner badge.
- [ ] When a player has no matching headshot or the portrait fails to load, `RegenAvatar` automatically falls back to the club-coloured DiceBear `pixel-art` avatar without broken image icons or layout shift.
- [ ] Both Light and Dark modes render cleanly with no contrast issues, and TypeScript (`tsc --noEmit`) and production build (`npm run build`) pass with zero errors.
