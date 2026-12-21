# Spec 016: FPL Recommendations (2026/27 Scoring & DefCon)

## Overview
Adds a dedicated, dynamic **FPL Recommendations** page (`/fpl-recommendations`) powered strictly by the £0/month Official FPL API and SplitPitch's Dixon-Coles match forecast table (`public.match_predictions_v2`). Recommendations are refreshed automatically inside `.github/workflows/update_predictions_v2.yml` after `sync_upcoming_predictions_v2.py` completes.

## Data Contract & Dual-Schema Sync
All new tables are mirrored identically in both `public` and `dev` schemas with RLS enabled (`FOR SELECT USING (true)`):
- `supabase/migrations/20261221120000_spec016_fpl_recommendations.sql`
  - `fpl_player_snapshots` — active FPL season player metadata, prices, ownership, availability, season totals, and position-relative price tier.
  - `fpl_player_gw_logs` — per-fixture player telemetry for `finished` **or** `finished_provisional` matches (DGW-disambiguated via `element-summary/{player_id}/`), including per-match `defcon_hit`.
  - `fpl_recommendations` — materialized recommendations enforcing:
    - `UNIQUE (season, fpl_player_id)` (mutual exclusivity across all buckets)
    - `CHECK (category <> 'decline' OR selected_by_percent > 8.0)`
    - `CHECK (category <> 'long_shot' OR selected_by_percent <= 8.0)`
    - `CHECK (category <> 'long_shot' OR (risk_tag IS NOT NULL AND length(trim(risk_tag)) > 0))`

## Position-Relative Price Tiers (2026/27 FPL Live Grounding)
| Position | Cheap | Mid | Expensive |
| :--- | :--- | :--- | :--- |
| **GK** | `<= £4.6m` | `£4.7m – £5.1m` | `>= £5.2m` |
| **DEF** | `<= £4.6m` | `£4.7m – £5.5m` | `>= £5.6m` |
| **MID** | `<= £5.6m` | `£5.7m – £7.4m` | `>= £7.5m` |
| **FWD** | `<= £5.9m` | `£6.0m – £7.5m` | `>= £7.6m` |

## 2026/27 Scoring & Classification Rules
- **Expected Points (`projected_xpts_next5`):** Appearance (1/2 pts), Goals (GK 10, DEF 6, MID 5, FWD 4), Assists (3), Clean Sheets 60+ min (GK/DEF 4, MID 1, FWD 0 via exact Dixon-Coles $P(Y=0)$ from `match_predictions_v2`), Saves (+1 per 3, GK), Goals Conceded (-1 per 2, GK/DEF), Cards (-1 YC / -3 RC), rebalanced BPS bonus proxy, and **DefCon (+2 capped per match)** via empirical Bayes shrunk **per-match threshold hit-rate** (`10+ CBIT` for DEF, `12+ CBIRT` for MID/FWD, GK ineligible).
- **On the Rise (`rise`):** Reliable availability & minutes, positive rolling 5-GW underlying trend (`xGI/90` delta / DefCon hit-rate / GK saves & CS), favourable upcoming fixtures from `match_predictions_v2`.
- **In Decline (`decline`):** Strict ownership floor **`selected_by_percent > 8.0`**. Flags falling underlying metrics, minutes drops, unsustainable finishing overperformance (`goals >> xG`), injury/doubt flags, or negative fixture swings.
- **Long Shots (`long_shot`):** Strict differential ceiling **`selected_by_percent <= 8.0`**. Pairs a genuine upside trigger with an explicit **Risk Tag** (`Rotation Risk`, `Injury Return`, `Small Sample`, `Volatile Side`, or `Variance Punt`) and plain-English upside + gamble rationale.

## Acceptance Criteria (Gherkin)

```gherkin
Feature: FPL Recommendations Page

  Scenario: Primary navigation exposes FPL Recommendations
    Given a user visits any page on SplitPitch
    When they inspect the header navigation on desktop or mobile
    Then they see a link to "/fpl-recommendations" labelled "FPL Recommendations" (compact "FPL Picks" on mobile)
    And clicking it navigates to the FPL Recommendations page without horizontal overflow at 375px

  Scenario: Dynamic Hero Card header and freshness badge
    Given a user opens "/fpl-recommendations"
    Then the route executes dynamically (force-dynamic) with direct Supabase reads
    And a SplitPitch Hero Card header is displayed using the site's stadium backdrop and brand tokens
    And when data is available, a freshness badge displays "Updated after GW {as_of_gw}" with a concise 2026/27 DefCon & match_predictions_v2 methodology note

  Scenario: Category tabs and position-relative price tier filtering
    Given recommendation rows are loaded on "/fpl-recommendations"
    When the user switches between "On the Rise", "In Decline", and "Long Shots" tabs
    Then only players belonging to that category are shown, with accurate counts per tab
    And the user can filter by Price Tier ("All", "Cheap", "Mid", "Expensive") and Position ("All", "GK", "DEF", "MID", "FWD")
    And a compact legend clearly shows the position-relative £m cutoffs for GK, DEF, MID, and FWD

  Scenario: Player recommendation card completeness and Long Shot risk tags
    Given player cards are rendered in the active category
    Then each card displays the club SVG crest, player name, position pill, price and tier badge, ownership %, projected 5-GW xPts, key trend metrics (xGI/90 delta, Min/GW, DefCon % for outfielders or CS %/ease for GKs), next 3-5 upcoming fixtures coloured by match_predictions_v2 difficulty, and a concise 1-2 line plain-English rationale
    And every "In Decline" player displays ownership strictly greater than 8.0%
    And every "Long Shots" player displays ownership less than or equal to 8.0% and a prominent explicit Risk Tag badge
    And no card displays "NaN", "undefined", or broken null text

  Scenario: Light/Dark mode parity and graceful empty/pending states
    Given the user toggles between Light Mode (default) and Dark Mode
    Then all surfaces, badges, fixture chips, and text maintain WCAG AA contrast
    And if the Supabase table is missing or empty, the page renders a clean pending/empty state card instead of crashing or throwing an unhandled error
```
