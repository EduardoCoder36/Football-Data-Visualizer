"""Official FPL API player-level telemetry ingester (Spec 016 — £0/month Free Data Contract).

Fetches season player snapshots from bootstrap-static/ and per-fixture GW match logs
from event/{gw}/live/ (accepting finished OR finished_provisional fixtures), with
Double Gameweek disambiguation via element-summary/{player_id}/.

Target tables (dual-schema sync when NOT running --dry-run):
  - public.fpl_player_snapshots & dev.fpl_player_snapshots
  - public.fpl_player_gw_logs   & dev.fpl_player_gw_logs

Usage:
  .\.venv\Scripts\python.exe scripts/ingest_fpl_player_telemetry.py --dry-run --output-json scratch/fpl_player_telemetry_dry_run.json
  .\.venv\Scripts\python.exe scripts/ingest_fpl_player_telemetry.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from free_data_common import (  # noqa: E402
    fetch_with_retry,
    table_exists_in_supabase,
    upsert_supabase_rows,
    utc_now_iso,
)
from team_mapping import (  # noqa: E402
    get_team_by_fpl_id,
    validate_fpl_teams_payload,
)

FPL_BASE_URL = "https://fantasy.premierleague.com/api"
POSITION_BY_TYPE: Dict[int, str] = {1: "GK", 2: "DEF", 3: "MID", 4: "FWD"}

# Position-relative price tier cutoffs grounded in live 2026/27 FPL prices (£m).
# Tuple format: (max_cheap_inclusive, max_mid_inclusive)
PRICE_TIER_BANDS: Dict[str, Tuple[float, float]] = {
    "GK": (4.6, 5.1),
    "DEF": (4.6, 5.5),
    "MID": (5.6, 7.4),
    "FWD": (5.9, 7.5),
}


def _to_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        parsed = float(val)
        return parsed if math.isfinite(parsed) else default
    except (TypeError, ValueError):
        return default


def _to_int(val: Any, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        parsed = float(val)
        return int(parsed) if math.isfinite(parsed) else default
    except (TypeError, ValueError):
        return default


def classify_price_tier(position: str, price_m: float) -> str:
    """Classify a player into cheap / mid / expensive relative to their position."""
    cheap_max, mid_max = PRICE_TIER_BANDS[position]
    if price_m <= cheap_max + 1e-9:
        return "cheap"
    if price_m <= mid_max + 1e-9:
        return "mid"
    return "expensive"


def compute_defcon_hit(
    position: str,
    *,
    cbi: int,
    tackles: int,
    recoveries: int,
    defensive_contribution: int,
) -> bool:
    """Compute 2026/27 per-match DefCon threshold hit.

    - DEF: 10+ CBIT (clearances, blocks, interceptions + tackles)
    - MID / FWD: 12+ CBIRT (CBIT + recoveries)
    - GK: ineligible
    """
    if position == "GK":
        return False
    if position == "DEF":
        total = max(defensive_contribution, cbi + tackles)
        return total >= 10
    total = max(defensive_contribution, cbi + tackles + recoveries)
    return total >= 12


def detect_dgw_teams(fpl_fixtures: List[Dict[str, Any]]) -> Set[Tuple[int, int]]:
    """Return set of (gw, fpl_team_id) pairs with >1 fixture in that GW."""
    counts: Dict[Tuple[int, int], int] = defaultdict(int)
    for fx in fpl_fixtures:
        event = fx.get("event")
        if event is None:
            continue
        gw = int(event)
        counts[(gw, int(fx["team_h"]))] += 1
        counts[(gw, int(fx["team_a"]))] += 1
    return {key for key, count in counts.items() if count > 1}


def resolve_as_of_gw(
    events: List[Dict[str, Any]],
    completed_gws: List[int],
) -> int:
    """Resolve the latest gameweek that has finished or finished_provisional data."""
    if completed_gws:
        return max(completed_gws)
    finished = [int(ev["id"]) for ev in events if ev.get("finished")]
    if finished:
        return max(finished)
    for ev in events:
        if ev.get("is_current"):
            return int(ev["id"])
    return 1


def build_player_snapshots(
    bootstrap: Dict[str, Any],
    *,
    season: str,
    as_of_gw: int,
    synced_at: str,
) -> List[Dict[str, Any]]:
    """Build fpl_player_snapshots rows for all active/selectable FPL elements."""
    fpl_teams = bootstrap.get("teams", [])
    validate_fpl_teams_payload(fpl_teams)

    rows: List[Dict[str, Any]] = []
    for elem in bootstrap.get("elements", []):
        if elem.get("status") == "u" or elem.get("removed"):
            continue
        elem_type = _to_int(elem.get("element_type"))
        if elem_type not in POSITION_BY_TYPE:
            continue
        pos = POSITION_BY_TYPE[elem_type]
        fpl_tid = _to_int(elem.get("team"))
        canon = get_team_by_fpl_id(fpl_tid)
        now_cost = _to_int(elem.get("now_cost"))
        if now_cost <= 0:
            continue
        price_m = round(now_cost / 10.0, 2)
        price_tier = classify_price_tier(pos, price_m)
        pid = _to_int(elem.get("id"))
        cop_raw = elem.get("chance_of_playing_next_round")
        cop = int(cop_raw) if cop_raw is not None else None

        rows.append(
            {
                "id": f"{season}_{pid}",
                "season": season,
                "fpl_player_id": pid,
                "fpl_code": _to_int(elem.get("code")) or None,
                "web_name": str(elem.get("web_name") or "").strip() or f"Player {pid}",
                "first_name": str(elem.get("first_name") or "").strip(),
                "second_name": str(elem.get("second_name") or "").strip(),
                "team_id": canon.fd_id,
                "fpl_team_id": fpl_tid,
                "team_tla": canon.fpl_short_name,
                "team_name": canon.fd_name,
                "element_type": elem_type,
                "position": pos,
                "now_cost": now_cost,
                "price_m": price_m,
                "price_tier": price_tier,
                "selected_by_percent": round(max(0.0, min(100.0, _to_float(elem.get("selected_by_percent")))), 2),
                "status": str(elem.get("status") or "a").strip() or "a",
                "chance_of_playing_next_round": cop,
                "news": str(elem.get("news") or "").strip(),
                "minutes": max(0, _to_int(elem.get("minutes"))),
                "starts": max(0, _to_int(elem.get("starts"))),
                "total_points": _to_int(elem.get("total_points")),
                "form": round(_to_float(elem.get("form")), 2),
                "points_per_game": round(_to_float(elem.get("points_per_game")), 2),
                "goals_scored": max(0, _to_int(elem.get("goals_scored"))),
                "assists": max(0, _to_int(elem.get("assists"))),
                "clean_sheets": max(0, _to_int(elem.get("clean_sheets"))),
                "goals_conceded": max(0, _to_int(elem.get("goals_conceded"))),
                "saves": max(0, _to_int(elem.get("saves"))),
                "yellow_cards": max(0, _to_int(elem.get("yellow_cards"))),
                "red_cards": max(0, _to_int(elem.get("red_cards"))),
                "bonus": max(0, _to_int(elem.get("bonus"))),
                "bps": _to_int(elem.get("bps")),
                "expected_goals": round(max(0.0, _to_float(elem.get("expected_goals"))), 2),
                "expected_assists": round(max(0.0, _to_float(elem.get("expected_assists"))), 2),
                "expected_goal_involvements": round(
                    max(0.0, _to_float(elem.get("expected_goal_involvements"))), 2
                ),
                "expected_goals_conceded": round(
                    max(0.0, _to_float(elem.get("expected_goals_conceded"))), 2
                ),
                "clearances_blocks_interceptions": max(
                    0, _to_int(elem.get("clearances_blocks_interceptions"))
                ),
                "tackles": max(0, _to_int(elem.get("tackles"))),
                "recoveries": max(0, _to_int(elem.get("recoveries"))),
                "defensive_contribution": max(0, _to_int(elem.get("defensive_contribution"))),
                "as_of_gw": as_of_gw,
                "synced_at": synced_at,
            }
        )

    return rows


def _fetch_dgw_player_stats(
    player_id: int,
    fpl_fixture_id: int,
    *,
    session: requests.Session,
    cache: Dict[int, Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    if player_id not in cache:
        resp = fetch_with_retry(f"{FPL_BASE_URL}/element-summary/{player_id}/", session=session)
        cache[player_id] = resp.json()
    for hist in cache[player_id].get("history", []):
        if _to_int(hist.get("fixture"), -1) == fpl_fixture_id:
            return hist
    return None


def build_player_gw_logs(
    bootstrap: Dict[str, Any],
    fpl_fixtures: List[Dict[str, Any]],
    *,
    season: str,
    synced_at: str,
    session: requests.Session,
    lookback_gws: Optional[int] = None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Build fpl_player_gw_logs rows for all finished or finished_provisional fixtures."""
    valid_elements: Dict[int, Dict[str, Any]] = {}
    for elem in bootstrap.get("elements", []):
        if elem.get("status") == "u" or elem.get("removed"):
            continue
        et = _to_int(elem.get("element_type"))
        if et not in POSITION_BY_TYPE:
            continue
        valid_elements[_to_int(elem["id"])] = {
            "team_fpl_id": _to_int(elem["team"]),
            "position": POSITION_BY_TYPE[et],
        }

    # Accept finished OR finished_provisional so weekend stats are not delayed
    done_fixtures: List[Dict[str, Any]] = [
        fx
        for fx in fpl_fixtures
        if fx.get("event") is not None and (fx.get("finished") or fx.get("finished_provisional"))
    ]
    all_completed_gws = sorted({int(fx["event"]) for fx in done_fixtures})
    if lookback_gws is not None and lookback_gws > 0 and len(all_completed_gws) > lookback_gws:
        target_gws = all_completed_gws[-lookback_gws:]
    else:
        target_gws = all_completed_gws
    target_gw_set = set(target_gws)

    fx_by_id: Dict[int, Dict[str, Any]] = {
        int(fx["id"]): fx for fx in done_fixtures if int(fx["event"]) in target_gw_set
    }
    dgw_teams = detect_dgw_teams(fpl_fixtures)
    summary_cache: Dict[int, Dict[str, Any]] = {}

    logs: List[Dict[str, Any]] = []
    defcon_hits_by_pos: Dict[str, int] = {"GK": 0, "DEF": 0, "MID": 0, "FWD": 0}
    dgw_calls = 0

    for gw in target_gws:
        resp = fetch_with_retry(f"{FPL_BASE_URL}/event/{gw}/live/", session=session)
        live_elements = resp.json().get("elements", [])
        for elem in live_elements:
            pid = _to_int(elem.get("id"))
            meta = valid_elements.get(pid)
            if meta is None:
                continue
            fpl_tid = meta["team_fpl_id"]
            pos = meta["position"]
            canon_team = get_team_by_fpl_id(fpl_tid)
            raw_stats = elem.get("stats", {})

            explain_list = elem.get("explain", [])
            if not explain_list:
                continue

            for exp in explain_list:
                fpl_fid = _to_int(exp.get("fixture"), -1)
                fx = fx_by_id.get(fpl_fid)
                if fx is None:
                    continue

                is_dgw = (gw, fpl_tid) in dgw_teams
                if is_dgw:
                    hist = _fetch_dgw_player_stats(pid, fpl_fid, session=session, cache=summary_cache)
                    if hist is None:
                        continue
                    stats = hist
                    dgw_calls += 1
                else:
                    stats = raw_stats

                mins = max(0, _to_int(stats.get("minutes")))
                starts = max(0, _to_int(stats.get("starts")))
                if mins == 0 and starts == 0:
                    continue

                home_fpl = int(fx["team_h"])
                away_fpl = int(fx["team_a"])
                was_home = fpl_tid == home_fpl
                opp_fpl = away_fpl if was_home else home_fpl
                canon_opp = get_team_by_fpl_id(opp_fpl)

                cbi = max(0, _to_int(stats.get("clearances_blocks_interceptions")))
                tackles = max(0, _to_int(stats.get("tackles")))
                recoveries = max(0, _to_int(stats.get("recoveries")))
                def_contrib = max(0, _to_int(stats.get("defensive_contribution")))
                dc_hit = compute_defcon_hit(
                    pos,
                    cbi=cbi,
                    tackles=tackles,
                    recoveries=recoveries,
                    defensive_contribution=def_contrib,
                )
                if dc_hit:
                    defcon_hits_by_pos[pos] += 1

                logs.append(
                    {
                        "id": f"{season}_{pid}_{fpl_fid}",
                        "season": season,
                        "fpl_player_id": pid,
                        "fpl_fixture_id": fpl_fid,
                        "gw": gw,
                        "team_id": canon_team.fd_id,
                        "opponent_team_id": canon_opp.fd_id,
                        "was_home": was_home,
                        "finished_provisional": bool(fx.get("finished_provisional")) and not bool(fx.get("finished")),
                        "minutes": mins,
                        "starts": starts,
                        "total_points": _to_int(stats.get("total_points")),
                        "goals_scored": max(0, _to_int(stats.get("goals_scored"))),
                        "assists": max(0, _to_int(stats.get("assists"))),
                        "clean_sheets": max(0, _to_int(stats.get("clean_sheets"))),
                        "goals_conceded": max(0, _to_int(stats.get("goals_conceded"))),
                        "saves": max(0, _to_int(stats.get("saves"))),
                        "yellow_cards": max(0, _to_int(stats.get("yellow_cards"))),
                        "red_cards": max(0, _to_int(stats.get("red_cards"))),
                        "bonus": max(0, _to_int(stats.get("bonus"))),
                        "bps": _to_int(stats.get("bps")),
                        "expected_goals": round(max(0.0, _to_float(stats.get("expected_goals"))), 2),
                        "expected_assists": round(max(0.0, _to_float(stats.get("expected_assists"))), 2),
                        "expected_goal_involvements": round(
                            max(0.0, _to_float(stats.get("expected_goal_involvements"))), 2
                        ),
                        "expected_goals_conceded": round(
                            max(0.0, _to_float(stats.get("expected_goals_conceded"))), 2
                        ),
                        "clearances_blocks_interceptions": cbi,
                        "tackles": tackles,
                        "recoveries": recoveries,
                        "defensive_contribution": def_contrib,
                        "defcon_hit": dc_hit,
                        "synced_at": synced_at,
                    }
                )

    summary = {
        "completed_gws_total": all_completed_gws,
        "gws_fetched": target_gws,
        "fixtures_covered": len(fx_by_id),
        "provisional_fixtures": sum(
            1 for fx in fx_by_id.values() if fx.get("finished_provisional") and not fx.get("finished")
        ),
        "dgw_team_events_detected": len(dgw_teams),
        "dgw_disambiguated_player_rows": dgw_calls,
        "element_summary_calls": len(summary_cache),
        "defcon_hits_by_pos": defcon_hits_by_pos,
    }
    return logs, summary


