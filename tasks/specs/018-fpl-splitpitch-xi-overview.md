# Spec 018: FPL Recommendations — Pass 2 (Overview Split-Screen, 3×3 Feature Corner & Autonomous "SplitPitch XI")

## Overview
Upgrades `/fpl-recommendations` with a new default **Overview** landing view featuring a **50/50 split-screen** layout:
1. **Left half:** A **3×3 Feature Corner** of compact spotlight cards (`On the Rise`, `In Decline`, `Long Shots` × `Budget`, `Mid-Price`, `Premium`).
2. **Right half:** The **SplitPitch XI** — a 100% algorithmic, zero-human-override virtual FPL team playing under real 2026/27 FPL rules (£100.0m launch budget, 15-man squad, max 3/club, free transfers, captaincy, auto-subs), rendered on a 2D pitch with club kit colours, plain-English weekly rationale, and live score tracking against the FPL average.
3. **Pass 1 polish fix:** Fixes clipped subtitle text on the Hero Card right-hand legend (`In Decline` and `Long Shots` no longer truncate with `...`).

> **Zero-Jargon Public UI Contract:** All forbidden terms from Spec 017 (`Dixon-Coles`, `DefCon`, `CBIT`, `CBIRT`, `Decline Floor`, `Position-Relative`, `xGI/90`, `xPts`, `BPS`, `EASE`, `Price Bands`, `match_predictions_v2`, `Cheap`, `Expensive`) remain strictly forbidden across `/fpl-recommendations`. Technical solver constraints, transfer EV thresholds, and live squad state live in `/admin` (`FplModelSection.tsx`).

---

## 1. Hero Card Fix (Pass 1 Cleanup)
- Remove `truncate` from the Hero Card right-hand 3-item legend subtitles so `On the Rise`, `In Decline`, and `Long Shots` wrap cleanly with zero `...` ellipsis on both desktop and mobile viewports.
- Widen the legend panel slightly (`lg:w-80 xl:w-[22rem]`) and tighten copy to crisp plain English.

## 2. Tab Navigation & Overview Split-Screen
- Top tab bar on `/fpl-recommendations`: **`Overview`** (default active tab) | **`On the Rise`** | **`In Decline`** | **`Long Shots`**.
- On **`Overview`**:
  - Desktop (`lg`+): balanced 50/50 split-screen (`lg:grid-cols-2`) with Feature Corner on the left and **SplitPitch XI** on the right. Stacks cleanly on mobile/tablet.
- Selecting `On the Rise`, `In Decline`, or `Long Shots` opens the full filterable card view (`All Tiers / Budget / Mid-Price / Premium` + `All Pos / GK / DEF / MID / FWD`).

## 3. Left Half — 3×3 Feature Corner
- Heading: **Feature Corner** with a concise 1-line subtitle.
- Layout: **3 rows × 3 columns**
  - Rows: `On the Rise` (green accent), `In Decline` (rose/red accent), `Long Shots` (amber accent), each with a **`View all →`** button that jumps to that category tab with filters reset to `all`.
  - Columns: `Budget`, `Mid-Price`, `Premium`.
- **Deterministic Weekly Selection Rules (1 player per cell = 9 total):**
  - **On the Rise:** Lowest `selected_by_percent` in each price tier (tie-break: `rank_in_bucket`, then `fpl_player_id`).
  - **In Decline:** Highest `selected_by_percent` in each price tier (tie-break: `rank_in_bucket`, then `fpl_player_id`).
  - **Long Shots:** Weekly-seeded deterministic random pick per price tier, seeded strictly by `${as_of_gw}:${tier}` over candidates sorted by `fpl_player_id` (consistent across SSR and refreshes all week).
- **Tile Content & Click Behaviour:**
  - Compact tile displaying club crest, Player Name, `Club · Pos`, Price, Ownership %, `Proj. Pts`, and compact Risk Tag pill on Long Shots. Zero text clipping.
  - Clicking any spotlight tile switches to that player's category tab **pre-filtered to their exact Price Tier + Position**.

