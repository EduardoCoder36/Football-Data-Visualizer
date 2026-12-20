# Spec 013: Private Read-Only Admin Control Room (`/admin`)

- **Status:** Draft (Pending Review)
- **Type:** Internal Ops / Read-Only Diagnostics
- **Route(s):** `/admin`, `/admin/login`
- **Dependencies:** `@supabase/ssr` (to be installed during `/dev`)

---

## Goal

Provide a private, strictly read-only **Admin Control Room** at `/admin` so the SplitPitch maintainer can inspect:

1. **Automation Health** — recent GitHub Actions runs and the exact next scheduled run countdown derived from the active cron schedules in `.github/workflows/`.
2. **Database Snapshots** — total row counts, freshness timestamps, and the latest 10 rows of the 5 core pipeline tables via a strict server-side allowlist.
3. **Prediction Workings & Projected xG** — all internal Dixon-Coles V2 (`v2.2-dc-free`) fields hidden from the public `/v2` page, joined with live `public.fixtures` and `public.team_tactical_profiles_v2`, plus an honest plain-English model reference box.

V1 introduces **zero database writes**, **zero manual workflow triggers**, and **zero changes** to Python scripts, `.github/workflows/sync.yml`, `services/sync-worker/`, or `dev.*`.

---

## User Flow

1. **Unauthenticated Access to `/admin`**
   - User navigates to `/admin`.
   - Server-side middleware (`middleware.ts`) and the `/admin` Server Component verify the Supabase auth cookie via `supabase.auth.getClaims()` (never trusting `getSession()` on the server).
   - No valid session → HTTP redirect to `/admin/login`.
2. **Admin Sign-In (`/admin/login`)**
   - Clean, minimal email + password sign-in form matching SplitPitch Light/Dark theme.
   - Authenticates via Supabase Auth and writes session cookies via `@supabase/ssr`.
   - On success, redirects to `/admin`.
   - Displays a concise inline error on invalid credentials.
3. **Authenticated Non-Admin Email**
   - User holds a valid Supabase Auth session, but their email does not match the server-only `ADMIN_EMAIL` allowlist (case-insensitive trimmed comparison).
   - Server immediately signs the user out (clears auth cookies) and redirects to `/admin/login?error=unauthorized`, displaying an access-denied message.
4. **Control Room Overview (`/admin`)**
   - Displays a compact admin header with maintainer email indicator, sign-out button, last-fetched UTC timestamp, and manual browser refresh cue (no public `SiteHeader` admin link).
   - **Section 1 — Automation Health**
     - Displays the **Next Scheduled Run** card(s) for each active scheduled workflow (`sync.yml`, `update_predictions_v2.yml`), showing UTC time, UK local time (`Europe/London`), and a relative countdown (e.g., `in 3h 14m`).
     - Displays the last **~15 GitHub Actions runs** in a clean table: workflow name, trigger (`schedule` / `workflow_dispatch` / `push`), status/conclusion badge (`success`, `failure`, `in_progress`, `queued`, `cancelled`, etc.), started timestamp (UTC), duration, and direct external link to the GitHub run logs (`html_url`).
     - If `GITHUB_ADMIN_TOKEN`, `GITHUB_REPO_OWNER`, or `GITHUB_REPO_NAME` is missing or the GitHub API fails/rate-limits, shows a clean unconfigured/error fallback state without breaking the rest of the page.
   - **Section 2 — Database Snapshots (Last 10 Rows)**
     - Provides a tabbed/selectable viewer for the 5 allowlisted tables:
       - `fixtures`
       - `match_predictions_v2`
       - `team_tactical_profiles_v2`
       - `team_availability_snapshots`
       - `match_raw_stats`
     - Displays total row count, newest row timestamp ("freshness"), and a horizontally scrollable table showing the latest 10 rows ordered descending by each table's verified recency column.
     - Displays a clear empty state if a table has 0 rows or an error banner if the query fails.
   - **Section 3 — Prediction Workings & Projected xG**
     - Includes a **matchweek selector** (defaulting to the earliest upcoming/unlocked matchday, same logic as `/v2`).
     - Displays clear, readable inspection cards/rows for each fixture in the selected matchday, surfacing internal fields hidden from public `/v2`:
       - **Projected xG** (`lambda_home` vs `lambda_away`) and exact **H / D / A %** (e.g., `52.4% / 26.1% / 21.5%`, not rounded integers)
       - **Underlying Drivers:** raw `form_score` (`home_form` / `away_form`, 0–100), `Squad Avail %` (`home_avail_share` / `away_avail_share`), `Short Rest (PL/CL)` days (`home_rest_days` / `away_rest_days` + `home_fatigued` / `away_fatigued` badge + `rest_scope`), `Floor–Ceil` (`home_floor`–`home_ceiling` / `away_floor`–`away_ceiling`), `Chaos Rating` (`chaos_rating`), `Tactical Delta` (`tactical_delta`), and directional clash deltas (`clash_chance_delta`, `clash_finish_delta`, `clash_territory_delta`, `clash_discipline_delta`).
       - **Modifier Values (read-only):** `rest_mod_home_atk`, `rest_mod_away_atk`, `avail_mod_home_atk`, `avail_mod_away_atk`, `rho_param`, and `is_cold_start`.
       - **Model Meta:** `model_version` (`v2.2-dc-free`), locked vs. live status (derived from live `public.fixtures.status`), live score overlay when `FINISHED`/`IN_PLAY`/`PAUSED`, and `generated_at` / `updated_at` timestamp.
     - Includes a compact plain-English **"How This Model Works"** reference box accurately describing the real `v2.2-dc-free` math (see Technical Notes below—no fabricated percentage weights).
