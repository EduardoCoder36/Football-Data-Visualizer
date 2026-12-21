"""Official FPL API ingester for Spec 010 (Slice 1 — £0/month Free Data Contract).

Fetches per-match xG, exact 90-min team xGA, goalkeeper saves, yellow/red cards
(with Double Gameweek disambiguation via element-summary/{player_id}/), and
current squad availability snapshots from bootstrap-static/.

Target tables (when NOT running --dry-run):
  - public.match_raw_stats (FPL-owned columns ONLY; CSV columns left untouched/NULL)
  - public.team_availability_snapshots

Usage:
  python scripts/ingest_fpl_match_stats.py --dry-run
  python scripts/ingest_fpl_match_stats.py --dry-run --output-json scratch/fpl_dry_run.json
  python scripts/ingest_fpl_match_stats.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from free_data_common import (  # noqa: E402
    fetch_supabase_fixtures,
    fetch_with_retry,
    parse_iso_utc,
    upsert_supabase_rows,
    utc_now_iso,
)
from team_mapping import (  # noqa: E402
    get_team_by_fd_id,
    get_team_by_fpl_id,
    validate_fpl_teams_payload,
)

FPL_BASE_URL = "https://fantasy.premierleague.com/api"
MAX_KICKOFF_DIFF_SECONDS = 24 * 3600


def _to_float(val: Any) -> float:
    if val is None or val == "":
        return 0.0
    return float(val)


def _to_int(val: Any) -> int:
    if val is None or val == "":
        return 0
    return int(float(val))


def detect_dgw_teams(fpl_fixtures: List[Dict[str, Any]]) -> Set[Tuple[int, int]]:
    """Return set of (fpl_event, fpl_team_id) pairs with >1 fixture in that GW."""
    counts: Dict[Tuple[int, int], int] = defaultdict(int)
    for fx in fpl_fixtures:
        event = fx.get("event")
        if event is None:
            continue
        gw = int(event)
        counts[(gw, int(fx["team_h"]))] += 1
        counts[(gw, int(fx["team_a"]))] += 1
    return {key for key, count in counts.items() if count > 1}


def resolve_fpl_event_for_snapshot(events: List[Dict[str, Any]]) -> int:
    """Pick the active or next FPL gameweek integer for snapshot metadata."""
    for ev in events:
        if ev.get("is_current"):
            return int(ev["id"])
    for ev in events:
        if ev.get("is_next"):
            return int(ev["id"])
    finished = [int(ev["id"]) for ev in events if ev.get("finished")]
    return max(finished) if finished else 1


def build_availability_snapshots(
    bootstrap: Dict[str, Any],
    *,
    season: str,
    synced_at: str,
) -> List[Dict[str, Any]]:
    """Build 20 public.team_availability_snapshots rows from bootstrap-static/."""
    fpl_teams = bootstrap.get("teams", [])
    validate_fpl_teams_payload(fpl_teams)

    fpl_event = resolve_fpl_event_for_snapshot(bootstrap.get("events", []))
    snapshot_date = synced_at[:10]

    by_team: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for elem in bootstrap.get("elements", []):
        fpl_tid = int(elem["team"])
        get_team_by_fpl_id(fpl_tid)  # Fail loudly if unmapped
        by_team[fpl_tid].append(elem)

    rows: List[Dict[str, Any]] = []
    for fpl_tid in sorted(by_team.keys()):
        canon = get_team_by_fpl_id(fpl_tid)
        players = by_team[fpl_tid]
        active_players = [p for p in players if p.get("status") != "u"]

        available = sum(1 for p in active_players if p.get("status") == "a")
        doubtful = sum(1 for p in active_players if p.get("status") == "d")
        unavailable = sum(1 for p in active_players if p.get("status") in ("i", "s", "n"))

        total_minutes = sum(_to_int(p.get("minutes")) for p in active_players)
        if total_minutes > 0:
            weighted_minutes = 0.0
            for p in active_players:
                mins = _to_int(p.get("minutes"))
                if p.get("status") == "a":
                    avail_weight = 1.0
                else:
                    cop = p.get("chance_of_playing_next_round")
                    avail_weight = (_to_float(cop) / 100.0) if cop is not None else 0.0
                weighted_minutes += mins * max(0.0, min(1.0, avail_weight))
            share = round(weighted_minutes / total_minutes, 4)
        else:
            share = 1.0

        absences = [
            {
                "web_name": p.get("web_name"),
                "element_type": _to_int(p.get("element_type")),
                "status": p.get("status"),
                "chance_of_playing_next_round": p.get("chance_of_playing_next_round"),
                "minutes": _to_int(p.get("minutes")),
                "news": (p.get("news") or "").strip(),
            }
            for p in active_players
            if p.get("status") in ("i", "s", "n", "d")
        ]
        absences.sort(key=lambda x: x["minutes"], reverse=True)

        rows.append(
            {
                "id": f"{season}_{canon.fd_id}_{snapshot_date}",
                "season": season,
                "team_id": canon.fd_id,
                "fpl_event": fpl_event,
                "squad_total_players": len(active_players),
                "available_players": available,
                "doubtful_players": doubtful,
                "unavailable_players": unavailable,
                "available_minutes_share": share,
                "key_absences_json": absences[:8],
                "source": "fpl_bootstrap_static",
                "synced_at": synced_at,
            }
        )

    return rows


def join_fpl_fixtures_to_db(
    db_fixtures: List[Dict[str, Any]],
    fpl_fixtures: List[Dict[str, Any]],
) -> Tuple[List[Tuple[Dict[str, Any], Dict[str, Any]]], List[str], List[int]]:
    """Join finished DB fixtures to FPL fixtures via (home_team_id, away_team_id).

    Returns (joined_pairs, errors, unmatched_db_fixture_ids).
    """
    fpl_by_pair: Dict[Tuple[int, int], Dict[str, Any]] = {}
    for fx in fpl_fixtures:
        home = get_team_by_fpl_id(int(fx["team_h"]))
        away = get_team_by_fpl_id(int(fx["team_a"]))
        key = (home.fd_id, away.fd_id)
        if key in fpl_by_pair:
            raise ValueError(f"Duplicate FPL fixture for pair {key} in same season payload.")
        fpl_by_pair[key] = fx

    joined: List[Tuple[Dict[str, Any], Dict[str, Any]]] = []
    errors: List[str] = []
    unmatched: List[int] = []

    for db_fx in db_fixtures:
        fid = int(db_fx["id"])
        home_id = int(db_fx["home_team_id"])
        away_id = int(db_fx["away_team_id"])
        get_team_by_fd_id(home_id)
        get_team_by_fd_id(away_id)

        fpl_fx = fpl_by_pair.get((home_id, away_id))
        if fpl_fx is None:
            unmatched.append(fid)
            continue

        if not (fpl_fx.get("finished") or fpl_fx.get("finished_provisional")):
            unmatched.append(fid)
            continue

        db_h = int(db_fx["home_score"])
        db_a = int(db_fx["away_score"])
        fpl_h = _to_int(fpl_fx.get("team_h_score"))
        fpl_a = _to_int(fpl_fx.get("team_a_score"))
        if db_h != fpl_h or db_a != fpl_a:
            errors.append(
                f"Score mismatch fixture_id={fid} (fpl_id={fpl_fx['id']}): "
                f"DB {db_h}-{db_a} vs FPL {fpl_h}-{fpl_a}"
            )
            continue

        db_kickoff = parse_iso_utc(db_fx["kickoff"])
        fpl_kickoff = parse_iso_utc(fpl_fx["kickoff_time"])
        diff_s = abs((db_kickoff - fpl_kickoff).total_seconds())
        if diff_s > MAX_KICKOFF_DIFF_SECONDS:
            errors.append(
                f"Kickoff mismatch fixture_id={fid} (fpl_id={fpl_fx['id']}): "
                f"DB {db_fx['kickoff']} vs FPL {fpl_fx['kickoff_time']} ({diff_s / 3600:.1f}h)"
            )
            continue

        joined.append((db_fx, fpl_fx))

    return joined, errors, unmatched


def _aggregate_team_metrics(player_rows: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Aggregate per-player match stats into one team-match dict."""
    if not player_rows:
        return None
    total_minutes = sum(_to_int(p["minutes"]) for p in player_rows)
    if total_minutes == 0:
        return None

    xg_sum = round(sum(_to_float(p["expected_goals"]) for p in player_rows), 2)
    saves_sum = sum(_to_int(p["saves"]) for p in player_rows)
    yc_sum = sum(_to_int(p["yellow_cards"]) for p in player_rows)
    rc_sum = sum(_to_int(p["red_cards"]) for p in player_rows)

    ninety_plus = [p for p in player_rows if _to_int(p["minutes"]) >= 90]
    gks = [p for p in player_rows if _to_int(p.get("element_type")) == 1 and _to_int(p["minutes"]) > 0]
    if ninety_plus:
        xga_exact = round(max(_to_float(p["expected_goals_conceded"]) for p in ninety_plus), 2)
    elif gks:
        xga_exact = round(max(_to_float(p["expected_goals_conceded"]) for p in gks), 2)
    else:
        xga_exact = None

    return {
        "expected_goals": xg_sum,
        "expected_goals_conceded": xga_exact,
        "goalkeeper_saves": saves_sum,
        "yellow_cards": yc_sum,
        "red_cards": rc_sum,
    }