def validate_telemetry(snapshots: List[Dict[str, Any]], logs: List[Dict[str, Any]]) -> None:
    if not snapshots:
        raise ValueError("Empty fpl_player_snapshots payload.")
    if not logs:
        raise ValueError("Empty fpl_player_gw_logs payload.")
    seen_snap = set()
    for s in snapshots:
        if s["fpl_player_id"] in seen_snap:
            raise ValueError(f"Duplicate snapshot player_id={s['fpl_player_id']}")
        seen_snap.add(s["fpl_player_id"])
        if not (0.0 <= s["selected_by_percent"] <= 100.0):
            raise ValueError(f"Invalid ownership for {s['web_name']}: {s['selected_by_percent']}")
        if s["price_tier"] not in ("cheap", "mid", "expensive"):
            raise ValueError(f"Invalid price_tier for {s['web_name']}: {s['price_tier']}")
    for row in logs:
        if row["minutes"] < 0 or row["minutes"] > 130:
            raise ValueError(f"Invalid minutes in log {row['id']}: {row['minutes']}")
        if not math.isfinite(row["expected_goal_involvements"]):
            raise ValueError(f"Non-finite xGI in log {row['id']}")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Ingest Official FPL player snapshots & GW match logs.")
    parser.add_argument("--season", default="2026/2027", help="Season label (default: 2026/2027)")
    parser.add_argument("--lookback-gws", type=int, default=0, help="Optional limit to last N completed/provisional GWs (0 = all)")
    parser.add_argument("--dry-run", action="store_true", help="Skip Supabase writes and validate locally")
    parser.add_argument("--output-json", default="", help="Optional path to save snapshots + GW logs JSON")
    args = parser.parse_args(argv)

    synced_at = utc_now_iso()
    session = requests.Session()

    print(f"[FPL-Players] Fetching bootstrap-static & fixtures (season={args.season}, dry_run={args.dry_run})...")
    bootstrap = fetch_with_retry(f"{FPL_BASE_URL}/bootstrap-static/", session=session).json()
    fpl_fixtures = fetch_with_retry(f"{FPL_BASE_URL}/fixtures/", session=session).json()

    lookback = args.lookback_gws if args.lookback_gws > 0 else None
    gw_logs, stats_summary = build_player_gw_logs(
        bootstrap,
        fpl_fixtures,
        season=args.season,
        synced_at=synced_at,
        session=session,
        lookback_gws=lookback,
    )
    as_of_gw = resolve_as_of_gw(bootstrap.get("events", []), stats_summary["completed_gws_total"])
    snapshots = build_player_snapshots(bootstrap, season=args.season, as_of_gw=as_of_gw, synced_at=synced_at)

    validate_telemetry(snapshots, gw_logs)

    tier_counts: Dict[str, Dict[str, int]] = defaultdict(lambda: {"cheap": 0, "mid": 0, "expensive": 0})
    for s in snapshots:
        tier_counts[s["position"]][s["price_tier"]] += 1

    print(
        f"[FPL-Players] Built {len(snapshots)} snapshots (as_of_gw={as_of_gw}) and "
        f"{len(gw_logs)} GW match logs across {len(stats_summary['gws_fetched'])} GWs "
        f"(provisional fixtures: {stats_summary['provisional_fixtures']})."
    )
    print(f"[FPL-Players] DefCon hits across fetched GWs: {stats_summary['defcon_hits_by_pos']}")
    print(f"[FPL-Players] Price tier distribution: {dict(tier_counts)}")

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(
                {
                    "season": args.season,
                    "as_of_gw": as_of_gw,
                    "synced_at": synced_at,
                    "summary": {
                        "snapshot_count": len(snapshots),
                        "gw_log_count": len(gw_logs),
                        "tier_counts": dict(tier_counts),
                        **stats_summary,
                    },
                    "snapshots": snapshots,
                    "gw_logs": gw_logs,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"[FPL-Players] Wrote telemetry JSON to {out_path}")

    if args.dry_run:
        print("[FPL-Players] --dry-run enabled: skipping all Supabase writes.")
        return 0

    for schema in ("public", "dev"):
        if not table_exists_in_supabase("fpl_player_snapshots", schema=schema):
            raise RuntimeError(
                f"Table {schema}.fpl_player_snapshots does not exist in Supabase. "
                "Apply supabase/migrations/20261221120000_spec016_fpl_recommendations.sql first."
            )
        if not table_exists_in_supabase("fpl_player_gw_logs", schema=schema):
            raise RuntimeError(
                f"Table {schema}.fpl_player_gw_logs does not exist in Supabase. "
                "Apply supabase/migrations/20261221120000_spec016_fpl_recommendations.sql first."
            )
        w_snap = upsert_supabase_rows(
            "fpl_player_snapshots", snapshots, on_conflict="id", chunk_size=250, schema=schema
        )
        w_logs = upsert_supabase_rows(
            "fpl_player_gw_logs", gw_logs, on_conflict="id", chunk_size=500, schema=schema
        )
        print(f"[FPL-Players] Schema={schema}: upserted {w_snap} snapshots & {w_logs} GW logs.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