5. **Sign Out**
   - Clicking **Sign Out** clears the Supabase auth session cookies via `@supabase/ssr` and redirects to `/admin/login`.

---

## Technical Notes

### Codebase Audit Findings (Verified)

| Area | Current State |
| :--- | :--- |
| **Next.js Version** | `next: ^15.0.0` (App Router) → use **`middleware.ts`** (not `proxy.ts`) |
| **React / TS / Styling** | `react: ^19.0.0`, `typescript: ^5.9.3`, `tailwindcss: ^3.4.19` |
| **Supabase SDK** | `@supabase/supabase-js: ^2.116.0` installed; **`@supabase/ssr` is NOT installed yet** (must be installed in `/dev`) |
| **Existing Client** | `lib/supabaseClient.ts` (uses `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_SCHEMA \|\| 'public'`) |
| **Existing Admin API** | `app/api/admin/recalibrate/route.ts` exists (uses `ADMIN_TRIGGER_SECRET` & `GITHUB_DISPATCH_PAT`) — leave untouched in V1 |
| **Public Navigation** | `components/layout/SiteHeader.tsx` lists `Home`, `Visualisations & Comparisons`, `Matches`, `Predictions`, `Player Stats` — do **not** add `/admin` |

### Verified `.github/workflows/` Inventory & Cron Schedules

| Filename | Workflow Name | Status | Cron Schedule (UTC) |
| :--- | :--- | :--- | :--- |
| `sync.yml` | Schedule Match Ingestion | **Active** | `0 23 * * *` (daily 23:00 UTC) and `0 13-20 * * 6,0` (hourly Sat/Sun 13:00–20:00 UTC) |
| `update_predictions_v2.yml` | Update Predictions V2 (Free Data Contract) | **Active** | `0 6 * * *` (daily 06:00 UTC) and `30 23 * * 0,1,3,6` (Sun/Mon/Wed/Sat 23:30 UTC) |
| `recalibrate.yml` | Recalibrate Fixtures & Trajectories | Manual only | None (`workflow_dispatch` only) |
| `sync_predictions.yml` | Synchronize Cup, European & Match Predictions V2 | Disabled cron (Task 011) | Commented out (`0 4 * * *`) |
| `update_predictions.yml` | Sync Matchday Predictions & Results | Disabled cron (Task 011) | Commented out (`0 6 * * 1`, `0 14 * * 4`) |

> **Next Scheduled Run** calculation must use only the **active** cron expressions from `sync.yml` and `update_predictions_v2.yml`.

### Verified Core Tables & Recency Allowlist

All Database Snapshot queries must execute server-side using a **strict hardcoded allowlist** mapping each table name to its verified recency column (never accepting arbitrary table names or raw SQL from client input):