## 4. Right Half — "SplitPitch XI" (Autonomous Virtual FPL Team)
- **Positioning:** Clearly communicates *"100% Algorithmic · Zero Human Input — Think you can beat the data?"*.
- **Real 2026/27 FPL Rules (No Hindsight Integrity):**
  - **Clean Launch:** Launches at the next upcoming gameweek (GW 17) rather than back-filling fake GW 1–16 picks. Once a GW's deadline passes (`is_current` / `finished` / `locked` / `scored`), that GW's squad picks are immutable; only actual points and auto-subs update once scored.
  - **Squad Composition:** Exactly **15 players** (`2 GK, 5 DEF, 5 MID, 3 FWD`), total launch cost `<= £100.0m`, **max 3 players per Premier League club**.
  - **Starting XI & Bench:** Valid FPL formation (`1 GK`, `3–5 DEF`, `2–5 MID`, `1–3 FWD` = 11 starters) maximizing projected upcoming points, plus **4 bench players** (`bench_order=1` GK, `2–4` outfield ordered by priority). Assign **Captain (C)** and **Vice-Captain (V)** strictly from the top two projected Starters.
  - **Weekly Transfers (GW 18+):** `+1` Free Transfer per GW, bankable up to `5` Free Transfers; official FPL selling price rule (50% of profit rounded down to `£0.1m`, full loss on price drops); remaining Bank (ITB) tracked. Make transfers deterministically when 5-GW gain clears the threshold (`+4.0` for FT, `+1.5` for unavailable player, `+8.0` or forced `avail == 0` for a `-4` hit).
  - **Live Score Tracking:** After each GW finishes (`finished` or `finished_provisional`), score from `fpl_player_gw_logs` using official Captain (2×), Vice-Captain fallback, and formation-safe Auto-Sub rules minus transfer hits. Store **GW Points**, **Cumulative Points (since launch GW)**, and **FPL GW Average** (`bootstrap-static` `events[].average_entry_score`).
- **2D Visual Pitch UI:**
  - Light/Dark mode pitch with crisp white markings and grass banding.
  - Starting XI arranged in formation rows (`GK` → `DEF` → `MID` → `FWD`) with custom inline **SVG club shirts** (2026/27 primary/secondary kit colours + distinct GK kit), `C`/`V` badge, nameplate (Player Name, Price or scored GW Pts, next fixture like `NEW (A)`).
  - **Bench Row** below pitch (`BENCH`: GK + 1 / 2 / 3).
  - **Stats Strip** above pitch: `Active GW`, `GW Pts` (or *Pending kickoff*), `Total Pts`, `vs. FPL Avg`, `Bank (ITB)`, and `Free Transfers`.
  - **Model Notes:** Concise 2–3 sentence plain-English rationale + compact transfer pills (`IN: X · OUT: Y` or `Inaugural £100m Launch Squad` / `No transfers — banking 1 FT`).

## 5. Dual Schema, Automation & Admin
- **Dual-Schema Tables (`public` and `dev`):**
  - `fpl_model_team_weeks` (GW metadata, formation, budget/ITB, FTs, GW pts, FPL avg, cumulative pts, rationale)
  - `fpl_model_team_picks` (15 squad slots, starter/bench order, C/V, purchase/current/selling price, next fixture, scored pts, auto-sub flags)
  - `fpl_model_team_transfers` (transfer log per GW with selling/buy price, projected gain, hit flag, reason)
- **Automation:** `scripts/sync_fpl_model_team.py` wired into `.github/workflows/update_predictions_v2.yml` immediately after `compute_fpl_recommendations.py`.
- **Admin (`/admin`):** `FplModelSection.tsx` adds a **SplitPitch XI — Autonomous Manager Rules** subsection documenting solver constraints, transfer EV / `-4` hit thresholds, selling-price rule, auto-sub scoring, and current live squad state.

## Acceptance Criteria (Gherkin)

