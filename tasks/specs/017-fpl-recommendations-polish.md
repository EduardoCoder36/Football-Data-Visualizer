# Spec 017: FPL Recommendations — Pass 1 Polish & Admin Relocation

## Overview
Polishes the public `/fpl-recommendations` experience to remove data-science jargon, improve visual clarity and scannability, refine player cards to 4 high-signal stats with plain-English 1-line blurbs, and relocate all model internals, thresholds, and price-band cutoffs into the existing `/admin` Control Room.

> **Scope Guardrail:** Pass 1 covers UI/UX polish, plain-English copy, card stat refinement, human 1-liners, and Admin relocation only. It does **not** include the Pass 2 "SplitPitch XI" pitch visual or points tracker, and makes **no** DDL/schema migrations.

## Zero-Jargon Public UI Contract
The following terms must **not** appear anywhere in public copy, badges, headers, section titles, button labels, tooltips, or footers on `/fpl-recommendations`:
- `Dixon-Coles`
- `DefCon` / `CBIT` / `CBIRT` / `10 / 12`
- `> 8.0%` / `Decline Floor` / `<= 8.0%` (as raw threshold badges)
- `(Position-Relative)`
- `xGI/90`, `xPts`, `BPS`, `EASE` / `Ease XX/100`
- `Price Bands` button/modal
- `Cheap` / `Expensive` (replaced by `Budget` / `Premium`)
- `match_predictions_v2`

### Price Tier Display Mapping (UI Layer Only)
Database enum values remain unchanged to avoid DDL migrations:
| DB Enum | Public Display Label |
| :--- | :--- |
| `cheap` | **Budget** |
| `mid` | **Mid-Price** |
| `expensive` | **Premium** |

## Hero Card — Editorial "Stock Market" Intro
- Retains SplitPitch Hero Card styling, stadium backdrop, and Light/Dark mode tokens.
- Displays `FPL RECOMMENDATIONS • {season}` pill and `Updated after GW {as_of_gw}` freshness badge.
- Headline: **FPL Recommendations**.
- Short plain-English intro (2–3 sentences) framing picks like the **stock market**: Premier League players grouped into **3 momentum categories** (*On the Rise* to buy, *In Decline* to sell, *Long Shots* for high-risk punts) across **Budget, Mid-Price, and Premium** price brackets, driven by last-5-game form, fitness and minutes, and upcoming fixture difficulty from our match predictions.
- Right-hand card replaces the technical metrics box with a lightweight **3-item legend**: Buy (*On the Rise*), Sell (*In Decline*), and High-Risk Punt (*Long Shots*) with matching colour accents.

## Player Cards — 4 Agreed Stats & Human 1-Liner
- **Header:** Club crest, Player Name, `Club · Position`, Price (`£X.Xm`), Tier pill (`Budget` / `Mid-Price` / `Premium`), and `Proj. Pts` pill (with subtle `5-GW proj.` cue). Long Shots retain their crisp `Risk: {tag}` pill; flagged players retain `% chance`.
- **Uniform 4-Stat Row (no raw deltas):**
  1. **Owned** (e.g. `5.2%`)
  2. **Total Pts** (current-season total points joined from `fpl_player_snapshots`)
  3. **Mins / GW** (recent average minutes)
  4. **Position-Aware 4th Stat:**
     - **GK:** `Saves / GW` (recent saves per appearance)
     - **DEF:** `Def. Bonus` formatted as `X/5` (tooltip: *"Games in the last 5 earning the +2 defensive bonus"*)
     - **MID / FWD:** `Goal Threat` (tooltip: *"Expected goals & assists per 90 mins"*)
- **Human 1-Line Blurb:** Generated in `scripts/compute_fpl_recommendations.py` in varied, natural FPL pundit prose. Must **never** repeat exact stats (`0.53`, `25.2`, `4/5`, `80%`, `90 min/GW`) or fixture lists (`FUL (A), TOT (A)`) already displayed on the card, and must pass a hard jargon guard.
- **Next 5 Fixtures Footer:** Retains colour-coded fixture pills (`FUL A`, `TOT A`, etc.) without `EASE XX/100`.
- **Section Headers:** `Budget Picks`, `Mid-Price Picks`, `Premium Picks`.

## Admin Relocation (`/admin`)
Adds **`4. FPL Recommendations — Model & Cutoffs`** to the existing authenticated Admin Control Room (`app/admin/page.tsx`) containing:
- Latest sync summary (`as_of_gw`, `generated_at` UTC, `model_version`, total count, and 3×3 category × tier counts).
- Position-relative price band cutoffs (GK, DEF, MID, FWD × Budget / Mid-Price / Premium).
- Ownership gates (`In Decline > 8.0%`, `Long Shots <= 8.0%` + mandatory Risk Tag, mutual exclusivity).
- 2026/27 scoring & model assumptions (`10+ CBIT` DEF / `12+ CBIRT` MID & FWD, `+2` DefCon cap, empirical Bayes shrinkage, `match_predictions_v2` Dixon-Coles integration, dual-schema `public` + `dev` sync).

## Acceptance Criteria (Gherkin)

```gherkin
Feature: FPL Recommendations Pass 1 Polish & Admin Relocation

  Scenario: Zero jargon on public FPL Recommendations page
    Given a user loads "/fpl-recommendations"
    When the rendered HTML and visible copy are inspected
    Then none of "Dixon-Coles", "DefCon", "CBIT", "Decline Floor", "Position-Relative", "xGI/90", "BPS", "EASE", "Price Bands", "match_predictions_v2", "Cheap", or "Expensive" appear
    And no "NaN" or "undefined" values are rendered

  Scenario: Stock-market Hero Card and renamed price tiers
    Given a user visits "/fpl-recommendations"
    Then the Hero Card displays "FPL Recommendations", an "Updated after GW {as_of_gw}" badge, a plain-English stock-market intro, and a 3-item Buy / Sell / High-Risk Punt legend
    And tier filter pills, card badges, and section headings exclusively use "Budget", "Mid-Price", and "Premium"

  Scenario: Uniform 4-stat player card with tooltips and plain-English blurb
    Given player cards are rendered in any category
    Then each card displays "Proj. Pts" with a "5-GW proj." cue instead of "xPts"
    And each card shows "Owned", "Total Pts" (populated from fpl_player_snapshots), "Mins / GW", and a position-aware 4th stat
    And GK cards show "Saves / GW", DEF cards show "Def. Bonus" as "X/5" with a plain-English tooltip, and MID/FWD cards show "Goal Threat" with a plain-English tooltip
    And each card displays a natural 1-line pundit blurb with zero duplicated fixture lists or raw underlying jargon
    And the upcoming fixtures footer shows colour-coded opponent pills without "EASE XX/100"

  Scenario: Model internals relocated to Admin
    Given an authenticated admin views "/admin"
    Then section "4. FPL Recommendations — Model & Cutoffs" displays the latest sync summary, category-by-tier counts, position-relative price bands, ownership gates, and 2026/27 DefCon/Dixon-Coles notes

  Scenario: Dual-schema sync and Light/Dark WCAG AA parity
    Given scripts/compute_fpl_recommendations.py has run against live Supabase
    Then public.fpl_recommendations and dev.fpl_recommendations have identical row counts
    And all surfaces, badges, tooltips, and fixtures maintain readable contrast in Light Mode and Dark Mode
```