| Table (`public.*`) | Verified Recency Column | Secondary Sort / Notes | Source Verified |
| :--- | :--- | :--- | :--- |
| `fixtures` | `created_at` | `kickoff` exists for match ordering; no `updated_at` in schema | `03-supabase-schema.md`, `types/database.ts` |
| `match_predictions_v2` | `updated_at` | `generated_at` also present (Spec 010 Slice 2) | `scripts/sync_upcoming_predictions_v2.py` L406–L407 |
| `team_tactical_profiles_v2` | `updated_at` | `data_as_of` also present (Spec 010 Slice 2) | `scripts/compute_tactical_profiles_v2.py` L522–L523 |
| `team_availability_snapshots` | `synced_at` | Indexed `(season, team_id, synced_at DESC)` | `supabase/migrations/20261219163000_spec010_free_data_contract.sql` L144 |
| `match_raw_stats` | `synced_at` | `match_date` exists for game date ordering | `supabase/migrations/20261219163000_spec010_free_data_contract.sql` L36 |

### Verified Columns for Prediction Workings (`match_predictions_v2` & `team_tactical_profiles_v2`)

Reuses the exact columns already selected in `app/v2/page.tsx` with **zero Python pipeline changes**:

- **`match_predictions_v2` (`V2_PREDICTION_SELECT`, `app/v2/page.tsx` L78):**
  `id, match_id, season, model_version, home_team_id, away_team_id, home_team, away_team, matchday, utc_date, status, home_score, away_score, prob_home, prob_draw, prob_away, lambda_home, lambda_away, rho_param, tactical_delta, chaos_rating, home_floor, home_ceiling, away_floor, away_ceiling, home_form, away_form, home_rest_days, away_rest_days, home_fatigued, away_fatigued, rest_scope, rest_mod_home_atk, rest_mod_away_atk, home_avail_share, away_avail_share, avail_mod_home_atk, avail_mod_away_atk, clash_chance_delta, clash_finish_delta, clash_territory_delta, clash_discipline_delta, is_cold_start, generated_at` (plus `updated_at` written by `sync_upcoming_predictions_v2.py`).
- **`team_tactical_profiles_v2` (`V2_PROFILE_SELECT`, `app/v2/page.tsx` L81):**
  `team_id, team, season, matches_played, xg_matches_played, csv_matches_played, idx_attacking_threat, idx_finishing_accuracy, idx_territorial_pressure, idx_defensive_solidity, idx_discipline, idx_shot_suppression, idx_territory_resistance, dc_attack, dc_defense, form_score, floor, ceiling, chaos_index, archetype, model_version`.

### Accurate Plain-English Content — "How This Model Works" Reference Box

Grounded directly in `scripts/dixon_coles_v2.py` (`v2.2-dc-free`):

- **Core model:** Time-decayed (`ξ = 0.0040`, ~173-day half-life), ridge-regularized (`τ² = 6.0`) Dixon-Coles bivariate Poisson model warm-started on 2025/26 Football-Data.co.uk data plus live 2026/27 match stats.
- **Effective goal target:** Blends actual goals with FPL xG/xGA and a non-negative OLS shot-to-goal proxy (`0.25 × goals + 0.60 × xG + 0.15 × shot-proxy` when all three are present; renormalized cleanly over available signals during CSV lag or historical seasons).
- **Base Projected xG (log-scale):**
  - Home: `log(λ_home) = μ + α_home + β_away + η_home`
  - Away: `log(λ_away) = μ + α_away + β_home`
  - Promoted clubs start with a conservative prior (`α = -0.18`, `β = +0.18`).
- **Pre-match modifiers (applied on log-rate scale, then clipped to `[-2.5, 2.2]`):**
  - **PL+CL Rest / Fatigue (`γ_rest = 0.05`):** Fixtures with `< 5.0` days rest are flagged fatigued; a bounded attack penalty (and half-sized defence penalty) ramps linearly between `5.0d` and `2.5d`.
  - **Squad Availability (`γ_avail = 0.25`):** Compares FPL `available_minutes_share` against a `0.88` healthy baseline (deficit capped at `0.35`, ramped in over the first 4 matches played).
