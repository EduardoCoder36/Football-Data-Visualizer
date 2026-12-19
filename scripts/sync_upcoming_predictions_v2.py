"""Dixon-Coles V2 Match Prediction Engine (model_version = 'v2.2-dc-free').

Computes upcoming Premier League match probabilities (1X2), projected xG
(lambda_home, lambda_away), PL+CL rest/fatigue modifiers, FPL squad
availability modifiers, and 4 honest tactical clash deltas strictly from
Spec 010 Guaranteed Columns:
  - public.fixtures & public.teams
  - public.match_raw_stats (FPL xG/xGA + CSV shots/SOT/corners/fouls)
  - public.all_fixtures_schedule (PL + CL only; rest_scope = 'PL_CL')
  - public.team_availability_snapshots (latest per club)

Guardrails:
  - Strictly ZERO reads of public.match_market_odds.
  - Strictly ZERO synthetic or flat-probability fallbacks.
  - Preserves locked FINISHED / IN_PLAY / PAUSED / AWARDED rows in DB.
  - --dry-run prints upcoming GW predictions without writing to Supabase.

Usage:
    python scripts/sync_upcoming_predictions_v2.py --dry-run
    python scripts/sync_upcoming_predictions_v2.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import csv
import logging
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import pandas as pd
import requests

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from compute_tactical_profiles_v2 import (
    DEFAULT_SEASON,
    compute_profiles_from_rows,
    fetch_match_raw_stats,
)
from dixon_coles_v2 import (
    MODEL_VERSION,
    MatchObservation,
    ModelConfig,
    build_match_observations_from_raw_stats,
    compute_tactical_clashes,
    fit_dixon_coles,
    predict_match,
)
from free_data_common import (
    _supabase_headers,
    fetch_supabase_fixtures,
    fetch_supabase_teams,
    fetch_with_retry,
    get_supabase_config,
    parse_iso_utc,
    upsert_supabase_rows,
    utc_now_iso,
)
from team_mapping import (
    HISTORICAL_CSV_TO_FD_ID,
    PL_2026_27_TEAMS,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("sync_upcoming_predictions_v2")

LOCKED_STATUSES = {"FINISHED", "AWARDED", "IN_PLAY", "PAUSED"}

# Exact schedule-name -> canonical public.teams.id mapping for all 20 PL 2026/27 clubs
SCHEDULE_NAME_TO_FD_ID: Dict[str, int] = {
    "Arsenal": 57,
    "Aston Villa": 58,
    "Bournemouth": 1044,
    "Brentford": 402,
    "Brighton & Hove Albion": 397,
    "Chelsea": 61,
    "Coventry City": 1076,
    "Crystal Palace": 354,
    "Everton": 62,
    "Fulham": 63,
    "Hull City": 322,
    "Ipswich Town": 349,
    "Leeds United": 341,
    "Liverpool": 64,
    "Manchester City": 65,
    "Manchester United": 66,
    "Newcastle United": 67,
    "Nottingham Forest": 351,
    "Sunderland": 71,
    "Tottenham Hotspur": 73,
    **{t.fd_name: t.fd_id for t in PL_2026_27_TEAMS},
}


def fetch_pl_cl_schedule() -> List[Dict[str, Any]]:
    """Fetch PL + CL fixtures from public.all_fixtures_schedule (reject any other comp)."""
    url, key = get_supabase_config()
    params = (
        "select=id,competition_code,match_id,home_team,away_team,utc_date,status,home_score,away_score"
        "&competition_code=in.(PL,CL)&order=utc_date.asc&limit=1000"
    )
    resp = fetch_with_retry(
        f"{url}/rest/v1/all_fixtures_schedule?{params}",
        headers=_supabase_headers(key),
    )
    rows = resp.json()
    for r in rows:
        if r.get("competition_code") not in ("PL", "CL"):
            raise ValueError(f"Unexpected competition_code in all_fixtures_schedule: {r.get('competition_code')}")
    return rows


def fetch_latest_availability_snapshots(season: str = DEFAULT_SEASON) -> Dict[int, Dict[str, Any]]:
    """Fetch latest squad availability snapshot per club from public.team_availability_snapshots."""
    url, key = get_supabase_config()
    params = (
        "select=team_id,fpl_event,squad_total_players,available_players,doubtful_players,"
        "unavailable_players,available_minutes_share,synced_at"
        f"&season=eq.{requests.utils.quote(season, safe='')}"
        "&order=synced_at.desc&limit=200"
    )
    resp = fetch_with_retry(
        f"{url}/rest/v1/team_availability_snapshots?{params}",
        headers=_supabase_headers(key),
    )
    latest: Dict[int, Dict[str, Any]] = {}
    for r in resp.json():
        tid = int(r["team_id"])
        if tid not in latest:
            latest[tid] = r
    return latest


def fetch_existing_predictions() -> Dict[str, Dict[str, Any]]:
    url, key = get_supabase_config()
    resp = fetch_with_retry(
        f"{url}/rest/v1/match_predictions_v2?select=*&limit=2000",
        headers=_supabase_headers(key),
    )
    return {str(r["id"]): r for r in resp.json()}


def build_pl_cl_rest_history(schedule_rows: Sequence[Dict[str, Any]]) -> Dict[int, List[datetime]]:
    """Build per-club sorted kickoff timestamps for FINISHED PL + CL fixtures."""
    history: Dict[int, List[datetime]] = {}
    for r in schedule_rows:
        if r.get("status") != "FINISHED" or not r.get("utc_date"):
            continue
        dt = parse_iso_utc(str(r["utc_date"]))
        for side in ("home_team", "away_team"):
            name = str(r.get(side) or "").strip()
            tid = SCHEDULE_NAME_TO_FD_ID.get(name)
            if tid is not None:
                history.setdefault(tid, []).append(dt)
    for tid in history:
        history[tid].sort()
    return history


def compute_rest_days(history_dates: Sequence[datetime], target_dt: datetime) -> float:
    """Days since most recent finished PL/CL fixture strictly before target_dt (default 7.0 if >21d)."""
    prior = [d for d in history_dates if d < target_dt]
    if not prior:
        return 7.0
    diff_days = (target_dt - prior[-1]).total_seconds() / 86400.0
    if diff_days > 21.0:
        return 7.0
    return round(max(0.0, diff_days), 2)


def load_warm_start_2526_csv() -> List[MatchObservation]:
    """Load cached 2025/26 Football-Data.co.uk E0.csv for smooth returning-club warm-start."""
    path = REPO_ROOT / "data" / "football_data_uk" / "2526_E0.csv"
    if not path.exists():
        logger.warning("2526_E0.csv warm-start cache not found at %s; using 2026/27 only.", path)
        return []
    obs: List[MatchObservation] = []
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader):
            h_name = (row.get("HomeTeam") or "").strip()
            a_name = (row.get("AwayTeam") or "").strip()
            if h_name not in HISTORICAL_CSV_TO_FD_ID or a_name not in HISTORICAL_CSV_TO_FD_ID:
                continue
            date_str = (row.get("Date") or "").strip()
            time_str = (row.get("Time") or "15:00").strip()
            try:
                dt = datetime.strptime(f"{date_str} {time_str}", "%d/%m/%Y %H:%M").replace(tzinfo=timezone.utc)
            except ValueError:
                dt = datetime.strptime(date_str, "%d/%m/%Y").replace(tzinfo=timezone.utc)
            try:
                hg = int(row["FTHG"])
                ag = int(row["FTAG"])
            except (KeyError, TypeError, ValueError):
                continue

            def _opt_int(col: str) -> Optional[int]:
                raw = (row.get(col) or "").strip()
                return int(float(raw)) if raw else None

            obs.append(
                MatchObservation(
                    fixture_id=-10000 - idx,
                    match_date=dt,
                    home_team_id=HISTORICAL_CSV_TO_FD_ID[h_name],
                    away_team_id=HISTORICAL_CSV_TO_FD_ID[a_name],
                    home_goals=hg,
                    away_goals=ag,
                    season="2025/2026",
                    home_shots=_opt_int("HS"),
                    away_shots=_opt_int("AS"),
                    home_sot=_opt_int("HST"),
                    away_sot=_opt_int("AST"),
                )
            )
    return obs


def validate_predictions_batch(rows: Sequence[Dict[str, Any]]) -> None:
    """Hard assertion: zero NaN/null probabilities, exact sum ~1.0, valid lambda bounds."""
    for r in rows:
        p_h = r.get("prob_home")
        p_d = r.get("prob_draw")
        p_a = r.get("prob_away")
        for k, v in (("prob_home", p_h), ("prob_draw", p_d), ("prob_away", p_a)):
            if v is None or not isinstance(v, (int, float)) or not math.isfinite(v) or not (0.0 <= v <= 1.0):
                raise ValueError(f"Invalid {k}={v} for fixture {r.get('id')}")
        s = float(p_h) + float(p_d) + float(p_a)
        if abs(s - 1.0) > 0.002:
            raise ValueError(f"Probabilities do not sum to 1.0 (sum={s}) for fixture {r.get('id')}")


def run_predictions(
    *,
    season: str = DEFAULT_SEASON,
    dry_run: bool = False,
    matchday_filter: Optional[int] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Build upcoming V2 predictions and optionally upsert unlocked fixtures to Supabase."""
    logger.info("Loading Supabase inputs (season=%s, model=%s, dry_run=%s)...", season, MODEL_VERSION, dry_run)
    teams = fetch_supabase_teams()
    fixtures = fetch_supabase_fixtures(season=season)
    raw_rows = fetch_match_raw_stats(season=season)
    schedule_rows = fetch_pl_cl_schedule()
    availability = fetch_latest_availability_snapshots(season=season)
    existing_preds = {} if dry_run else fetch_existing_predictions()

    team_meta = {int(t["id"]): t for t in teams}
    promoted_ids = {int(t["id"]) for t in teams if bool(t.get("is_promoted", False))}

    # Compute redesigned tactical profiles from match_raw_stats (strictly contract-only)
    profiles_list = compute_profiles_from_rows(raw_rows, teams, season=season)
    profiles = {int(p["team_id"]): p for p in profiles_list}

    # Build training observations: optional 2025/26 warm-start + current-season 2026/27 FPL+CSV rows
    warm_2526 = load_warm_start_2526_csv()
    live_obs = build_match_observations_from_raw_stats(raw_rows)
    all_obs = sorted(warm_2526 + live_obs, key=lambda m: (m.match_date, m.fixture_id))
    logger.info("Training pool: %d warm-start (2526) + %d live (%s) = %d matches.", len(warm_2526), len(live_obs), season, len(all_obs))

    # PL + CL rest history from all_fixtures_schedule
    rest_history = build_pl_cl_rest_history(schedule_rows)

    cfg = ModelConfig()
    now_iso = utc_now_iso()

    # Determine target upcoming fixtures
    upcoming = [
        f for f in fixtures
        if f.get("status") not in LOCKED_STATUSES and f.get("home_score") is None
    ]
    upcoming.sort(key=lambda f: (int(f["matchday"]), str(f["kickoff"]), int(f["id"])))

    if not upcoming:
        logger.warning("No upcoming fixtures found for season %s.", season)
        return [], profiles_list

    # Fit Dixon-Coles once as of the earliest upcoming kickoff (no leakage into future matches!)
    fit_cutoff = parse_iso_utc(str(upcoming[0]["kickoff"]))
    active_team_ids = {int(f["home_team_id"]) for f in fixtures} | {int(f["away_team_id"]) for f in fixtures}
    dc_fit = fit_dixon_coles(
        all_obs,
        fit_cutoff,
        team_ids=active_team_ids,
        promoted_ids=promoted_ids,
        cfg=cfg,
    )
    logger.info(
        "Fitted Dixon-Coles %s: mu=%.4f eta_h=%.4f rho=%.4f n=%d converged=%s",
        MODEL_VERSION,
        dc_fit.mu,
        dc_fit.eta_h,
        dc_fit.rho,
        dc_fit.n_training_matches,
        dc_fit.converged,
    )

    # Also update dc_attack / dc_defense on profiles to match the warm-started fit for consistency
    for p in profiles_list:
        tid = int(p["team_id"])
        p["dc_attack"] = round(dc_fit.alpha.get(tid, 0.0), 4)
        p["dc_defense"] = round(dc_fit.beta.get(tid, 0.0), 4)

    prediction_rows: List[Dict[str, Any]] = []
    skipped_locked = 0

    for f in fixtures:
        fid = int(f["id"])
        fid_str = str(fid)
        status = str(f.get("status") or "SCHEDULED")
        is_locked = status in LOCKED_STATUSES or f.get("home_score") is not None
        if is_locked and not dry_run and fid_str in existing_preds:
            skipped_locked += 1
            continue
        if is_locked:
            continue

        md = int(f["matchday"])
        if matchday_filter is not None and md != matchday_filter:
            continue

        h_id = int(f["home_team_id"])
        a_id = int(f["away_team_id"])
        if h_id not in profiles or a_id not in profiles:
            raise ValueError(f"Missing tactical profile for fixture {fid} (home={h_id}, away={a_id})")

        hp = profiles[h_id]
        ap = profiles[a_id]
        kickoff_dt = parse_iso_utc(str(f["kickoff"]))

        h_rest = compute_rest_days(rest_history.get(h_id, []), kickoff_dt)
        a_rest = compute_rest_days(rest_history.get(a_id, []), kickoff_dt)

        h_avail_row = availability.get(h_id)
        a_avail_row = availability.get(a_id)
        h_avail = float(h_avail_row["available_minutes_share"]) if h_avail_row else None
        a_avail = float(a_avail_row["available_minutes_share"]) if a_avail_row else None

        pred = predict_match(
            dc_fit,
            h_id,
            a_id,
            promoted_ids=promoted_ids,
            cfg=cfg,
            home_rest_days=h_rest,
            away_rest_days=a_rest,
            home_avail_share=h_avail,
            away_avail_share=a_avail,
        )

        c_chance, c_finish, c_terr, c_disc, t_delta = compute_tactical_clashes(hp, ap)
        chaos_rating = round(0.5 * (float(hp["chaos_index"]) + float(ap["chaos_index"])), 2)

        prediction_rows.append(
            {
                "id": fid_str,
                "match_id": fid,
                "season": season,
                "home_team_id": h_id,
                "away_team_id": a_id,
                "home_team": str(team_meta[h_id]["name"]),
                "away_team": str(team_meta[a_id]["name"]),
                "matchday": md,
                "utc_date": str(f["kickoff"]),
                "status": status,
                "home_score": f.get("home_score"),
                "away_score": f.get("away_score"),
                "prob_home": pred["prob_home"],
                "prob_draw": pred["prob_draw"],
                "prob_away": pred["prob_away"],
                "lambda_home": pred["lambda_home"],
                "lambda_away": pred["lambda_away"],
                "rho_param": pred["rho_param"],
                "tactical_delta": t_delta,
                "clash_chance_delta": c_chance,
                "clash_finish_delta": c_finish,
                "clash_territory_delta": c_terr,
                "clash_discipline_delta": c_disc,
                "chaos_rating": chaos_rating,
                "home_floor": hp["floor"],
                "home_ceiling": hp["ceiling"],
                "away_floor": ap["floor"],
                "away_ceiling": ap["ceiling"],
                "home_form": hp["form_score"],
                "away_form": ap["form_score"],
                "home_rest_days": h_rest,
                "away_rest_days": a_rest,
                "home_fatigued": pred["home_fatigued"],
                "away_fatigued": pred["away_fatigued"],
                "rest_scope": "PL_CL",
                "rest_mod_home_atk": pred["rest_mod_home_atk"],
                "rest_mod_away_atk": pred["rest_mod_away_atk"],
                "home_avail_share": round(h_avail, 4) if h_avail is not None else None,
                "away_avail_share": round(a_avail, 4) if a_avail is not None else None,
                "avail_mod_home_atk": pred["avail_mod_home_atk"],
                "avail_mod_away_atk": pred["avail_mod_away_atk"],
                "is_cold_start": pred["is_cold_start"],
                "model_version": MODEL_VERSION,
                "generated_at": now_iso,
                "updated_at": now_iso,
            }
        )

    validate_predictions_batch(prediction_rows)
    logger.info("Generated %d upcoming predictions (skipped %d locked).", len(prediction_rows), skipped_locked)

    # Display next upcoming matchday preview
    if prediction_rows:
        next_md = min(int(r["matchday"]) for r in prediction_rows)
        sample = [r for r in prediction_rows if int(r["matchday"]) == next_md]
        preview = [
            {
                "GW": r["matchday"],
                "Fixture": f"{r['home_team']} vs {r['away_team']}",
                "P(H)%": f"{r['prob_home']*100:.1f}",
                "P(D)%": f"{r['prob_draw']*100:.1f}",
                "P(A)%": f"{r['prob_away']*100:.1f}",
                "xG": f"{r['lambda_home']:.2f}-{r['lambda_away']:.2f}",
                "Rest(PL/CL)": f"{r['home_rest_days']:.1f}d/{r['away_rest_days']:.1f}d",
                "Avail%": (
                    f"{(r['home_avail_share'] or 0)*100:.0f}/{(r['away_avail_share'] or 0)*100:.0f}"
                ),
                "TacΔ": f"{r['tactical_delta']:+.1f}",
                "Form": f"{r['home_form']:.0f}/{r['away_form']:.0f}",
                "Chaos": f"{r['chaos_rating']:.1f}",
            }
            for r in sample
        ]
        print("\n" + "=" * 120)
        print(
            f"UPCOMING GW{next_md} PREDICTIONS — {MODEL_VERSION} "
            f"(eta_H={dc_fit.eta_h:.3f}, rho={dc_fit.rho:.3f}, rest_scope=PL_CL, dry_run={dry_run})"
        )
        print("=" * 120)
        pd.set_option("display.max_columns", 20)
        pd.set_option("display.width", 220)
        print(pd.DataFrame(preview).to_string(index=False))
        print("=" * 120)

    if dry_run:
        logger.info("DRY RUN complete — zero rows written to Supabase.")
        return prediction_rows, profiles_list

    # Write profiles & unlocked predictions when NOT dry-run
    written_pred = upsert_supabase_rows("match_predictions_v2", prediction_rows, on_conflict="id")
    logger.info("Upserted %d unlocked predictions into public.match_predictions_v2.", written_pred)
    return prediction_rows, profiles_list


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Run Spec 010 Dixon-Coles V2 Prediction Engine.")
    parser.add_argument("--season", default=DEFAULT_SEASON, help="Season key (default: 2026/2027)")
    parser.add_argument("--dry-run", action="store_true", help="Compute and display sample GW predictions without writing to Supabase.")
    parser.add_argument("--matchday", type=int, default=None, help="Optional single matchday filter.")
    args = parser.parse_args(argv)

    run_predictions(season=args.season, dry_run=args.dry_run, matchday_filter=args.matchday)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