def _fetch_dgw_player_fixture_stats(
    player_id: int,
    fpl_fixture_id: int,
    element_type: int,
    *,
    session: requests.Session,
    cache: Dict[int, Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Fetch exact single-match stats for a DGW player from element-summary/."""
    if player_id not in cache:
        resp = fetch_with_retry(f"{FPL_BASE_URL}/element-summary/{player_id}/", session=session)
        cache[player_id] = resp.json()
    for hist in cache[player_id].get("history", []):
        if int(hist.get("fixture", -1)) == fpl_fixture_id:
            return {
                "element_type": element_type,
                "minutes": hist.get("minutes", 0),
                "expected_goals": hist.get("expected_goals", 0),
                "expected_goals_conceded": hist.get("expected_goals_conceded", 0),
                "saves": hist.get("saves", 0),
                "yellow_cards": hist.get("yellow_cards", 0),
                "red_cards": hist.get("red_cards", 0),
            }
    return None


def build_match_raw_stats_rows(
    joined_pairs: List[Tuple[Dict[str, Any], Dict[str, Any]]],
    bootstrap: Dict[str, Any],
    fpl_fixtures: List[Dict[str, Any]],
    *,
    season: str,
    synced_at: str,
    session: requests.Session,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Build per-team-match rows for public.match_raw_stats from FPL live telemetry."""
    element_meta: Dict[int, Dict[str, int]] = {
        int(e["id"]): {
            "team": int(e["team"]),
            "element_type": int(e["element_type"]),
        }
        for e in bootstrap.get("elements", [])
    }
    dgw_teams = detect_dgw_teams(fpl_fixtures)

    gws_needed = sorted({int(fpl_fx["event"]) for _, fpl_fx in joined_pairs if fpl_fx.get("event")})
    gw_live_index: Dict[int, Dict[int, List[Dict[str, Any]]]] = {}

    for gw in gws_needed:
        resp = fetch_with_retry(f"{FPL_BASE_URL}/event/{gw}/live/", session=session)
        live_elements = resp.json().get("elements", [])
        by_fixture: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
        for elem in live_elements:
            eid = int(elem["id"])
            meta = element_meta.get(eid)
            if meta is None:
                continue
            stats = elem.get("stats", {})
            for exp in elem.get("explain", []):
                fx_id = int(exp["fixture"])
                by_fixture[fx_id].append(
                    {
                        "id": eid,
                        "team": meta["team"],
                        "element_type": meta["element_type"],
                        "minutes": stats.get("minutes", 0),
                        "expected_goals": stats.get("expected_goals", 0),
                        "expected_goals_conceded": stats.get("expected_goals_conceded", 0),
                        "saves": stats.get("saves", 0),
                        "yellow_cards": stats.get("yellow_cards", 0),
                        "red_cards": stats.get("red_cards", 0),
                    }
                )
        gw_live_index[gw] = by_fixture

    summary_cache: Dict[int, Dict[str, Any]] = {}
    rows: List[Dict[str, Any]] = []
    dgw_disambiguated_teams = 0
    pending_xg_fixtures = 0

    for db_fx, fpl_fx in joined_pairs:
        fid = int(db_fx["id"])
        gw = int(fpl_fx["event"])
        fpl_fid = int(fpl_fx["id"])
        home_fpl_tid = int(fpl_fx["team_h"])
        away_fpl_tid = int(fpl_fx["team_a"])
        home_canon = get_team_by_fpl_id(home_fpl_tid)
        away_canon = get_team_by_fpl_id(away_fpl_tid)

        fx_players = gw_live_index.get(gw, {}).get(fpl_fid, [])
        team_data: Dict[int, Optional[Dict[str, Any]]] = {}
        team_sources: Dict[int, Optional[str]] = {}

        for fpl_tid in (home_fpl_tid, away_fpl_tid):
            candidates = [p for p in fx_players if p["team"] == fpl_tid]
            if (gw, fpl_tid) in dgw_teams:
                exact_rows: List[Dict[str, Any]] = []
                for cand in candidates:
                    rec = _fetch_dgw_player_fixture_stats(
                        cand["id"],
                        fpl_fid,
                        cand["element_type"],
                        session=session,
                        cache=summary_cache,
                    )
                    if rec is not None:
                        exact_rows.append(rec)
                team_data[fpl_tid] = _aggregate_team_metrics(exact_rows)
                team_sources[fpl_tid] = "fpl_element_summary" if team_data[fpl_tid] else None
                dgw_disambiguated_teams += 1
            else:
                team_data[fpl_tid] = _aggregate_team_metrics(candidates)
                team_sources[fpl_tid] = "fpl_api" if team_data[fpl_tid] else None

        # If one side lacked a 90-min player/GK, use opponent's expected_goals as exact xGA
        for fpl_tid, opp_tid in ((home_fpl_tid, away_fpl_tid), (away_fpl_tid, home_fpl_tid)):
            td = team_data[fpl_tid]
            od = team_data[opp_tid]
            if td and td["expected_goals_conceded"] is None and od:
                td["expected_goals_conceded"] = od["expected_goals"]

        if team_data[home_fpl_tid] is None or team_data[away_fpl_tid] is None:
            pending_xg_fixtures += 1

        match_date = parse_iso_utc(db_fx["kickoff"]).isoformat().replace("+00:00", "Z")
        for is_home, canon, opp_canon, fpl_tid, goals in (
            (True, home_canon, away_canon, home_fpl_tid, int(db_fx["home_score"])),
            (False, away_canon, home_canon, away_fpl_tid, int(db_fx["away_score"])),
        ):
            td = team_data[fpl_tid]
            # NOTE: CSV-owned columns (shots_total, shots_on_target, corners, fouls,
            # stats_source) are deliberately OMITTED so existing CSV values are preserved
            # on conflict and new rows honestly default to NULL.
            rows.append(
                {
                    "id": f"{fid}_{canon.fd_id}",
                    "fixture_id": fid,
                    "season": season,
                    "competition_code": "PL",
                    "match_date": match_date,
                    "team_id": canon.fd_id,
                    "opponent_team_id": opp_canon.fd_id,
                    "team_name": canon.fd_name,
                    "opponent_name": opp_canon.fd_name,
                    "is_home": is_home,
                    "goals": goals,
                    "expected_goals": td["expected_goals"] if td else None,
                    "expected_goals_conceded": td["expected_goals_conceded"] if td else None,
                    "goalkeeper_saves": td["goalkeeper_saves"] if td else None,
                    "yellow_cards": td["yellow_cards"] if td else None,
                    "red_cards": td["red_cards"] if td else None,
                    "xg_source": team_sources[fpl_tid],
                    "synced_at": synced_at,
                }
            )

    summary = {
        "gws_fetched": gws_needed,
        "dgw_team_events_detected": len(dgw_teams),
        "dgw_team_fixtures_disambiguated": dgw_disambiguated_teams,
        "element_summary_calls": len(summary_cache),
        "pending_xg_fixtures": pending_xg_fixtures,
    }
    return rows, summary


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest Official FPL API match stats & squad availability.")
    parser.add_argument("--season", default="2026/2027", help="Season label matching public.fixtures.season")
    parser.add_argument("--dry-run", action="store_true", help="Verify joins and output summary without writing to Supabase")
    parser.add_argument("--output-json", default="", help="Optional path to dump dry-run/run JSON payload for inspection")
    args = parser.parse_args()

    synced_at = utc_now_iso()
    session = requests.Session()

    print(f"[FPL] Fetching bootstrap-static and fixtures for season={args.season} (dry_run={args.dry_run})...")
    bootstrap = fetch_with_retry(f"{FPL_BASE_URL}/bootstrap-static/", session=session).json()
    fpl_fixtures = fetch_with_retry(f"{FPL_BASE_URL}/fixtures/", session=session).json()
    db_fixtures = fetch_supabase_fixtures(season=args.season, status="FINISHED")

    availability_rows = build_availability_snapshots(bootstrap, season=args.season, synced_at=synced_at)
    joined_pairs, errors, unmatched = join_fpl_fixtures_to_db(db_fixtures, fpl_fixtures)

    if errors:
        print(f"[FPL] ERROR: {len(errors)} join verification failure(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    match_rows, stats_summary = build_match_raw_stats_rows(
        joined_pairs,
        bootstrap,
        fpl_fixtures,
        season=args.season,
        synced_at=synced_at,
        session=session,
    )

    xg_populated = sum(1 for r in match_rows if r["expected_goals"] is not None)
    xga_populated = sum(1 for r in match_rows if r["expected_goals_conceded"] is not None)
    report = {
        "source": "official_fpl_api",
        "season": args.season,
        "synced_at": synced_at,
        "dry_run": args.dry_run,
        "db_finished_fixtures": len(db_fixtures),
        "fpl_joined_fixtures": len(joined_pairs),
        "fpl_unmatched_fixtures": unmatched,
        "match_raw_stats_rows": len(match_rows),
        "xg_populated_rows": xg_populated,
        "xga_populated_rows": xga_populated,
        "availability_snapshot_rows": len(availability_rows),
        **stats_summary,
    }

    print(
        f"[FPL] Joined {len(joined_pairs)}/{len(db_fixtures)} finished fixtures "
        f"({len(match_rows)} team-match rows; xG non-null: {xg_populated}/{len(match_rows)}, "
        f"xGA non-null: {xga_populated}/{len(match_rows)})."
    )
    print(
        f"[FPL] GWs fetched: {len(stats_summary['gws_fetched'])}, "
        f"DGW team-events: {stats_summary['dgw_team_events_detected']} "
        f"(element-summary calls: {stats_summary['element_summary_calls']}), "
        f"pending xG fixtures: {stats_summary['pending_xg_fixtures']}."
    )
    print(f"[FPL] Availability snapshots ready: {len(availability_rows)}/20 clubs.")
    if unmatched:
        print(f"[FPL] Unmatched/pending finished fixture IDs ({len(unmatched)}): {unmatched}")

    # Sanity-check bounds before writing or returning success
    for r in match_rows:
        xg = r["expected_goals"]
        xga = r["expected_goals_conceded"]
        if xg is not None and not (0.0 <= xg <= 8.0):
            print(f"[FPL] ERROR: expected_goals out of bounds for {r['id']}: {xg}", file=sys.stderr)
            return 1
        if xga is not None and not (0.0 <= xga <= 8.0):
            print(f"[FPL] ERROR: expected_goals_conceded out of bounds for {r['id']}: {xga}", file=sys.stderr)
            return 1
    for a in availability_rows:
        if not (0.0 <= a["available_minutes_share"] <= 1.0):
            print(
                f"[FPL] ERROR: available_minutes_share out of bounds for team_id={a['team_id']}",
                file=sys.stderr,
            )
            return 1

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(
                {
                    "summary": report,
                    "sample_match_rows": match_rows[-4:],
                    "availability_snapshots": availability_rows,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"[FPL] Wrote inspection JSON to {out_path}")

    if args.dry_run:
        print("[FPL] --dry-run enabled: skipping all Supabase writes.")
        return 0

    written_stats = upsert_supabase_rows("match_raw_stats", match_rows, on_conflict="id")
    written_avail = upsert_supabase_rows("team_availability_snapshots", availability_rows, on_conflict="id")
    print(f"[FPL] Upserted {written_stats} match_raw_stats rows and {written_avail} team_availability_snapshots rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