- **From Projected xG to 1X2 %:** Evaluates a `0–8` goal bivariate Poisson scoreline matrix, applies the Dixon-Coles low-score correlation adjustment (`ρ`) to `0-0`, `0-1`, `1-0`, and `1-1`, normalizes probabilities to sum to `1.0000`, and sums lower-triangle (`H`), diagonal (`D`), and upper-triangle (`A`).
- **Market independence:** Strictly never reads `public.match_market_odds`.

### Environment Variables Checklist (`.env.local` & Vercel)

| Variable | Scope | Purpose | Notes |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client+Server | Existing Supabase project URL | Already configured |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public / Client+Server | Existing Supabase anon key | Already configured |
| `ADMIN_EMAIL` | **Server-only** | Exact allowlisted maintainer email for `/admin` access | Never prefix with `NEXT_PUBLIC_` |
| `GITHUB_ADMIN_TOKEN` | **Server-only** | Fine-grained GitHub PAT for reading workflow runs | Minimal permission: **Actions: Read-only** (scoped to this repo only) |
| `GITHUB_REPO_OWNER` | **Server-only** | GitHub repository owner/org | May already exist for `/api/admin/recalibrate` |
| `GITHUB_REPO_NAME` | **Server-only** | GitHub repository name | May already exist for `/api/admin/recalibrate` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only (Optional)** | Only needed if RLS ever restricts read access on admin queries | Current 5 tables allow public `SELECT` via RLS; keep strictly server-only if used |

### Proposed File Architecture (for `/dev` Phase)

- `middleware.ts` — Intercept `/admin` & `/admin/:path*`, refresh Supabase SSR cookies, verify `getClaims()`, enforce `ADMIN_EMAIL` allowlist (redirecting unauthenticated/unauthorized users to `/admin/login`).
- `lib/supabase/server.ts` — `@supabase/ssr` server client helper (`createServerClient` using Next.js `cookies()`).
- `lib/supabase/client.ts` — `@supabase/ssr` browser client helper (for `/admin/login` and Sign Out only).
- `lib/admin/auth.ts` — Shared server-only helper for checking `getClaims()` + `ADMIN_EMAIL` allowlist.
- `lib/admin/github.ts` — Server-only fetch for `GET /repos/{owner}/{repo}/actions/runs?per_page=15` with graceful unconfigured/error fallback and active cron schedule definitions.
- `lib/admin/dbSnapshots.ts` — Hardcoded 5-table allowlist, verified recency column map, total count + latest 10 rows query helper.
- `lib/admin/cronSchedule.ts` — Pure helper computing next UTC + UK (`Europe/London`) run time and relative countdown from the active cron expressions in `sync.yml` and `update_predictions_v2.yml`.
- `app/admin/layout.tsx` — Sets `metadata.robots = { index: false, follow: false }` for all `/admin` routes.
- `app/admin/login/page.tsx` — Private admin login page.
- `app/admin/page.tsx` — Server Component rendering the 3 Control Room sections.
- `components/admin/AdminLoginForm.tsx` — Client login form component.
- `components/admin/AutomationHealthSection.tsx` — Section 1 UI (Next Scheduled Run + last ~15 runs table).
- `components/admin/DatabaseSnapshotsSection.tsx` — Section 2 UI (tabbed table selector, count, freshness, horizontally scrollable last 10 rows).
- `components/admin/PredictionWorkingsSection.tsx` — Section 3 UI (matchweek filter, internal model fields, "How This Model Works" box).

### Security & Guardrails

- **Never** trust `supabase.auth.getSession()` on the server; always verify identity with `supabase.auth.getClaims()`.
- **Never** expose `ADMIN_EMAIL`, `GITHUB_ADMIN_TOKEN`, or `SUPABASE_SERVICE_ROLE_KEY` to client bundles or client props.
- **Never** accept arbitrary table names, column names, or SQL strings from the client for Database Snapshots.
- **Strictly Read-Only V1:** No DB inserts/updates/deletes, no manual workflow trigger buttons, and zero modifications to Python scripts, `.github/workflows/sync.yml`, `services/sync-worker/`, or `dev.*`.
- **No SEO Indexing:** `robots: { index: false, follow: false }` on `/admin` and `/admin/login`.
- **No Public Discovery:** Zero `/admin` links in `components/layout/SiteHeader.tsx`.

