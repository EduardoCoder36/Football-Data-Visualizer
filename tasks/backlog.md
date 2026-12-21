# Backlog

## In Progress

## QA / Review

## Up Next
- [005-automated-player-stats-sync](specs/005-automated-player-stats-sync.md) — Automate nightly post-matchday player stats sync (FPL + Understat + API-Football) to `dev` schema with partial-update resilience and error alerting

## Completed
- [019-hide-player-stats-and-visualizer-overhaul](specs/019-hide-player-stats-and-visualizer-overhaul.md) — Hide Player Stats from public navigation with non-destructive redirects and overhaul Visualisations & Comparisons to SplitPitch Light/Dark standards
- [015-post-match-insights-and-visuals](done/015-post-match-insights-and-visuals.md) — Upgrade `PostMatchCard.tsx` on `/matches` with 4 fan-friendly post-match insight cards (verdict, chance quality, keeper impact, shock factor) and 2 Recharts visuals (Shot Funnel, Today vs. Their Usual Self) grounded in real PL distributions
- [014-matches-page-redesign](done/014-matches-page-redesign.md) — Redesign `/matches` with fan-friendly Match Insights copy, `/v2`-parity matchweek scroller, distinct Post-Match vs. Pre-Match cards (4 charts + 6 KPI insights/placeholders), and tightened 11-row colour-coded comparison table
- [013-admin-control-room](done/013-admin-control-room.md) — Private read-only Admin Control Room (`/admin`) with `@supabase/ssr` auth (`getClaims()` + `ADMIN_EMAIL`), GitHub Actions run health & cron countdown, 5-table DB snapshot viewer, and internal V2 prediction workings
- [012-predictions-public-ui-and-underlying-form](done/012-predictions-public-ui-and-underlying-form.md) — Simplify public `/v2` Predictions UI by hiding model internals, switching `form_score` to pure xG/xGA last-5 with 5-level signal bars + tooltip, scaffolding hidden Key Player Out badge, and adding live Last 5 PL results
- [010-prediction-model-v2-understat-replacement](done/010-prediction-model-v2-understat-replacement.md) — Replace broken Understat V2 pipeline with free £0/month contract-first Dixon-Coles V2 model (`v2.2-dc-free`), Slice 3 UI cutover & GitHub Actions automation complete
- [011-phase1-data-integrity-cleanup](done/011-phase1-data-integrity-cleanup.md) — Disable polluting workflows, quarantine 9 broken/dead scripts, remove silent fake-data fallbacks, draft SQL purge script, and add honest empty states for affected UI surfaces
- [009-match-telemetry-cards](done/009-match-telemetry-cards.md) — Add telemetry-style Match Cards (6 KPIs + 4 Recharts charts), a `/matches` Gameweek Explorer with expandable cards & metrics table, and a featured card on the Home page
- [008-dynamic-floor-ceiling-ratings](done/008-dynamic-floor-ceiling-ratings.md) — Replace hardcoded floor/ceiling anchors with dynamic stats-driven ratings (50–100 scale, 50–70 promoted default) fed into V2 predictions
- [007-navigation-alignment-and-prediction-scroller](done/007-navigation-alignment-and-prediction-scroller.md) — Unify page navigation into SiteHeader (with Home button), remove redundant in-page nav bars (except player profiles), discontinue Legacy V1 access, and auto-center the current week in the V2 matchweek scroller
- [006-trajectory-rolling-8-zoom](done/006-trajectory-rolling-8-zoom.md) — Add a Rolling 8-match zoom option (3-way segmented control with Y-axis auto-scaling) to TrajectoryChart in both Comparison and Team Metrics modes
- [004-player-likeness-pixel-avatars](done/004-player-likeness-pixel-avatars.md) — Replace randomized DiceBear faces with pixelated real-player likeness portraits in club kit colours (with club-coloured fallback)
- [003-architectural-stadium-backdrop](done/003-architectural-stadium-backdrop.md) — Upgrade StadiumBackdrop into a subtle three-zone architectural stadium vista (sky/roof, tiered stands, mown pitch) with Light/Dark parity
- [002-light-mode-surface-and-card-polish](done/002-light-mode-surface-and-card-polish.md) — Soften light-mode stadium surfaces and convert Predictions & Player Stats cards/panels to adaptive Light/Dark styling
- [001-splitpitch-ui-refresh](done/001-splitpitch-ui-refresh.md) — Rebrand to SplitPitch with a bright summer-stadium UI, Light/Dark theme support, hero cards, and redesigned home page
