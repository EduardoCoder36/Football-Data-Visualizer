"""Football-Data.co.uk CSV ingester for Spec 010 (Slice 1 — £0/month Free Data Contract).

Fetches:
  - Current season `2627/E0.csv` -> matches shots, SOT, corners, fouls, cards,
    and closing 1X2 market odds (backtesting only!) to `public.fixtures`.
  - Historical seasons `2324/E0.csv`, `2425/E0.csv`, `2526/E0.csv` -> cached
    locally under `data/football_data_uk/` for offline walk-forward backtesting.

Honest lag contract:
  - Any FINISHED PL fixture not yet published in `2627/E0.csv` keeps
    `shots_total`, `shots_on_target`, `corners`, `fouls`, and `stats_source`
    as NULL (never writes 0!).
  - When updating `public.match_raw_stats`, FPL-owned columns (`expected_goals`,
    `expected_goals_conceded`, `goalkeeper_saves`, `xg_source`) are NOT touched.

Usage:
  python scripts/ingest_football_data_uk.py --dry-run
  python scripts/ingest_football_data_uk.py --dry-run --skip-history
  python scripts/ingest_football_data_uk.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from free_data_common import (  # noqa: E402
    fetch_supabase_fixtures,
    fetch_with_retry,
    parse_iso_utc,
    patch_supabase_row,
    upsert_supabase_rows,
    utc_now_iso,
)
from team_mapping import (  # noqa: E402
    get_historical_fd_id_by_csv_name,
    get_team_by_csv_name,
    get_team_by_fd_id,
)

BASE_CSV_URL = "https://www.football-data.co.uk/mmz4281"
CURRENT_SEASON_CODE = "2627"
HISTORICAL_SEASON_CODES: Tuple[Tuple[str, str], ...] = (
    ("2324", "2023/2024"),
    ("2425", "2024/2025"),
    ("2526", "2025/2026"),
)
MAX_KICKOFF_DIFF_SECONDS = 24 * 3600


def _opt_int(val: Optional[str]) -> Optional[int]:
    if val is None:
        return None
    s = val.strip()
    if s == "":
        return None
    return int(float(s))


def _opt_float(val: Optional[str]) -> Optional[float]:
    if val is None:
        return None
    s = val.strip()
    if s == "":
        return None
    return float(s)


def _parse_csv_datetime_utc(date_str: str, time_str: str = "") -> datetime:
    d = (date_str or "").strip()
    t = (time_str or "").strip() or "15:00"
    for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%y %H:%M"):
        try:
            return datetime.strptime(f"{d} {t}", fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    raise ValueError(f"Unable to parse Football-Data.co.uk date/time: {date_str!r} {time_str!r}")


def fetch_csv_text(code: str, *, cache_dir: Optional[Path], session: requests.Session) -> str:
    url = f"{BASE_CSV_URL}/{code}/E0.csv"
    resp = fetch_with_retry(url, session=session, timeout=30)
    # Strip UTF-8 BOM if present
    text = resp.content.decode("utf-8-sig", errors="replace")
    if cache_dir is not None:
        cache_dir.mkdir(parents=True, exist_ok=True)
        (cache_dir / f"{code}_E0.csv").write_text(text, encoding="utf-8")
    return text


def parse_csv_rows(csv_text: str) -> List[Dict[str, str]]:
    reader = csv.DictReader(io.StringIO(csv_text))
    rows: List[Dict[str, str]] = []
    for row in reader:
        home = (row.get("HomeTeam") or "").strip()
        away = (row.get("AwayTeam") or "").strip()
        if not home or not away:
            continue
        rows.append(row)
    return rows


def process_current_season_csv(
    csv_rows: List[Dict[str, str]],
    db_fixtures: List[Dict[str, Any]],
    *,
    season: str,
    synced_at: str,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Any], List[str]]:
    """Join 2627/E0.csv rows to finished public.fixtures and report honest NULL lag."""
    csv_by_pair: Dict[Tuple[int, int], Dict[str, str]] = {}
    for row in csv_rows:
        home = get_team_by_csv_name(row["HomeTeam"])
        away = get_team_by_csv_name(row["AwayTeam"])
        key = (home.fd_id, away.fd_id)
        if key in csv_by_pair:
            raise ValueError(f"Duplicate CSV fixture for pair {key} in {season} E0.csv")
        csv_by_pair[key] = row

    now_dt = datetime.now(timezone.utc)
    patch_rows: List[Dict[str, Any]] = []
    odds_rows: List[Dict[str, Any]] = []
    errors: List[str] = []
    lagging_fixtures: List[Dict[str, Any]] = []

    joined_count = 0
    for db_fx in db_fixtures:
        fid = int(db_fx["id"])
        home_id = int(db_fx["home_team_id"])
        away_id = int(db_fx["away_team_id"])
        home_canon = get_team_by_fd_id(home_id)
        away_canon = get_team_by_fd_id(away_id)
        kickoff_dt = parse_iso_utc(db_fx["kickoff"])

        row = csv_by_pair.get((home_id, away_id))
        if row is None:
            age_hours = round((now_dt - kickoff_dt).total_seconds() / 3600.0, 1)
            lagging_fixtures.append(
                {
                    "fixture_id": fid,
                    "match": f"{home_canon.fd_name} vs {away_canon.fd_name}",
                    "kickoff": db_fx["kickoff"],
                    "hours_since_kickoff": age_hours,
                    "stats_source": None,
                    "shots_total": None,
                    "shots_on_target": None,
                    "corners": None,
                    "fouls": None,
                }
            )
            continue

        csv_h = _opt_int(row.get("FTHG"))
        csv_a = _opt_int(row.get("FTAG"))
        db_h = int(db_fx["home_score"])
        db_a = int(db_fx["away_score"])
        if csv_h != db_h or csv_a != db_a:
            errors.append(
                f"Score mismatch fixture_id={fid}: DB {db_h}-{db_a} vs CSV {csv_h}-{csv_a}"
            )
            continue

        csv_dt = _parse_csv_datetime_utc(row.get("Date", ""), row.get("Time", ""))
        diff_s = abs((kickoff_dt - csv_dt).total_seconds())
        if diff_s > MAX_KICKOFF_DIFF_SECONDS:
            errors.append(
                f"Kickoff mismatch fixture_id={fid}: DB {db_fx['kickoff']} vs CSV {csv_dt.isoformat()} "
                f"({diff_s / 3600:.1f}h)"
            )
            continue

        joined_count += 1
        hs, as_ = _opt_int(row.get("HS")), _opt_int(row.get("AS"))
        hst, ast = _opt_int(row.get("HST")), _opt_int(row.get("AST"))
        hc, ac = _opt_int(row.get("HC")), _opt_int(row.get("AC"))
        hf, af = _opt_int(row.get("HF")), _opt_int(row.get("AF"))
        hy, ay = _opt_int(row.get("HY")), _opt_int(row.get("AY"))
        hr, ar = _opt_int(row.get("HR")), _opt_int(row.get("AR"))

        # Validate physical bounds
        for side, shots, sot, corners, fouls in (
            ("home", hs, hst, hc, hf),
            ("away", as_, ast, ac, af),
        ):
            if shots is not None and sot is not None and sot > shots:
                errors.append(f"Invalid shots fixture_id={fid} ({side}): SOT {sot} > shots {shots}")
            for val_name, val in (("shots", shots), ("sot", sot), ("corners", corners), ("fouls", fouls)):
                if val is not None and val < 0:
                    errors.append(f"Negative {val_name} fixture_id={fid} ({side}): {val}")

        has_core_stats = all(v is not None for v in (hs, as_, hst, ast, hc, ac, hf, af))
        stats_source = "football_data_uk_csv" if has_core_stats else None

        for team_canon, shots, sot, corners, fouls, yc, rc in (
            (home_canon, hs, hst, hc, hf, hy, hr),
            (away_canon, as_, ast, ac, af, ay, ar),
        ):
            patch_rows.append(
                {
                    "id": f"{fid}_{team_canon.fd_id}",
                    "fixture_id": fid,
                    "team_id": team_canon.fd_id,
                    "shots_total": shots,
                    "shots_on_target": sot,
                    "corners": corners,
                    "fouls": fouls,
                    "yellow_cards": yc,
                    "red_cards": rc,
                    "stats_source": stats_source,
                    "synced_at": synced_at,
                }
            )

        odds_rows.append(
            {
                "fixture_id": fid,
                "season": season,
                "b365_close_h": _opt_float(row.get("B365CH")),
                "b365_close_d": _opt_float(row.get("B365CD")),
                "b365_close_a": _opt_float(row.get("B365CA")),
                "avg_close_h": _opt_float(row.get("AvgCH")),
                "avg_close_d": _opt_float(row.get("AvgCD")),
                "avg_close_a": _opt_float(row.get("AvgCA")),
                "max_close_h": _opt_float(row.get("MaxCH")),
                "max_close_d": _opt_float(row.get("MaxCD")),
                "max_close_a": _opt_float(row.get("MaxCA")),
                "bfe_close_h": _opt_float(row.get("BFECH")),
                "bfe_close_d": _opt_float(row.get("BFECD")),
                "bfe_close_a": _opt_float(row.get("BFECA")),
                "csv_hxg": _opt_float(row.get("HxG")),
                "csv_axg": _opt_float(row.get("AxG")),
                "odds_source": "football_data_uk_csv",
                "synced_at": synced_at,
            }
        )

    over_96h = [lf for lf in lagging_fixtures if lf["hours_since_kickoff"] > 96.0]
    summary = {
        "csv_rows": len(csv_rows),
        "db_finished_fixtures": len(db_fixtures),
        "csv_joined_fixtures": joined_count,
        "lagging_null_fixtures": len(lagging_fixtures),
        "lagging_over_96h": len(over_96h),
        "lagging_details": lagging_fixtures,
        "odds_rows": len(odds_rows),
    }
    return patch_rows, odds_rows, summary, errors


def summarize_historical_csv(
    csv_rows: List[Dict[str, str]],
    *,
    code: str,
    season: str,
) -> Dict[str, Any]:
    """Validate team names and report completeness of a historical E0.csv archive."""
    for row in csv_rows:
        get_historical_fd_id_by_csv_name(row["HomeTeam"])
        get_historical_fd_id_by_csv_name(row["AwayTeam"])

    total = len(csv_rows)
    core_cols = ("FTHG", "FTAG", "HS", "AS", "HST", "AST", "HC", "AC", "HF", "AF", "HY", "AY", "HR", "AR")
    odds_cols = ("AvgCH", "AvgCD", "AvgCA", "B365CH", "B365CD", "B365CA")
    xg_cols = ("HxG", "AxG")

    core_complete = sum(1 for r in csv_rows if all((r.get(c) or "").strip() != "" for c in core_cols))
    odds_complete = sum(1 for r in csv_rows if all((r.get(c) or "").strip() != "" for c in odds_cols))
    xg_complete = sum(1 for r in csv_rows if all((r.get(c) or "").strip() != "" for c in xg_cols))

    return {
        "code": code,
        "season": season,
        "rows": total,
        "core_stats_complete": core_complete,
        "closing_odds_complete": odds_complete,
        "csv_xg_complete": xg_complete,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest Football-Data.co.uk E0.csv stats & closing odds.")
    parser.add_argument("--season", default="2026/2027", help="Current season label matching public.fixtures.season")
    parser.add_argument("--cache-dir", default="data/football_data_uk", help="Local directory to cache raw E0.csv files")
    parser.add_argument("--no-cache", action="store_true", help="Do not write raw CSV files to disk")
    parser.add_argument("--skip-history", action="store_true", help="Skip downloading 2324-2526 historical CSVs")
    parser.add_argument("--history-only", action="store_true", help="Only download/validate 2324-2526 historical CSVs")
    parser.add_argument("--dry-run", action="store_true", help="Verify joins and honest NULL lag without writing to Supabase")
    parser.add_argument("--output-json", default="", help="Optional path to dump summary JSON")
    args = parser.parse_args()

    synced_at = utc_now_iso()
    session = requests.Session()
    cache_dir = None if args.no_cache else Path(args.cache_dir)

    report: Dict[str, Any] = {
        "source": "football_data_uk_csv",
        "season": args.season,
        "synced_at": synced_at,
        "dry_run": args.dry_run,
        "history": [],
    }

    if not args.skip_history:
        print("[CSV] Fetching & validating historical archives (2324–2526)...")
        for code, hist_season in HISTORICAL_SEASON_CODES:
            text = fetch_csv_text(code, cache_dir=cache_dir, session=session)
            rows = parse_csv_rows(text)
            hist_summary = summarize_historical_csv(rows, code=code, season=hist_season)
            report["history"].append(hist_summary)
            print(
                f"  - {hist_season} ({code}/E0.csv): {hist_summary['rows']} rows | "
                f"core stats: {hist_summary['core_stats_complete']}/{hist_summary['rows']} | "
                f"closing odds: {hist_summary['closing_odds_complete']}/{hist_summary['rows']} | "
                f"HxG/AxG: {hist_summary['csv_xg_complete']}/{hist_summary['rows']}"
            )

    if args.history_only:
        if args.output_json:
            out_path = Path(args.output_json)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        return 0

    print(f"[CSV] Fetching {CURRENT_SEASON_CODE}/E0.csv for season={args.season} (dry_run={args.dry_run})...")
    csv_text = fetch_csv_text(CURRENT_SEASON_CODE, cache_dir=cache_dir, session=session)
    csv_rows = parse_csv_rows(csv_text)
    db_fixtures = fetch_supabase_fixtures(season=args.season, status="FINISHED")

    patch_rows, odds_rows, cur_summary, errors = process_current_season_csv(
        csv_rows,
        db_fixtures,
        season=args.season,
        synced_at=synced_at,
    )
    report["current"] = cur_summary

    if errors:
        print(f"[CSV] ERROR: {len(errors)} validation failure(s):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(
        f"[CSV] Joined {cur_summary['csv_joined_fixtures']}/{cur_summary['db_finished_fixtures']} "
        f"finished fixtures ({len(patch_rows)} team-match patch rows, {len(odds_rows)} market odds rows)."
    )
    print(
        f"[CSV] Honest NULL lag fixtures (not yet in {CURRENT_SEASON_CODE}/E0.csv): "
        f"{cur_summary['lagging_null_fixtures']} (over 96h: {cur_summary['lagging_over_96h']})."
    )

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"[CSV] Wrote inspection JSON to {out_path}")

    if args.dry_run:
        print("[CSV] --dry-run enabled: skipping all Supabase writes.")
        return 0

    # Patch existing match_raw_stats rows WITHOUT touching FPL-owned columns.
    patched = 0
    for row in patch_rows:
        payload = {
            "shots_total": row["shots_total"],
            "shots_on_target": row["shots_on_target"],
            "corners": row["corners"],
            "fouls": row["fouls"],
            "stats_source": row["stats_source"],
            "synced_at": row["synced_at"],
        }
        if row["yellow_cards"] is not None:
            payload["yellow_cards"] = row["yellow_cards"]
        if row["red_cards"] is not None:
            payload["red_cards"] = row["red_cards"]
        patch_supabase_row("match_raw_stats", {"id": row["id"]}, payload)
        patched += 1

    written_odds = upsert_supabase_rows("match_market_odds", odds_rows, on_conflict="fixture_id")
    print(f"[CSV] Patched {patched} match_raw_stats rows and upserted {written_odds} match_market_odds rows.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