```gherkin
Feature: FPL Recommendations Pass 2 (Overview Split-Screen, 3x3 Feature Corner & SplitPitch XI)

  Scenario: Hero Card legend renders without truncation
    Given a user views "/fpl-recommendations" on desktop or mobile
    Then the right-hand legend shows "On the Rise", "In Decline", and "Long Shots" subtitles completely with no "..." clipping

  Scenario: Default Overview tab with 50/50 split-screen
    Given a user visits "/fpl-recommendations"
    Then the active tab is "Overview" alongside "On the Rise", "In Decline", and "Long Shots"
    And on lg+ viewports the page renders the 3x3 Feature Corner on the left and SplitPitch XI on the right

  Scenario: Deterministic 3x3 Feature Corner selection and click-through
    Given recommendations are loaded for the current gameweek
    Then Feature Corner renders 3 rows (On the Rise, In Decline, Long Shots) by 3 columns (Budget, Mid-Price, Premium)
    And "On the Rise" picks the lowest owned player per tier
    And "In Decline" picks the highest owned player per tier
    And "Long Shots" picks a deterministic player seeded by as_of_gw and tier
    When a user clicks "View all" on a row
    Then the view switches to that category tab with Tier and Position reset to All
    When a user clicks a compact spotlight tile
    Then the view switches to that player's category tab pre-filtered to their exact Price Tier and Position

  Scenario: SplitPitch XI satisfies real 2026/27 FPL legality rules
    Given scripts/sync_fpl_model_team.py generates the inaugural GW 17 squad
    Then the squad contains exactly 15 players (2 GK, 5 DEF, 5 MID, 3 FWD)
    And total launch purchase cost is <= £100.0m with remaining Bank (ITB) >= £0.0m
    And no Premier League club has more than 3 players in the squad
    And the Starting XI forms a valid FPL formation (1 GK, 3-5 DEF, 2-5 MID, 1-3 FWD)
    And Captain and Vice-Captain are distinct Starting XI players
    And the weekly plain-English rationale contains zero forbidden data-science jargon

  Scenario: Pending migration graceful state and zero-jargon public page
    Given the SplitPitch XI database tables have not yet been migrated
    When a user loads "/fpl-recommendations"
    Then the page returns HTTP 200 with a clean pending state in the SplitPitch XI panel
    And none of the forbidden jargon terms, "NaN", or "undefined" appear anywhere on the page

  Scenario: Admin documents SplitPitch XI rules and live state
    Given an authenticated admin views "/admin"
    Then FplModelSection displays the "SplitPitch XI — Autonomous Manager Rules" subsection with constraints, EV thresholds, and current squad metadata
```

---

## Pass 2.1 Addendum: Overview Polish (Left-Column Balance & Label Fixes)
- **Season Tracker & How the Bot Plays (`components/fpl/SplitPitchTrackerCard.tsx`):** Added beneath `Feature Corner` inside the `Overview` tab's left column (`lg:items-stretch` with `flex-1 justify-between` when `SplitPitch XI` is ready) so both split-screen halves align cleanly (`0px` bottom diff on desktop) with zero blank stadium backdrop.
  - **Chronological History Query (`lib/queries/fplModelTeam.ts`):** Updated `fpl_model_team_weeks` ordering to `gw ASC` (keeping `activeWeek` as `weeks[weeks.length - 1]`, `force-dynamic`, and `cache: 'no-store'`).
  - **Launch & Scored States:** Displays the GW 17 launch scoreboard (`SplitPitch XI: 0` vs `FPL Avg: 0`), `GW {gw} · Pending kickoff` row, and 1-line note before the first gameweek finishes; switches to cumulative summary, inline SVG head-to-head bars (last 8 scored GWs), and a recent-GW breakdown table (`GW`, `SplitPitch`, `FPL Avg`, `+/- Diff`) once 1+ gameweeks are scored.
  - **How the Bot Plays:** 4 concise plain-English rules (`Real FPL rules`, `Zero human input`, `Disciplined transfers`, `Locked before kickoff`) with `bg-brand-green-day/10` step badges.
- **Label Fixes:**
  - `components/fpl/FplFeatureCorner.tsx`: Top-right badge now uses `activeGw` (falling back to `as_of_gw + 1`), rendering `GW 17 Spotlight` to match `ACTIVE GW: GW 17` while keeping spotlight selection seeded by `as_of_gw`.
  - `components/fpl/SplitPitchXiPanel.tsx`: Renamed `FREE TRANS.` stat strip label to `TRANSFERS` (value unchanged) and fixed `dark:bg-slate-950/92` → `dark:bg-slate-950/95` so starter price strips render with full WCAG AA contrast in Dark Mode.
- **Guardrails Preserved:** Zero DDL/SQL migrations, zero Python pipeline changes, untouched mobile 5-midfielder 3+2 pitch layout, and zero forbidden jargon across public copy.
