# Deprecated & Quarantined Scripts

These scripts were moved here during **Phase 1: Data Integrity Cleanup (Task 011)** because they were either broken, dead (stale FBref/Understat/CSV pipelines), or actively polluting Supabase tables with wrong-season or synthetic data.

See [`docs/data-architecture-audit.md`](../../docs/data-architecture-audit.md) for the full root-cause audit and replacement plan.

## Quarantined Scripts

### Broken / Polluting Pipeline Scripts (5)
- `sync_match_raw_stats.py` — Hardcoded `season=2024`, generated MD5-fabricated synthetic stats, and duplicated writes to `public.team_trajectories`.
- `sync_cups_and_europe.py` — Hardcoded `season=2024` shifted +2 years into `public.all_fixtures_schedule` (`FA`, `EFL`, `UEL`, `UECL`).
- `fetch_raw_stats_v2.py` — Broken Understat / `soccerdata.MatchHistory` ingestion into `public.team_raw_stats`.
- `fetch_tactical_data.py` — Hardcoded `2025-2026` FBref scrape into legacy `public.team_tactical_profiles`.
- `sync_upcoming_predictions.py` — Legacy V1 FBref + static CSV prediction sync into `public.match_predictions`.

### Unscheduled Dead FBref Scripts (4)
- `build_weighted_tactical_profiles.py`
- `fetch_rolling_matches.py`
- `backtest_predictions.py`
- `sync_to_supabase.py`