### Out of Scope (Future V2)

- Per-modifier xG delta breakdown (`drivers_json` emitted from Python pipeline)
- Manual workflow re-sync trigger buttons inside `/admin`
- Key Players Registry CRUD UI

---

## Acceptance Criteria

- [ ] `@supabase/ssr` is installed and configured with `lib/supabase/server.ts`, `lib/supabase/client.ts`, and `middleware.ts` (Next.js 15 App Router).
- [ ] Unauthenticated requests to `/admin` redirect to `/admin/login`.
- [ ] Server-side auth verification uses `getClaims()` (never `getSession()`) and checks the verified email against server-only `ADMIN_EMAIL`.
- [ ] Authenticated users whose email does not match `ADMIN_EMAIL` are signed out and redirected to `/admin/login` with an unauthorized error message.
- [ ] All `/admin` routes (`layout.tsx` covering `/admin` and `/admin/login`) emit `robots: { index: false, follow: false }`.
- [ ] `components/layout/SiteHeader.tsx` contains zero links to `/admin`.
- [ ] Server-only env vars (`ADMIN_EMAIL`, `GITHUB_ADMIN_TOKEN`, and any service role key) do not appear in client bundles or `NEXT_PUBLIC_*` variables.
- [ ] Section 1 fetches recent runs from `GET /repos/{owner}/{repo}/actions/runs` server-side, displays up to 15 runs (workflow name, trigger, status/conclusion badge, timestamp, duration, link to GitHub logs), and renders a clean fallback when unconfigured or on API error.
- [ ] Section 1 computes and displays the Next Scheduled Run (UTC, UK `Europe/London` local time, and relative countdown) from the active cron schedules in `sync.yml` (`0 23 * * *`, `0 13-20 * * 6,0`) and `update_predictions_v2.yml` (`0 6 * * *`, `30 23 * * 0,1,3,6`).
- [ ] Section 2 uses a strict hardcoded server-side allowlist of the 5 tables mapped to their verified recency columns (`fixtures`→`created_at`, `match_predictions_v2`→`updated_at`, `team_tactical_profiles_v2`→`updated_at`, `team_availability_snapshots`→`synced_at`, `match_raw_stats`→`synced_at`).
- [ ] Section 2 renders a tabbed/selectable viewer showing total row count, newest row timestamp ("freshness"), and a horizontally scrollable snapshot of the latest 10 rows.
- [ ] Section 3 provides a matchweek-filterable view of `match_predictions_v2` joined with live `public.fixtures` status/scores and `team_tactical_profiles_v2`, surfacing Projected xG (`lambda_home` vs `lambda_away`), exact H/D/A %, `form_score`, `Squad Avail %`, `Short Rest (PL/CL)` days, `Floor–Ceil`, `Chaos Rating`, `Tactical Delta`, directional clash deltas, modifier values, `model_version`, locked vs. live status, and last updated timestamp.
- [ ] Section 3 includes a plain-English "How This Model Works" reference box matching the real `v2.2-dc-free` math in `scripts/dixon_coles_v2.py` (no fabricated percentage weights).
- [ ] Zero DB writes, zero manual trigger buttons, and zero changes to Python scripts, `.github/workflows/sync.yml`, `services/sync-worker/`, or `dev.*`.
- [ ] `npm run build` / TypeScript type-check pass cleanly with zero new errors.

---

## Dev Handoff

- **Status:** Ready for QA / Review
- **Constraints honored:** Zero writes to Supabase, zero modifications to `.github/workflows/`, Python scripts, `services/sync-worker/`, `SiteHeader.tsx`, or `app/api/admin/recalibrate/route.ts`, and no git commit/push performed.

### Files Created / Modified
- `package.json`, `package-lock.json` — Installed `@supabase/ssr` (`^0.12.7`).
- `lib/supabase/client.ts` — Cookie-based `@supabase/ssr` browser client (`createBrowserClient`).
- `lib/supabase/server.ts` — Cookie-based `@supabase/ssr` server client (`createServerClient` using async `cookies()`).
- `lib/admin/auth.ts` — Server-only `verifyAdminAccess()` checking `supabase.auth.getClaims()` against trimmed, lowercased `process.env.ADMIN_EMAIL`.
- `middleware.ts` — Next.js 15 middleware matching `/admin` and `/admin/:path*`; refreshes SSR cookies, verifies `getClaims()`, redirects unauthenticated users to `/admin/login`, and signs out + redirects authenticated non-admin emails to `/admin/login?error=unauthorized`.
- `lib/admin/cronSchedule.ts` — Pure UTC cron parser/formatter computing next UTC time, UK local time (`Europe/London`), and relative countdown for active crons in `sync.yml` (`0 23 * * *`, `0 13-20 * * 6,0`) and `update_predictions_v2.yml` (`0 6 * * *`, `30 23 * * 0,1,3,6`).
- `lib/admin/github.ts` — Server-only fetch of `GET /repos/{owner}/{repo}/actions/runs?per_page=15` with graceful `unconfigured` and `error` fallbacks.
- `lib/admin/dbSnapshots.ts` — Strict hardcoded 5-table allowlist (`fixtures`, `match_predictions_v2`, `team_tactical_profiles_v2`, `team_availability_snapshots`, `match_raw_stats`). Queries `fixtures` where `status IN ('FINISHED', 'IN_PLAY', 'PAUSED')` ordered by `kickoff DESC` (falling back to `created_at DESC` if empty); keeps `updated_at` / `synced_at` for the other 4 tables.
- `lib/admin/predictionWorkings.ts` — Server-side query reusing `V2_PREDICTION_SELECT` (+ `updated_at`), `V2_PROFILE_SELECT`, and live `public.fixtures` status/score overlay for `v2.2-dc-free`.
- `app/admin/layout.tsx` — Sets `robots: { index: false, follow: false }` for all `/admin` routes.
- `app/admin/login/page.tsx` — Minimal private sign-in page with `unauthorized` / `misconfigured` inline error handling.
- `app/admin/page.tsx` — `force-dynamic` Server Component with defense-in-depth `verifyAdminAccess()`, rendering the 3 Control Room sections.
- `components/admin/AdminLoginForm.tsx` — Client login form using `@supabase/ssr` browser client.
- `components/admin/AdminSignOutButton.tsx` — Client sign-out button clearing auth cookies and redirecting to `/admin/login`.
- `components/admin/AutomationHealthSection.tsx` — Section 1 UI (Next Scheduled Run cards + last 15 GitHub Actions runs table + unconfigured/error fallback).
- `components/admin/DatabaseSnapshotsSection.tsx` — Section 2 UI (tabbed 5-table viewer, total count, freshness timestamp, horizontally scrollable last 10 rows).
- `components/admin/PredictionWorkingsSection.tsx` — Section 3 UI (matchweek selector, Projected xG, exact H/D/A %, raw `form_score`, `Squad Avail %`, `Short Rest (PL/CL)` days, `Floor–Ceil`, `Chaos Rating`, `Tactical Delta`, directional clash deltas, modifier values, `model_version`, lock state, live score overlay, and honest "How This Model Works" box).

### Required `.env.local` & Vercel Environment Variables
| Variable | Scope | Required | Notes |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Client + Server) | Yes | Already configured |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Client + Server) | Yes | Already configured |
| `ADMIN_EMAIL` | **Server-only** | Yes | Exact allowlisted maintainer email (case-insensitive trimmed). Never prefix with `NEXT_PUBLIC_`. |
| `GITHUB_ADMIN_TOKEN` | **Server-only** | Yes (for Section 1 runs) | Fine-grained GitHub PAT with **Actions: Read-only** scoped to this repo only |
| `GITHUB_REPO_OWNER` | **Server-only** | Yes (for Section 1 runs) | GitHub repository owner / org |
| `GITHUB_REPO_NAME` | **Server-only** | Yes (for Section 1 runs) | GitHub repository name |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Optional | Not currently used by `/admin` (all 5 tables allow public `SELECT` via RLS) |

### Checks Run
- `npx tsc --noEmit` — Passed (exit 0)
- `npm run build` — Passed (exit 0; `/admin`, `/admin/login`, and `Middleware` compiled cleanly)
