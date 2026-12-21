"""Autonomous "SplitPitch XI" FPL Model Team Manager (Spec 018 — 2026/27 Rules).

Builds, locks, updates, and scores a 100% algorithmic virtual FPL team under
real 2026/27 FPL rules:
  - Clean launch at next upcoming gameweek (no hindsight back-filling)
  - 15-man squad (2 GK, 5 DEF, 5 MID, 3 FWD), £100.0m launch budget, max 3/club
  - Valid Starting XI formation (1 GK, 3-5 DEF, 2-5 MID, 1-3 FWD) + ordered bench
  - Captain (C) & Vice-Captain (V) picked strictly from highest projected starters
  - Immutable post-deadline weeks (only actual points/auto-subs update when scored)
  - Weekly transfers (GW launch+1+): +1 FT bankable to 5, real FPL selling price
    rule (50% profit floored to £0.1m, full loss), deterministic EV / -4 hit gates
  - Official scoring from fpl_player_gw_logs with formation-safe auto-subs & VC fallback
  - Plain-English weekly rationale guarded against technical jargon

Target tables (dual-schema sync when NOT running --dry-run):
  - public.fpl_model_team_weeks     & dev.fpl_model_team_weeks
  - public.fpl_model_team_picks     & dev.fpl_model_team_picks
  - public.fpl_model_team_transfers & dev.fpl_model_team_transfers

Usage:
  .\\.venv\\Scripts\\python.exe scripts/sync_fpl_model_team.py --dry-run --output-json scratch/fpl_model_team_dry_run.json
  .\\.venv\\Scripts\\python.exe scripts/sync_fpl_model_team.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from compute_fpl_recommendations import (  # noqa: E402
    CS_PTS,
    GOAL_PTS,
    _clamp,
    _safe_float,
    _safe_int,
    build_team_upcoming_fixtures,
    compute_player_metrics,
)
from free_data_common import (  # noqa: E402
    delete_supabase_rows,
    fetch_supabase_table,
    fetch_supabase_teams,
    fetch_with_retry,
    table_exists_in_supabase,
    upsert_supabase_rows,
    utc_now_iso,
)

MODEL_VERSION = "splitpitch-xi-v1.1-2627"
FPL_BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"

LAUNCH_BUDGET_TENTHS = 1000  # £100.0m
MAX_PER_CLUB = 3
SQUAD_QUOTAS: Dict[str, int] = {"GK": 2, "DEF": 5, "MID": 5, "FWD": 3}
POS_ORDER: Tuple[str, ...] = ("GK", "DEF", "MID", "FWD")
MIN_STARTERS: Dict[str, int] = {"GK": 1, "DEF": 3, "MID": 2, "FWD": 1}
MAX_STARTERS: Dict[str, int] = {"GK": 1, "DEF": 5, "MID": 5, "FWD": 3}

MAX_BANKED_FT = 5
FT_GAIN_THRESHOLD = 4.0
FT_DECLINE_GAIN_THRESHOLD = 1.5
FT_UNAVAILABLE_GAIN_THRESHOLD = 1.5
HIT_HEALTHY_GAIN_THRESHOLD = 8.0
HIT_DECLINE_GAIN_THRESHOLD = 6.5
HIT_FORCED_GAIN_THRESHOLD = 4.0
HIT_PENALTY = 4

FORBIDDEN_SUBSTRINGS = (
    "dixon-coles",
    "match_predictions_v2",
    "lambda",
    "poisson",
    "ease ",
    "vs baseline",
)
FORBIDDEN_PATTERNS = (
    r"\bxgi\b",
    r"\bxpts\b",
    r"\bxg\b",
    r"\bxga\b",
    r"\bdefcon\b",
    r"\bcbit\b",
    r"\bcbirt\b",
    r"\bbps\b",
)


def price_to_tenths(price_m: float) -> int:
    return int(round(_safe_float(price_m) * 10.0))


def tenths_to_price(tenths: int) -> float:
    return round(tenths / 10.0, 1)


def fpl_selling_price_tenths(purchase_tenths: int, current_tenths: int) -> int:
    """Official FPL selling price: 50% of profit floored to £0.1m, full loss."""
    if current_tenths > purchase_tenths:
        return purchase_tenths + (current_tenths - purchase_tenths) // 2
    return current_tenths


def fetch_fpl_events() -> List[Dict[str, Any]]:
    resp = fetch_with_retry(FPL_BOOTSTRAP_URL, timeout=30, max_attempts=3)
    data = resp.json()
    events = data.get("events")
    if not isinstance(events, list) or not events:
        raise RuntimeError("FPL bootstrap-static returned empty or invalid events list.")
    return events


def resolve_gameweeks(events: Sequence[Dict[str, Any]], snapshot_as_of_gw: int) -> Dict[str, Any]:
    """Resolve last finished GW, current GW, next target GW, and FPL averages."""
    events_by_gw: Dict[int, Dict[str, Any]] = {}
    finished_gws: List[int] = []
    current_gw: Optional[int] = None
    next_gw: Optional[int] = None

    for ev in events:
        gw = _safe_int(ev.get("id"), 0)
        if gw < 1 or gw > 38:
            continue
        events_by_gw[gw] = ev
        if bool(ev.get("finished")):
            finished_gws.append(gw)
        if bool(ev.get("is_current")):
            current_gw = gw
        if bool(ev.get("is_next")):
            next_gw = gw

    last_finished_gw = max(finished_gws) if finished_gws else max(0, snapshot_as_of_gw)
    if next_gw is None:
        if current_gw is not None and not bool(events_by_gw.get(current_gw, {}).get("finished")):
            target_gw = min(38, current_gw + 1)
        else:
            target_gw = min(38, last_finished_gw + 1)
    else:
        target_gw = next_gw

    return {
        "events_by_gw": events_by_gw,
        "last_finished_gw": last_finished_gw,
        "current_gw": current_gw,
        "target_gw": target_gw,
    }


def _compute_single_fixture_pts(
    pos: str,
    snap: Dict[str, Any],
    player_logs: Sequence[Dict[str, Any]],
    fx: Dict[str, Any],
    avg_lambda: float,
    as_of_gw: int,
) -> float:
    """Estimate expected points for a single fixture using the 2026/27 scoring model."""
    status = str(snap.get("status") or "a")
    cop = snap.get("chance_of_playing_next_round")
    cop_val = _safe_int(cop, 100) if cop is not None else (100 if status == "a" else 0)
    avail_factor = 1.0 if status == "a" else _clamp(cop_val / 100.0, 0.0, 0.9)

    season_mins = _safe_int(snap.get("minutes"))
    season_xg = _safe_float(snap.get("expected_goals"))
    season_xa = _safe_float(snap.get("expected_assists"))
    season_saves = _safe_int(snap.get("saves"))
    season_yc = _safe_int(snap.get("yellow_cards"))
    season_rc = _safe_int(snap.get("red_cards"))
    season_bps = _safe_float(snap.get("bps"))

    sorted_logs = sorted(player_logs, key=lambda r: (_safe_int(r["gw"]), _safe_int(r["fpl_fixture_id"])))
    recent_5 = [r for r in sorted_logs if _safe_int(r["gw"]) > as_of_gw - 5]
    last_5_apps = sorted_logs[-5:]

    r5_mins = sum(_safe_int(r["minutes"]) for r in recent_5)
    r5_xg = sum(_safe_float(r["expected_goals"]) for r in recent_5)
    r5_xa = sum(_safe_float(r["expected_assists"]) for r in recent_5)
    r5_bps = sum(_safe_float(r["bps"]) for r in recent_5)
    r5_saves = sum(_safe_int(r["saves"]) for r in recent_5)
    r5_apps = len(recent_5)
    season_apps = max(1, len(sorted_logs))

    rolling_minutes_avg = r5_mins / 5.0
    baseline_xg_p90 = (season_xg / season_mins * 90.0) if season_mins >= 90 else 0.0
    baseline_xa_p90 = (season_xa / season_mins * 90.0) if season_mins >= 90 else 0.0
    rolling_xg_p90 = (r5_xg / r5_mins * 90.0) if r5_mins >= 90 else baseline_xg_p90 * 0.5
    rolling_xa_p90 = (r5_xa / r5_mins * 90.0) if r5_mins >= 90 else baseline_xa_p90 * 0.5

    blend_w = _clamp(r5_mins / 360.0, 0.0, 0.65)
    proj_xg_p90 = blend_w * rolling_xg_p90 + (1.0 - blend_w) * baseline_xg_p90
    proj_xa_p90 = blend_w * rolling_xa_p90 + (1.0 - blend_w) * baseline_xa_p90

    prior_rate = {"GK": 0.0, "DEF": 0.24, "MID": 0.14, "FWD": 0.02}[pos]
    if pos == "GK":
        shrunk_defcon = 0.0
    else:
        recent_hits = sum(1 for r in last_5_apps if bool(r.get("defcon_hit")))
        shrunk_defcon = _clamp((recent_hits + 3.0 * prior_rate) / (len(last_5_apps) + 3.0), 0.0, 0.95)

    rolling_bps_avg = (r5_bps / r5_apps) if r5_apps > 0 else (season_bps / season_apps)
    saves_p90 = (
        0.55 * (r5_saves / r5_mins * 90.0 if r5_mins >= 90 else 0.0)
        + 0.45 * (season_saves / season_mins * 90.0 if season_mins >= 90 else 0.0)
        if pos == "GK"
        else 0.0
    )
    yc_p90 = (season_yc / season_mins * 90.0) if season_mins >= 90 else 0.08
    rc_p90 = (season_rc / season_mins * 90.0) if season_mins >= 90 else 0.005

    exp_mins = _clamp(rolling_minutes_avg * 0.75 + (season_mins / max(1, as_of_gw)) * 0.25, 0.0, 90.0) * avail_factor
    p_play = _clamp(exp_mins / 60.0, 0.0, 1.0)
    p_60plus = _clamp((exp_mins - 22.0) / 52.0, 0.0, 0.96) * avail_factor
    mins_frac = _clamp(exp_mins / 90.0, 0.0, 1.0)
    exp_bonus_base = _clamp((rolling_bps_avg - 11.0) / 28.0, 0.0, 1.15) * p_60plus

    t_xg = _safe_float(fx.get("team_xg"), avg_lambda)
    o_xg = _safe_float(fx.get("opp_xg"), avg_lambda)
    cs_p = _safe_float(fx.get("cs_prob"), 0.25)
    att_scale = _clamp(t_xg / avg_lambda, 0.50, 1.75)
    def_scale = _clamp(o_xg / avg_lambda, 0.55, 1.65)

    app_pts = 1.0 * p_play + 1.0 * p_60plus
    goal_pts = GOAL_PTS[pos] * proj_xg_p90 * mins_frac * att_scale
    assist_pts = 3.0 * proj_xa_p90 * mins_frac * att_scale
    cs_pts = CS_PTS[pos] * cs_p * p_60plus
    gc_pts = (-0.5 * o_xg * p_60plus) if pos in ("GK", "DEF") else 0.0
    save_pts = ((saves_p90 * mins_frac * def_scale) / 3.0) if pos == "GK" else 0.0
    card_pts = -(1.0 * yc_p90 + 3.0 * rc_p90) * mins_frac
    defcon_pts = (2.0 * shrunk_defcon * p_60plus) if pos != "GK" else 0.0
    bonus_pts = exp_bonus_base * (0.75 + 0.25 * att_scale)

    return app_pts + goal_pts + assist_pts + cs_pts + gc_pts + save_pts + card_pts + defcon_pts + bonus_pts


def build_player_pool(
    snapshots: Sequence[Dict[str, Any]],
    gw_logs: Sequence[Dict[str, Any]],
    predictions: Sequence[Dict[str, Any]],
    teams: Sequence[Dict[str, Any]],
    *,
    as_of_gw: int,
    target_gw: int,
    decline_ids: Optional[set[int]] = None,
) -> Dict[int, Dict[str, Any]]:
    """Build projection dictionary keyed by fpl_player_id for all active PL players."""
    decline_set = decline_ids or set()
    team_meta = {_safe_int(t.get("id")): t for t in teams}
    logs_by_player: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for log in gw_logs:
        pid = _safe_int(log.get("fpl_player_id"), 0)
        if pid > 0:
            logs_by_player[pid].append(log)

    upcoming_by_team, avg_lambda = build_team_upcoming_fixtures(predictions, team_meta, as_of_gw)
    pool: Dict[int, Dict[str, Any]] = {}

    for snap in snapshots:
        pid = _safe_int(snap.get("fpl_player_id"), 0)
        tid = _safe_int(snap.get("team_id"), 0)
        if pid <= 0 or tid <= 0:
            continue
        pos = str(snap.get("position") or "")
        if pos not in SQUAD_QUOTAS:
            continue

        p_logs = logs_by_player.get(pid, [])
        upcoming_raw = upcoming_by_team.get(tid, [])
        metrics = compute_player_metrics(snap, p_logs, upcoming_raw, avg_lambda, as_of_gw)
        upcoming_dec = metrics["upcoming_fixtures_json"]

        target_fixtures = [fx for fx in upcoming_dec if _safe_int(fx.get("gw")) == target_gw]
        if target_fixtures:
            proj_next_gw = sum(
                _compute_single_fixture_pts(pos, snap, p_logs, fx, avg_lambda, as_of_gw)
                for fx in target_fixtures
            )
            first_fx = target_fixtures[0]
        elif upcoming_dec:
            # Blank GW check: if other teams have fixtures in target_gw, treat as 0.0
            proj_next_gw = 0.0
            first_fx = upcoming_dec[0]
        else:
            proj_next_gw = metrics["projected_xpts_next5"] / 5.0
            first_fx = {"opponent_tla": "TBD", "opponent_name": "TBD", "is_home": True, "difficulty": 3}

        status = str(snap.get("status") or "a")
        cop = snap.get("chance_of_playing_next_round")
        cop_val = _safe_int(cop, 100) if cop is not None else (100 if status == "a" else 0)
        is_available = status == "a" or cop_val >= 75
        is_unavailable = status in ("i", "s", "n", "u") or (cop is not None and cop_val == 0)

        price_t = price_to_tenths(_safe_float(snap.get("price_m"), 4.5))
        if price_t <= 0:
            continue

        pool[pid] = {
            "fpl_player_id": pid,
            "web_name": str(metrics["web_name"]),
            "full_name": str(metrics["full_name"]),
            "team_id": tid,
            "team_tla": str(metrics["team_tla"]),
            "team_name": str(metrics["team_name"]),
            "element_type": _safe_int(metrics["element_type"]),
            "position": pos,
            "price_tenths": price_t,
            "price_m": tenths_to_price(price_t),
            "status": status,
            "cop": cop_val,
            "is_available": is_available,
            "is_unavailable": is_unavailable,
            "is_in_decline": pid in decline_set,
            "season_minutes": _safe_int(metrics["season_minutes"]),
            "rolling_minutes_avg": _safe_float(metrics["rolling_minutes_avg"]),
            "rolling_starts_5": _safe_int(metrics["rolling_starts_5"]),
            "projected_next_gw_pts": round(_clamp(proj_next_gw, 0.0, 20.0), 2),
            "projected_next5_pts": round(_clamp(_safe_float(metrics["projected_xpts_next5"]), 0.0, 65.0), 2),
            "next_opponent_tla": str(first_fx.get("opponent_tla") or "TBD"),
            "next_opponent_name": str(first_fx.get("opponent_name") or "Opponent"),
            "next_is_home": bool(first_fx.get("is_home", True)),
            "next_fixture_difficulty": max(1, min(5, _safe_int(first_fx.get("difficulty"), 3))),
            "fixture_ease_score": _safe_float(metrics["fixture_ease_score"], 50.0),
        }

    return pool


def select_best_xi_and_bench(
    squad_players: Sequence[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], str, int, int]:
    """Enumerate valid FPL formations to pick optimal XI, C, VC, and ordered bench."""
    by_pos: Dict[str, List[Dict[str, Any]]] = {p: [] for p in POS_ORDER}
    for pl in squad_players:
        by_pos[pl["position"]].append(pl)

    def _sort_key(pl: Dict[str, Any]) -> Tuple[float, float, int]:
        return (
            _safe_float(pl["projected_next_gw_pts"]),
            _safe_float(pl["projected_next5_pts"]),
            -_safe_int(pl["fpl_player_id"]),
        )

    for p in POS_ORDER:
        by_pos[p].sort(key=_sort_key, reverse=True)

    best_score: Optional[Tuple[float, float, int]] = None
    best_cfg: Optional[Tuple[int, int, int]] = None

    for n_def in range(MIN_STARTERS["DEF"], MAX_STARTERS["DEF"] + 1):
        for n_mid in range(MIN_STARTERS["MID"], MAX_STARTERS["MID"] + 1):
            n_fwd = 10 - n_def - n_mid
            if not (MIN_STARTERS["FWD"] <= n_fwd <= MAX_STARTERS["FWD"]):
                continue
            xi = by_pos["GK"][:1] + by_pos["DEF"][:n_def] + by_pos["MID"][:n_mid] + by_pos["FWD"][:n_fwd]
            gw_sum = sum(_safe_float(pl["projected_next_gw_pts"]) for pl in xi)
            n5_sum = sum(_safe_float(pl["projected_next5_pts"]) for pl in xi)
            # Small tie-breaker preferring balanced attacking formations
            key = (round(gw_sum, 4), round(n5_sum, 4), n_mid + n_fwd)
            if best_score is None or key > best_score:
                best_score = key
                best_cfg = (n_def, n_mid, n_fwd)

    assert best_cfg is not None
    n_def, n_mid, n_fwd = best_cfg
    starters = (
        by_pos["GK"][:1]
        + by_pos["DEF"][:n_def]
        + by_pos["MID"][:n_mid]
        + by_pos["FWD"][:n_fwd]
    )
    starter_ids = {p["fpl_player_id"] for p in starters}

    bench_gk = [p for p in by_pos["GK"] if p["fpl_player_id"] not in starter_ids]
    bench_outfield = [
        p for p in squad_players if p["position"] != "GK" and p["fpl_player_id"] not in starter_ids
    ]
    bench_outfield.sort(key=_sort_key, reverse=True)
    bench = bench_gk + bench_outfield

    starters_by_cap = sorted(starters, key=_sort_key, reverse=True)
    captain_id = starters_by_cap[0]["fpl_player_id"]
    vice_captain_id = starters_by_cap[1]["fpl_player_id"]
    formation = f"{n_def}-{n_mid}-{n_fwd}"

    return starters, bench, formation, captain_id, vice_captain_id


def squad_objective(squad_players: Sequence[Dict[str, Any]]) -> float:
    """Primary solver objective maximizing projected 5-GW XI + captaincy + bench cover."""
    starters, bench, _formation, cap_id, _vc_id = select_best_xi_and_bench(squad_players)
    starter_5 = sum(_safe_float(p["projected_next5_pts"]) for p in starters)
    bench_5 = sum(_safe_float(p["projected_next5_pts"]) for p in bench)
    cap_next = next(_safe_float(p["projected_next_gw_pts"]) for p in starters if p["fpl_player_id"] == cap_id)
    return starter_5 + 0.18 * bench_5 + 0.45 * cap_next


def _club_counts(squad: Sequence[Dict[str, Any]]) -> Dict[int, int]:
    counts: Dict[int, int] = defaultdict(int)
    for p in squad:
        counts[p["team_id"]] += 1
    return counts


def _is_legal_swap(
    squad: Sequence[Dict[str, Any]],
    out_idx: int,
    cand: Dict[str, Any],
    squad_ids: set[int],
    club_counts: Dict[int, int],
    total_cost_t: int,
    budget_t: int,
) -> bool:
    out_p = squad[out_idx]
    if cand["fpl_player_id"] in squad_ids:
        return False
    if cand["position"] != out_p["position"]:
        return False
    new_cost = total_cost_t - out_p["price_tenths"] + cand["price_tenths"]
    if new_cost > budget_t:
        return False
    if cand["team_id"] != out_p["team_id"] and club_counts[cand["team_id"]] >= MAX_PER_CLUB:
        return False
    return True


def build_inaugural_squad(
    pool: Dict[int, Dict[str, Any]],
    *,
    budget_tenths: int = LAUNCH_BUDGET_TENTHS,
) -> List[Dict[str, Any]]:
    """Deterministic £100.0m squad solver (seed -> greedy upgrade -> 1-opt -> 2-opt)."""
    # Eligible candidates: healthy, playing regular minutes, and NOT flagged In Decline
    primary = [
        p
        for p in pool.values()
        if p["is_available"]
        and not p.get("is_in_decline", False)
        and p["rolling_minutes_avg"] >= 45.0
        and p["projected_next5_pts"] > 0
    ]
    # Secondary pool allows lower-minute cheap bench fodder only if needed for seeding
    eligible_by_pos: Dict[str, List[Dict[str, Any]]] = {}
    for pos in POS_ORDER:
        cands = [p for p in primary if p["position"] == pos]
        if len(cands) < SQUAD_QUOTAS[pos] + 10:
            extras = [
                p
                for p in pool.values()
                if p["position"] == pos
                and p["is_available"]
                and not p.get("is_in_decline", False)
                and p["season_minutes"] >= 180
                and p["fpl_player_id"] not in {c["fpl_player_id"] for c in cands}
            ]
            cands.extend(extras)
        eligible_by_pos[pos] = cands

    # 1. Seed with cheapest eligible players per position respecting max 3/club
    squad: List[Dict[str, Any]] = []
    club_counts: Dict[int, int] = defaultdict(int)
    squad_ids: set[int] = set()
    for pos in POS_ORDER:
        by_cost = sorted(
            eligible_by_pos[pos],
            key=lambda p: (p["price_tenths"], -p["projected_next5_pts"], p["fpl_player_id"]),
        )
        added = 0
        for p in by_cost:
            if added >= SQUAD_QUOTAS[pos]:
                break
            if club_counts[p["team_id"]] >= MAX_PER_CLUB or p["fpl_player_id"] in squad_ids:
                continue
            squad.append(p)
            squad_ids.add(p["fpl_player_id"])
            club_counts[p["team_id"]] += 1
            added += 1
        if added < SQUAD_QUOTAS[pos]:
            raise RuntimeError(f"Insufficient eligible {pos} candidates to build legal squad.")

    total_cost = sum(p["price_tenths"] for p in squad)
    if total_cost > budget_tenths:
        raise RuntimeError(f"Even cheapest eligible squad exceeds budget: £{total_cost / 10:.1f}m > £{budget_tenths / 10:.1f}m")

    # Build top candidate lists per position (Pareto/value + top projected) for fast local search
    top_by_pos: Dict[str, List[Dict[str, Any]]] = {}
    for pos in POS_ORDER:
        cands = eligible_by_pos[pos]
        by_proj = sorted(cands, key=lambda p: (-p["projected_next5_pts"], p["price_tenths"], p["fpl_player_id"]))[:35]
        by_val = sorted(
            cands,
            key=lambda p: (-(p["projected_next5_pts"] / max(3.5, p["price_m"])), p["price_tenths"], p["fpl_player_id"]),
        )[:30]
        by_cheap = sorted(cands, key=lambda p: (p["price_tenths"], -p["projected_next5_pts"], p["fpl_player_id"]))[:12]
        seen_c: set[int] = set()
        merged: List[Dict[str, Any]] = []
        for p in by_proj + by_val + by_cheap:
            if p["fpl_player_id"] not in seen_c:
                seen_c.add(p["fpl_player_id"])
                merged.append(p)
        top_by_pos[pos] = merged

    # 2. Greedy upgrade loop (best objective gain per £0.1m spent)
    for _ in range(40):
        cur_obj = squad_objective(squad)
        best_move: Optional[Tuple[float, float, int, Dict[str, Any]]] = None
        for idx, out_p in enumerate(squad):
            for cand in top_by_pos[out_p["position"]]:
                if not _is_legal_swap(squad, idx, cand, squad_ids, club_counts, total_cost, budget_tenths):
                    continue
                delta_cost = cand["price_tenths"] - out_p["price_tenths"]
                if cand["projected_next5_pts"] <= out_p["projected_next5_pts"] and delta_cost >= 0:
                    continue
                trial = list(squad)
                trial[idx] = cand
                delta_obj = squad_objective(trial) - cur_obj
                if delta_obj <= 0.05:
                    continue
                ratio = delta_obj / max(1, delta_cost) if delta_cost > 0 else delta_obj * 2.5
                score_key = (round(ratio, 5), round(delta_obj, 5))
                if best_move is None or score_key > (best_move[0], best_move[1]):
                    best_move = (score_key[0], score_key[1], idx, cand)
        if best_move is None:
            break
        _, _, idx, cand = best_move
        out_p = squad[idx]
        squad[idx] = cand
        squad_ids.remove(out_p["fpl_player_id"])
        squad_ids.add(cand["fpl_player_id"])
        club_counts[out_p["team_id"]] -= 1
        club_counts[cand["team_id"]] += 1
        total_cost += cand["price_tenths"] - out_p["price_tenths"]

    # 3. 1-for-1 local search to exact local optimum
    for _ in range(60):
        cur_obj = squad_objective(squad)
        improved = False
        best_gain = 0.01
        best_swap: Optional[Tuple[int, Dict[str, Any]]] = None
        for idx, out_p in enumerate(squad):
            for cand in top_by_pos[out_p["position"]]:
                if not _is_legal_swap(squad, idx, cand, squad_ids, club_counts, total_cost, budget_tenths):
                    continue
                trial = list(squad)
                trial[idx] = cand
                gain = squad_objective(trial) - cur_obj
                if gain > best_gain:
                    best_gain = gain
                    best_swap = (idx, cand)
        if best_swap is not None:
            idx, cand = best_swap
            out_p = squad[idx]
            squad[idx] = cand
            squad_ids.remove(out_p["fpl_player_id"])
            squad_ids.add(cand["fpl_player_id"])
            club_counts[out_p["team_id"]] -= 1
            club_counts[cand["team_id"]] += 1
            total_cost += cand["price_tenths"] - out_p["price_tenths"]
            improved = True
        if not improved:
            break

    # 4. 2-for-2 local search (one downgrade + one upgrade) for up to 15 iterations
    for _ in range(15):
        cur_obj = squad_objective(squad)
        best_2gain = 0.15
        best_2move: Optional[Tuple[int, Dict[str, Any], int, Dict[str, Any]]] = None
        # Narrow inner candidates per position to keep runtime snappy
        narrow = {pos: top_by_pos[pos][:18] for pos in POS_ORDER}
        for i in range(len(squad)):
            out_i = squad[i]
            for j in range(i + 1, len(squad)):
                out_j = squad[j]
                base_cost = total_cost - out_i["price_tenths"] - out_j["price_tenths"]
                for ci in narrow[out_i["position"]]:
                    if ci["fpl_player_id"] in squad_ids:
                        continue
                    rem_budget = budget_tenths - (base_cost + ci["price_tenths"])
                    # Quick lower-bound prune
                    if rem_budget < 38:
                        continue
                    for cj in narrow[out_j["position"]]:
                        if cj["fpl_player_id"] in squad_ids or cj["fpl_player_id"] == ci["fpl_player_id"]:
                            continue
                        if cj["price_tenths"] > rem_budget:
                            continue
                        # Quick objective prune before full formation eval
                        raw_delta = (ci["projected_next5_pts"] + cj["projected_next5_pts"]) - (
                            out_i["projected_next5_pts"] + out_j["projected_next5_pts"]
                        )
                        if raw_delta < 0.0:
                            continue
                        # Club cap check
                        cc = dict(club_counts)
                        cc[out_i["team_id"]] -= 1
                        cc[out_j["team_id"]] -= 1
                        cc[ci["team_id"]] = cc.get(ci["team_id"], 0) + 1
                        cc[cj["team_id"]] = cc.get(cj["team_id"], 0) + 1
                        if cc[ci["team_id"]] > MAX_PER_CLUB or cc[cj["team_id"]] > MAX_PER_CLUB:
                            continue
                        trial = list(squad)
                        trial[i] = ci
                        trial[j] = cj
                        gain = squad_objective(trial) - cur_obj
                        if gain > best_2gain:
                            best_2gain = gain
                            best_2move = (i, ci, j, cj)
        if best_2move is None:
            break
        i, ci, j, cj = best_2move
        out_i, out_j = squad[i], squad[j]
        squad[i], squad[j] = ci, cj
        squad_ids.discard(out_i["fpl_player_id"])
        squad_ids.discard(out_j["fpl_player_id"])
        squad_ids.add(ci["fpl_player_id"])
        squad_ids.add(cj["fpl_player_id"])
        club_counts[out_i["team_id"]] -= 1
        club_counts[out_j["team_id"]] -= 1
        club_counts[ci["team_id"]] += 1
        club_counts[cj["team_id"]] += 1
        total_cost = sum(p["price_tenths"] for p in squad)

    return squad


def validate_no_jargon(text: str, label: str = "rationale") -> None:
    lower = text.lower()
    for token in FORBIDDEN_SUBSTRINGS:
        if token in lower:
            raise ValueError(f"Jargon substring '{token}' detected in {label}: {text}")
    for pat in FORBIDDEN_PATTERNS:
        if re.search(pat, lower):
            raise ValueError(f"Jargon pattern '{pat}' detected in {label}: {text}")


def validate_squad_legality(
    week: Dict[str, Any],
    picks: Sequence[Dict[str, Any]],
    *,
    is_launch: bool = False,
    decline_ids: Optional[set[int]] = None,
) -> None:
    """Hard assertions guaranteeing 100% real FPL rule compliance."""
    if len(picks) != 15:
        raise ValueError(f"Expected 15 squad picks, got {len(picks)}")

    pos_counts: Dict[str, int] = defaultdict(int)
    club_counts: Dict[int, int] = defaultdict(int)
    starter_pos: Dict[str, int] = defaultdict(int)
    seen_ids: set[int] = set()
    seen_slots: set[int] = set()
    starters = 0
    bench_orders: List[int] = []
    captains: List[int] = []
    vices: List[int] = []
    total_purchase = 0.0

    for p in picks:
        pid = int(p["fpl_player_id"])
        if pid in seen_ids:
            raise ValueError(f"Duplicate player id={pid} in squad!")
        seen_ids.add(pid)
        slot = int(p["squad_slot"])
        if slot in seen_slots or not (1 <= slot <= 15):
            raise ValueError(f"Invalid squad_slot={slot} for {p['web_name']}")
        seen_slots.add(slot)

        pos = str(p["position"])
        pos_counts[pos] += 1
        club_counts[int(p["team_id"])] += 1
        total_purchase += float(p["purchase_price_m"])

        if bool(p["is_starter"]):
            starters += 1
            starter_pos[pos] += 1
            if p["bench_order"] is not None:
                raise ValueError(f"Starter {p['web_name']} must have bench_order=None")
        else:
            bo = int(p["bench_order"])
            bench_orders.append(bo)

        if bool(p["is_captain"]):
            if not bool(p["is_starter"]):
                raise ValueError(f"Captain {p['web_name']} is not a starter!")
            captains.append(pid)
        if bool(p["is_vice_captain"]):
            if not bool(p["is_starter"]):
                raise ValueError(f"Vice-captain {p['web_name']} is not a starter!")
            vices.append(pid)

        for num_field in (
            "purchase_price_m",
            "current_price_m",
            "selling_price_m",
            "projected_next_gw_pts",
            "projected_next5_pts",
        ):
            val = float(p[num_field])
            if not math.isfinite(val):
                raise ValueError(f"Non-finite {num_field}={val} for {p['web_name']}")

    for pos, quota in SQUAD_QUOTAS.items():
        if pos_counts[pos] != quota:
            raise ValueError(f"Position quota mismatch for {pos}: {pos_counts[pos]} != {quota}")

    for tid, cnt in club_counts.items():
        if cnt > MAX_PER_CLUB:
            raise ValueError(f"Club limit exceeded for team_id={tid}: {cnt} > {MAX_PER_CLUB}")

    if starters != 11:
        raise ValueError(f"Expected 11 starters, got {starters}")
    if starter_pos["GK"] != 1:
        raise ValueError(f"Expected 1 starting GK, got {starter_pos['GK']}")
    if not (3 <= starter_pos["DEF"] <= 5):
        raise ValueError(f"Invalid starting DEF count: {starter_pos['DEF']}")
    if not (2 <= starter_pos["MID"] <= 5):
        raise ValueError(f"Invalid starting MID count: {starter_pos['MID']}")
    if not (1 <= starter_pos["FWD"] <= 3):
        raise ValueError(f"Invalid starting FWD count: {starter_pos['FWD']}")

    if sorted(bench_orders) != [1, 2, 3, 4]:
        raise ValueError(f"Invalid bench orders: {sorted(bench_orders)}")

    if len(captains) != 1 or len(vices) != 1 or captains[0] == vices[0]:
        raise ValueError(f"Invalid captain/vice-captain assignment: C={captains}, VC={vices}")

    if is_launch and round(total_purchase, 1) > 100.0:
        raise ValueError(f"Launch squad exceeds £100.0m: £{total_purchase:.1f}m")

    if float(week["bank_m"]) < 0.0:
        raise ValueError(f"Negative bank_m={week['bank_m']}")

    if is_launch and decline_ids:
        flagged = [f"{p['web_name']} ({p['fpl_player_id']})" for p in picks if int(p["fpl_player_id"]) in decline_ids]
        if flagged:
            raise ValueError(f"Launch squad contains In Decline player(s): {', '.join(flagged)}")

    validate_no_jargon(str(week["rationale"]), label=f"GW{week['gw']} rationale")


def _format_pick_rows(
    season: str,
    gw: int,
    starters: Sequence[Dict[str, Any]],
    bench: Sequence[Dict[str, Any]],
    captain_id: int,
    vice_captain_id: int,
    purchase_map: Dict[int, int],
    now_iso: str,
) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    pos_idx = {p: i for i, p in enumerate(POS_ORDER)}
    ordered_starters = sorted(
        starters,
        key=lambda p: (pos_idx[p["position"]], -p["projected_next_gw_pts"], p["fpl_player_id"]),
    )
    bench_gk = [p for p in bench if p["position"] == "GK"]
    bench_out = [p for p in bench if p["position"] != "GK"]
    ordered_bench = bench_gk + bench_out

    slot = 1
    for p in ordered_starters:
        pid = p["fpl_player_id"]
        cur_t = p["price_tenths"]
        buy_t = purchase_map.get(pid, cur_t)
        sell_t = fpl_selling_price_tenths(buy_t, cur_t)
        rows.append(
            {
                "id": f"{season}_gw{gw}_{pid}",
                "season": season,
                "gw": gw,
                "fpl_player_id": pid,
                "web_name": p["web_name"],
                "team_id": p["team_id"],
                "team_tla": p["team_tla"],
                "team_name": p["team_name"],
                "element_type": p["element_type"],
                "position": p["position"],
                "squad_slot": slot,
                "is_starter": True,
                "bench_order": None,
                "is_captain": pid == captain_id,
                "is_vice_captain": pid == vice_captain_id,
                "purchase_price_m": tenths_to_price(buy_t),
                "current_price_m": tenths_to_price(cur_t),
                "selling_price_m": tenths_to_price(sell_t),
                "projected_next_gw_pts": round(_safe_float(p["projected_next_gw_pts"]), 2),
                "projected_next5_pts": round(_safe_float(p["projected_next5_pts"]), 2),
                "next_opponent_tla": p["next_opponent_tla"],
                "next_is_home": bool(p["next_is_home"]),
                "next_fixture_difficulty": int(p["next_fixture_difficulty"]),
                "gw_minutes": None,
                "gw_points": None,
                "applied_points": None,
                "auto_subbed_in": False,
                "auto_subbed_out": False,
                "updated_at": now_iso,
            }
        )
        slot += 1

    for b_idx, p in enumerate(ordered_bench, start=1):
        pid = p["fpl_player_id"]
        cur_t = p["price_tenths"]
        buy_t = purchase_map.get(pid, cur_t)
        sell_t = fpl_selling_price_tenths(buy_t, cur_t)
        rows.append(
            {
                "id": f"{season}_gw{gw}_{pid}",
                "season": season,
                "gw": gw,
                "fpl_player_id": pid,
                "web_name": p["web_name"],
                "team_id": p["team_id"],
                "team_tla": p["team_tla"],
                "team_name": p["team_name"],
                "element_type": p["element_type"],
                "position": p["position"],
                "squad_slot": slot,
                "is_starter": False,
                "bench_order": b_idx,
                "is_captain": False,
                "is_vice_captain": False,
                "purchase_price_m": tenths_to_price(buy_t),
                "current_price_m": tenths_to_price(cur_t),
                "selling_price_m": tenths_to_price(sell_t),
                "projected_next_gw_pts": round(_safe_float(p["projected_next_gw_pts"]), 2),
                "projected_next5_pts": round(_safe_float(p["projected_next5_pts"]), 2),
                "next_opponent_tla": p["next_opponent_tla"],
                "next_is_home": bool(p["next_is_home"]),
                "next_fixture_difficulty": int(p["next_fixture_difficulty"]),
                "gw_minutes": None,
                "gw_points": None,
                "applied_points": None,
                "auto_subbed_in": False,
                "auto_subbed_out": False,
                "updated_at": now_iso,
            }
        )
        slot += 1

    return rows


def _friendly_club_name(name: str) -> str:
    cleaned = re.sub(r"\s+(AFC|FC)$", "", (name or "").strip())
    cleaned = cleaned.replace(" & Hove Albion", "")
    if "Manchester" in cleaned:
        cleaned = cleaned.replace("Manchester United", "Man Utd").replace("Manchester City", "Man City")
    return cleaned


def build_launch_rationale(
    gw: int,
    formation: str,
    squad_cost_m: float,
    bank_m: float,
    captain: Dict[str, Any],
    vice_captain: Dict[str, Any],
    starters: Sequence[Dict[str, Any]],
) -> str:
    cap_venue = "at home to" if captain["next_is_home"] else "away at"
    top_clubs = defaultdict(int)
    for s in starters:
        top_clubs[_friendly_club_name(s["team_name"])] += 1
    top_club, top_count = sorted(top_clubs.items(), key=lambda x: (-x[1], x[0]))[0]
    stack_note = (
        f"leaning on {top_count} starters from {top_club}"
        if top_count >= 2
        else "spreading risk across Premier League clubs"
    )
    bank_note = (
        f"leaving £{bank_m:.1f}m in the bank for future moves"
        if bank_m >= 0.1
        else "spending the full £100.0m budget"
    )
    text = (
        f"Our inaugural GW {gw} squad lines up in a {formation} (£{squad_cost_m:.1f}m, {bank_note}), {stack_note}. "
        f"{captain['web_name']} takes the armband {cap_venue} {captain['next_opponent_name']}, with {vice_captain['web_name']} as vice-captain. "
        f"Built purely on form, minutes, and upcoming match difficulty with zero human overrides."
    )
    validate_no_jargon(text, label=f"GW{gw} launch rationale")
    return text


def build_weekly_rationale(
    gw: int,
    formation: str,
    transfers: Sequence[Dict[str, Any]],
    ft_after: int,
    captain: Dict[str, Any],
    vice_captain: Dict[str, Any],
) -> str:
    cap_venue = "at home to" if captain["next_is_home"] else "away at"
    if not transfers:
        move_sentence = (
            f"Holding steady with no transfers in GW {gw} — banking {ft_after} free "
            f"{'transfer' if ft_after == 1 else 'transfers'} to preserve flexibility for the weeks ahead."
        )
    elif len(transfers) == 1:
        t = transfers[0]
        hit_note = " (taking a 4-point hit)" if t["is_hit"] else ""
        move_sentence = (
            f"Making one move for GW {gw}: {t['in_web_name']} replaces {t['out_web_name']}{hit_note} "
            f"based on stronger upcoming form and fixtures."
        )
    else:
        ins = ", ".join(t["in_web_name"] for t in transfers)
        outs = ", ".join(t["out_web_name"] for t in transfers)
        hits = sum(1 for t in transfers if t["is_hit"])
        hit_note = f" (taking -{hits * HIT_PENALTY} pts)" if hits > 0 else ""
        move_sentence = f"Reshaping the squad for GW {gw}{hit_note}: bringing in {ins} for {outs}."
    text = (
        f"{move_sentence} We line up in a {formation} with {captain['web_name']} wearing the armband "
        f"{cap_venue} {captain['next_opponent_name']} and {vice_captain['web_name']} as backup."
    )
    validate_no_jargon(text, label=f"GW{gw} weekly rationale")
    return text


def plan_next_gw_from_previous(
    prev_week: Dict[str, Any],
    prev_picks: Sequence[Dict[str, Any]],
    pool: Dict[int, Dict[str, Any]],
    *,
    season: str,
    target_gw: int,
    now_iso: str,
    decline_ids: Optional[set[int]] = None,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Advance previous locked/scored squad by 1 GW using real FPL transfer rules."""
    decline_set = decline_ids or set()
    ft_before = min(MAX_BANKED_FT, _safe_int(prev_week.get("free_transfers_after"), 1) + 1)
    bank_t = price_to_tenths(_safe_float(prev_week.get("bank_m"), 0.0))

    purchase_map: Dict[int, int] = {}
    squad: List[Dict[str, Any]] = []
    for old_p in prev_picks:
        pid = _safe_int(old_p["fpl_player_id"])
        buy_t = price_to_tenths(_safe_float(old_p["purchase_price_m"]))
        purchase_map[pid] = buy_t
        if pid in pool:
            squad.append(pool[pid])
        else:
            # Retain placeholder if player departed the league mid-season
            cur_t = price_to_tenths(_safe_float(old_p["current_price_m"]))
            squad.append(
                {
                    "fpl_player_id": pid,
                    "web_name": old_p["web_name"],
                    "full_name": old_p["web_name"],
                    "team_id": _safe_int(old_p["team_id"]),
                    "team_tla": old_p["team_tla"],
                    "team_name": old_p["team_name"],
                    "element_type": _safe_int(old_p["element_type"]),
                    "position": old_p["position"],
                    "price_tenths": cur_t,
                    "price_m": tenths_to_price(cur_t),
                    "status": "u",
                    "cop": 0,
                    "is_available": False,
                    "is_unavailable": True,
                    "is_in_decline": pid in decline_set,
                    "season_minutes": 0,
                    "rolling_minutes_avg": 0.0,
                    "rolling_starts_5": 0,
                    "projected_next_gw_pts": 0.0,
                    "projected_next5_pts": 0.0,
                    "next_opponent_tla": "TBD",
                    "next_opponent_name": "TBD",
                    "next_is_home": True,
                    "next_fixture_difficulty": 3,
                    "fixture_ease_score": 50.0,
                }
            )

    club_counts = _club_counts(squad)
    squad_ids = {p["fpl_player_id"] for p in squad}
    transfers_out: List[Dict[str, Any]] = []
    ft_remaining = ft_before
    hit_count = 0

    for _ in range(3):  # cap at 3 autonomous transfers per GW
        best_tx: Optional[Tuple[int, float, int, Dict[str, Any], int, bool]] = None
        for idx, out_p in enumerate(squad):
            buy_t = purchase_map[out_p["fpl_player_id"]]
            sell_t = fpl_selling_price_tenths(buy_t, out_p["price_tenths"])
            max_in_t = bank_t + sell_t
            is_hit = ft_remaining <= 0
            out_declining = bool(out_p.get("is_in_decline", False))
            if out_p["is_unavailable"]:
                threshold = HIT_FORCED_GAIN_THRESHOLD if is_hit else FT_UNAVAILABLE_GAIN_THRESHOLD
                priority_rank = 2
            elif out_declining:
                threshold = HIT_DECLINE_GAIN_THRESHOLD if is_hit else FT_DECLINE_GAIN_THRESHOLD
                priority_rank = 0 if is_hit else 1
            else:
                threshold = HIT_HEALTHY_GAIN_THRESHOLD if is_hit else FT_GAIN_THRESHOLD
                priority_rank = 0

            for cand in pool.values():
                if not cand["is_available"] or cand.get("is_in_decline", False) or cand["rolling_minutes_avg"] < 50.0:
                    continue
                if cand["fpl_player_id"] in squad_ids or cand["position"] != out_p["position"]:
                    continue
                if cand["price_tenths"] > max_in_t:
                    continue
                if cand["team_id"] != out_p["team_id"] and club_counts[cand["team_id"]] >= MAX_PER_CLUB:
                    continue
                gain = cand["projected_next5_pts"] - out_p["projected_next5_pts"]
                if gain < threshold:
                    continue
                margin = gain - threshold
                score_key = (priority_rank, margin)
                if best_tx is None or score_key > (best_tx[0], best_tx[1]):
                    best_tx = (priority_rank, margin, idx, cand, sell_t, is_hit)

        if best_tx is None:
            break

        _, _, idx, cand, sell_t, is_hit = best_tx
        out_p = squad[idx]
        gain = round(cand["projected_next5_pts"] - out_p["projected_next5_pts"], 2)
        bank_t = bank_t + sell_t - cand["price_tenths"]
        squad[idx] = cand
        squad_ids.remove(out_p["fpl_player_id"])
        squad_ids.add(cand["fpl_player_id"])
        club_counts[out_p["team_id"]] -= 1
        club_counts[cand["team_id"]] += 1
        purchase_map[cand["fpl_player_id"]] = cand["price_tenths"]

        if is_hit:
            hit_count += 1
        else:
            ft_remaining -= 1

        if out_p["is_unavailable"]:
            reason = f"{out_p['web_name']} unavailable; upgrading to {cand['web_name']}."
        elif out_p.get("is_in_decline", False):
            reason = f"{out_p['web_name']} has dipped in recent form; moving to {cand['web_name']} for stronger upcoming fixtures."
        else:
            reason = f"{cand['web_name']} offers stronger 5-game projected output than {out_p['web_name']}."
        validate_no_jargon(reason, label=f"GW{target_gw} transfer reason")
        transfers_out.append(
            {
                "id": f"{season}_gw{target_gw}_t{len(transfers_out) + 1}",
                "season": season,
                "gw": target_gw,
                "transfer_index": len(transfers_out) + 1,
                "out_player_id": out_p["fpl_player_id"],
                "out_web_name": out_p["web_name"],
                "out_team_tla": out_p["team_tla"],
                "out_position": out_p["position"],
                "out_selling_price_m": tenths_to_price(sell_t),
                "in_player_id": cand["fpl_player_id"],
                "in_web_name": cand["web_name"],
                "in_team_tla": cand["team_tla"],
                "in_position": cand["position"],
                "in_price_m": cand["price_m"],
                "projected_gain_5gw": gain,
                "is_hit": is_hit,
                "reason": reason,
                "created_at": now_iso,
            }
        )

    starters, bench, formation, cap_id, vc_id = select_best_xi_and_bench(squad)
    captain = next(p for p in starters if p["fpl_player_id"] == cap_id)
    vice_captain = next(p for p in starters if p["fpl_player_id"] == vc_id)
    squad_cost_m = tenths_to_price(sum(p["price_tenths"] for p in squad))
    bank_m = tenths_to_price(bank_t)
    proj_xi_pts = round(
        sum(p["projected_next_gw_pts"] for p in starters) + captain["projected_next_gw_pts"],
        2,
    )
    rationale = build_weekly_rationale(target_gw, formation, transfers_out, ft_remaining, captain, vice_captain)

    week_row = {
        "id": f"{season}_gw{target_gw}",
        "season": season,
        "gw": target_gw,
        "launch_gw": _safe_int(prev_week.get("launch_gw"), target_gw),
        "status": "upcoming",
        "formation": formation,
        "squad_cost_m": squad_cost_m,
        "bank_m": bank_m,
        "free_transfers_before": ft_before,
        "transfers_made": len(transfers_out),
        "transfer_hit_pts": hit_count * HIT_PENALTY,
        "free_transfers_after": ft_remaining,
        "projected_xi_pts": proj_xi_pts,
        "gw_points": None,
        "gw_gross_points": None,
        "cumulative_points": _safe_int(prev_week.get("cumulative_points"), 0),
        "fpl_average_points": None,
        "cumulative_fpl_average": _safe_int(prev_week.get("cumulative_fpl_average"), 0),
        "captain_player_id": cap_id,
        "vice_captain_player_id": vc_id,
        "rationale": rationale,
        "model_version": MODEL_VERSION,
        "locked_at": None,
        "scored_at": None,
        "updated_at": now_iso,
    }
    pick_rows = _format_pick_rows(season, target_gw, starters, bench, cap_id, vc_id, purchase_map, now_iso)
    validate_squad_legality(week_row, pick_rows, is_launch=False)
    return week_row, pick_rows, transfers_out


def score_week_from_logs(
    week: Dict[str, Any],
    picks: List[Dict[str, Any]],
    gw_logs: Sequence[Dict[str, Any]],
    fpl_average_points: int,
    prev_cumulative_pts: int,
    prev_cumulative_avg: int,
    now_iso: str,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """Apply official FPL auto-subs, captain 2x, and VC fallback for a finished GW."""
    gw = _safe_int(week["gw"])
    stats: Dict[int, Dict[str, int]] = defaultdict(lambda: {"minutes": 0, "points": 0})
    for log in gw_logs:
        if _safe_int(log.get("gw")) != gw:
            continue
        pid = _safe_int(log.get("fpl_player_id"))
        stats[pid]["minutes"] += _safe_int(log.get("minutes"))
        stats[pid]["points"] += _safe_int(log.get("total_points"))

    starters = [p for p in picks if bool(p["is_starter"])]
    bench = sorted([p for p in picks if not bool(p["is_starter"])], key=lambda x: _safe_int(x["bench_order"]))

    active_ids = {p["fpl_player_id"] for p in starters}
    pos_counts = defaultdict(int)
    for p in starters:
        pos_counts[p["position"]] += 1

    subbed_in: set[int] = set()
    subbed_out: set[int] = set()

    # 1. GK auto-sub
    start_gk = next(p for p in starters if p["position"] == "GK")
    bench_gk = next((p for p in bench if p["position"] == "GK"), None)
    if stats[start_gk["fpl_player_id"]]["minutes"] == 0 and bench_gk and stats[bench_gk["fpl_player_id"]]["minutes"] > 0:
        active_ids.remove(start_gk["fpl_player_id"])
        active_ids.add(bench_gk["fpl_player_id"])
        subbed_out.add(start_gk["fpl_player_id"])
        subbed_in.add(bench_gk["fpl_player_id"])

    # 2. Outfield auto-subs (formation-safe in bench_order)
    outfield_bench = [p for p in bench if p["position"] != "GK"]
    non_playing_outfield = [
        p for p in starters if p["position"] != "GK" and stats[p["fpl_player_id"]]["minutes"] == 0
    ]
    for out_p in non_playing_outfield:
        for in_p in outfield_bench:
            if in_p["fpl_player_id"] in subbed_in:
                continue
            if stats[in_p["fpl_player_id"]]["minutes"] <= 0:
                continue
            # Check formation stays legal
            trial = dict(pos_counts)
            trial[out_p["position"]] -= 1
            trial[in_p["position"]] += 1
            if (
                trial["DEF"] >= MIN_STARTERS["DEF"]
                and trial["MID"] >= MIN_STARTERS["MID"]
                and trial["FWD"] >= MIN_STARTERS["FWD"]
            ):
                active_ids.remove(out_p["fpl_player_id"])
                active_ids.add(in_p["fpl_player_id"])
                subbed_out.add(out_p["fpl_player_id"])
                subbed_in.add(in_p["fpl_player_id"])
                pos_counts = trial
                break

    # 3. Captain / Vice-Captain 2x fallback
    cap_id = _safe_int(week["captain_player_id"])
    vc_id = _safe_int(week["vice_captain_player_id"])
    double_id: Optional[int] = None
    if stats[cap_id]["minutes"] > 0:
        double_id = cap_id
    elif stats[vc_id]["minutes"] > 0:
        double_id = vc_id

    gross_pts = 0
    updated_picks: List[Dict[str, Any]] = []
    for p in picks:
        pid = _safe_int(p["fpl_player_id"])
        mins = stats[pid]["minutes"]
        raw_pts = stats[pid]["points"]
        if pid in active_ids:
            mult = 2 if pid == double_id else 1
            applied = raw_pts * mult
            gross_pts += applied
        else:
            applied = 0
        updated = dict(p)
        updated["gw_minutes"] = mins
        updated["gw_points"] = raw_pts
        updated["applied_points"] = applied
        updated["auto_subbed_in"] = pid in subbed_in
        updated["auto_subbed_out"] = pid in subbed_out
        updated["updated_at"] = now_iso
        updated_picks.append(updated)

    hit_pts = _safe_int(week.get("transfer_hit_pts"), 0)
    net_pts = gross_pts - hit_pts
    updated_week = dict(week)
    updated_week["status"] = "scored"
    updated_week["gw_gross_points"] = gross_pts
    updated_week["gw_points"] = net_pts
    updated_week["fpl_average_points"] = fpl_average_points
    updated_week["cumulative_points"] = prev_cumulative_pts + net_pts
    updated_week["cumulative_fpl_average"] = prev_cumulative_avg + fpl_average_points
    updated_week["scored_at"] = now_iso
    updated_week["updated_at"] = now_iso
    return updated_week, updated_picks


def print_summary(
    week: Dict[str, Any],
    picks: Sequence[Dict[str, Any]],
    transfers: Sequence[Dict[str, Any]],
) -> None:
    print(
        f"[SplitPitch XI] GW {week['gw']} ({week['status']}) | Formation: {week['formation']} | "
        f"Cost: £{week['squad_cost_m']:.1f}m | ITB: £{week['bank_m']:.1f}m | "
        f"FT: {week['free_transfers_after']} | Proj XI (incl C): {week['projected_xi_pts']:.1f}"
    )
    print("  STARTING XI:")
    for p in picks:
        if not p["is_starter"]:
            continue
        badge = " (C)" if p["is_captain"] else (" (V)" if p["is_vice_captain"] else "")
        venue = "H" if p["next_is_home"] else "A"
        print(
            f"    - [{p['position']:3s}] {p['web_name']}{badge:4s} ({p['team_tla']}) "
            f"£{p['purchase_price_m']:.1f}m | Next: {p['next_opponent_tla']} ({venue}) | "
            f"GW:{p['projected_next_gw_pts']:.1f} | 5GW:{p['projected_next5_pts']:.1f}"
        )
    print("  BENCH:")
    for p in sorted([x for x in picks if not x["is_starter"]], key=lambda x: _safe_int(x["bench_order"])):
        venue = "H" if p["next_is_home"] else "A"
        print(
            f"    - [{p['bench_order']}:{p['position']:3s}] {p['web_name']} ({p['team_tla']}) "
            f"£{p['purchase_price_m']:.1f}m | Next: {p['next_opponent_tla']} ({venue}) | "
            f"GW:{p['projected_next_gw_pts']:.1f} | 5GW:{p['projected_next5_pts']:.1f}"
        )
    if transfers:
        print("  TRANSFERS:")
        for t in transfers:
            print(f"    - OUT {t['out_web_name']} (£{t['out_selling_price_m']:.1f}m) -> IN {t['in_web_name']} (£{t['in_price_m']:.1f}m)")
    print(f"  RATIONALE: {week['rationale']}")


def _build_launch_week_rows(
    pool: Dict[int, Dict[str, Any]],
    *,
    season: str,
    target_gw: int,
    now_iso: str,
    decline_ids: set[int],
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """Build and validate a clean inaugural launch squad for target_gw."""
    squad = build_inaugural_squad(pool, budget_tenths=LAUNCH_BUDGET_TENTHS)
    starters, bench, formation, cap_id, vc_id = select_best_xi_and_bench(squad)
    captain = next(p for p in starters if p["fpl_player_id"] == cap_id)
    vice_captain = next(p for p in starters if p["fpl_player_id"] == vc_id)

    purchase_map = {p["fpl_player_id"]: p["price_tenths"] for p in squad}
    cost_t = sum(p["price_tenths"] for p in squad)
    bank_t = LAUNCH_BUDGET_TENTHS - cost_t
    squad_cost_m = tenths_to_price(cost_t)
    bank_m = tenths_to_price(bank_t)
    proj_xi_pts = round(
        sum(p["projected_next_gw_pts"] for p in starters) + captain["projected_next_gw_pts"],
        2,
    )
    rationale = build_launch_rationale(target_gw, formation, squad_cost_m, bank_m, captain, vice_captain, starters)

    week_row = {
        "id": f"{season}_gw{target_gw}",
        "season": season,
        "gw": target_gw,
        "launch_gw": target_gw,
        "status": "upcoming",
        "formation": formation,
        "squad_cost_m": squad_cost_m,
        "bank_m": bank_m,
        "free_transfers_before": 0,
        "transfers_made": 0,
        "transfer_hit_pts": 0,
        "free_transfers_after": 0,
        "projected_xi_pts": proj_xi_pts,
        "gw_points": None,
        "gw_gross_points": None,
        "cumulative_points": 0,
        "fpl_average_points": None,
        "cumulative_fpl_average": 0,
        "captain_player_id": cap_id,
        "vice_captain_player_id": vc_id,
        "rationale": rationale,
        "model_version": MODEL_VERSION,
        "locked_at": None,
        "scored_at": None,
        "updated_at": now_iso,
    }
    pick_rows = _format_pick_rows(season, target_gw, starters, bench, cap_id, vc_id, purchase_map, now_iso)
    validate_squad_legality(week_row, pick_rows, is_launch=True, decline_ids=decline_ids)
    return week_row, pick_rows


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Sync autonomous SplitPitch XI FPL model team (Spec 018/020).")
    parser.add_argument("--season", default="2026/2027", help="Season label (default: 2026/2027)")
    parser.add_argument("--dry-run", action="store_true", help="Compute and validate without writing to Supabase")
    parser.add_argument(
        "--rebuild-upcoming",
        action="store_true",
        help="Cleanly rebuild target_gw ONLY if status='upcoming' and pre-kickoff (never mutates locked/scored GWs)",
    )
    parser.add_argument("--output-json", default="", help="Optional path to write JSON output for inspection")
    args = parser.parse_args(argv)

    season_q = args.season.replace("/", "%2F")
    now_iso = utc_now_iso()

    print(f"[SplitPitch XI] Loading live telemetry & predictions from public Supabase (season={args.season})...")
    snapshots = fetch_supabase_table(
        "fpl_player_snapshots",
        f"select=*&season=eq.{season_q}&limit=1000",
        schema="public",
        fetch_all=True,
    )
    gw_logs = fetch_supabase_table(
        "fpl_player_gw_logs",
        f"select=*&season=eq.{season_q}&order=gw.asc,fpl_fixture_id.asc",
        schema="public",
        fetch_all=True,
    )
    predictions = fetch_supabase_table(
        "match_predictions_v2",
        (
            "select=match_id,matchday,utc_date,status,home_team_id,away_team_id,"
            "lambda_home,lambda_away,rho_param"
            f"&season=eq.{season_q}&order=matchday.asc&limit=1000"
        ),
        schema="public",
    )
    recommendations = fetch_supabase_table(
        "fpl_recommendations",
        f"select=fpl_player_id,category,as_of_gw&season=eq.{season_q}&limit=500",
        schema="public",
    )
    decline_ids: set[int] = {
        _safe_int(r.get("fpl_player_id"), 0)
        for r in recommendations
        if str(r.get("category") or "").strip().lower() == "decline" and _safe_int(r.get("fpl_player_id"), 0) > 0
    }
    print(f"[SplitPitch XI] Active In Decline exclusions loaded: {len(decline_ids)} player(s).")

    teams = fetch_supabase_teams()
    snapshot_as_of_gw = max((_safe_int(s.get("as_of_gw"), 1) for s in snapshots), default=1)

    events = fetch_fpl_events()
    gw_info = resolve_gameweeks(events, snapshot_as_of_gw)
    events_by_gw = gw_info["events_by_gw"]
    last_finished_gw = gw_info["last_finished_gw"]
    current_gw = gw_info["current_gw"]
    target_gw = gw_info["target_gw"]

    print(
        f"[SplitPitch XI] FPL events: last_finished=GW{last_finished_gw}, "
        f"current=GW{current_gw}, target_next=GW{target_gw}"
    )

    pool = build_player_pool(
        snapshots,
        gw_logs,
        predictions,
        teams,
        as_of_gw=snapshot_as_of_gw,
        target_gw=target_gw,
        decline_ids=decline_ids,
    )
    print(f"[SplitPitch XI] Built player pool: {len(pool)} players with GW{target_gw} projections.")

    existing_weeks: List[Dict[str, Any]] = []
    if not args.dry_run:
        if not table_exists_in_supabase("fpl_model_team_weeks", schema="public"):
            raise RuntimeError(
                "Table public.fpl_model_team_weeks does not exist in Supabase. "
                "Apply supabase/migrations/20261221150000_spec018_fpl_model_team.sql first."
            )
        if not table_exists_in_supabase("fpl_model_team_weeks", schema="dev"):
            raise RuntimeError(
                "Table dev.fpl_model_team_weeks does not exist in Supabase. "
                "Apply supabase/migrations/20261221150000_spec018_fpl_model_team.sql first."
            )
        existing_weeks = fetch_supabase_table(
            "fpl_model_team_weeks",
            f"select=*&season=eq.{season_q}&order=gw.asc",
            schema="public",
        )

    weeks_to_upsert: List[Dict[str, Any]] = []
    picks_to_upsert: List[Dict[str, Any]] = []
    transfers_to_upsert: List[Dict[str, Any]] = []
    gws_to_clean_before_upsert: set[int] = set()

    if not existing_weeks:
        # Clean inaugural launch at target_gw (next upcoming GW, e.g. GW 17)
        week_row, pick_rows = _build_launch_week_rows(
            pool,
            season=args.season,
            target_gw=target_gw,
            now_iso=now_iso,
            decline_ids=decline_ids,
        )
        weeks_to_upsert.append(week_row)
        picks_to_upsert.extend(pick_rows)
    else:
        # 1. Score any existing weeks that have finished, lock any current/in-play week
        cum_pts = 0
        cum_avg = 0
        latest_week = None
        latest_picks: List[Dict[str, Any]] = []

        for wk in existing_weeks:
            w_gw = _safe_int(wk["gw"])
            wk_picks = fetch_supabase_table(
                "fpl_model_team_picks",
                f"select=*&season=eq.{season_q}&gw=eq.{w_gw}&order=squad_slot.asc",
                schema="public",
            )
            if wk["status"] == "scored":
                cum_pts = _safe_int(wk.get("cumulative_points"), cum_pts)
                cum_avg = _safe_int(wk.get("cumulative_fpl_average"), cum_avg)
                latest_week = wk
                latest_picks = wk_picks
                continue

            if w_gw <= last_finished_gw:
                ev = events_by_gw.get(w_gw, {})
                fpl_avg = _safe_int(ev.get("average_entry_score"), 0)
                scored_w, scored_p = score_week_from_logs(wk, wk_picks, gw_logs, fpl_avg, cum_pts, cum_avg, now_iso)
                cum_pts = scored_w["cumulative_points"]
                cum_avg = scored_w["cumulative_fpl_average"]
                weeks_to_upsert.append(scored_w)
                picks_to_upsert.extend(scored_p)
                latest_week = scored_w
                latest_picks = scored_p
            elif current_gw is not None and w_gw == current_gw and wk["status"] == "upcoming":
                locked_w = dict(wk)
                locked_w["status"] = "locked"
                locked_w["locked_at"] = now_iso
                locked_w["updated_at"] = now_iso
                weeks_to_upsert.append(locked_w)
                latest_week = locked_w
                latest_picks = wk_picks
            else:
                latest_week = wk
                latest_picks = wk_picks

        # 2. If target_gw > latest locked/scored week, plan target_gw using transfer rules
        existing_gws = {_safe_int(w["gw"]) for w in existing_weeks}
        if target_gw not in existing_gws and latest_week is not None and target_gw > _safe_int(latest_week["gw"]):
            next_w, next_p, next_tx = plan_next_gw_from_previous(
                latest_week,
                latest_picks,
                pool,
                season=args.season,
                target_gw=target_gw,
                now_iso=now_iso,
                decline_ids=decline_ids,
            )
            weeks_to_upsert.append(next_w)
            picks_to_upsert.extend(next_p)
            transfers_to_upsert.extend(next_tx)
        elif target_gw in existing_gws:
            # Refresh only if explicitly requested via --rebuild-upcoming AND strictly pre-deadline upcoming
            existing_target = next(w for w in existing_weeks if _safe_int(w["gw"]) == target_gw)
            is_pre_deadline_upcoming = (
                existing_target["status"] == "upcoming"
                and target_gw > last_finished_gw
                and (current_gw is None or target_gw != current_gw)
            )
            if args.rebuild_upcoming and is_pre_deadline_upcoming:
                launch_gw = _safe_int(existing_target.get("launch_gw"), target_gw)
                if target_gw == launch_gw:
                    print(f"[SplitPitch XI] --rebuild-upcoming: rebuilding inaugural upcoming GW {target_gw} launch squad...")
                    rebuilt_w, rebuilt_p = _build_launch_week_rows(
                        pool,
                        season=args.season,
                        target_gw=target_gw,
                        now_iso=now_iso,
                        decline_ids=decline_ids,
                    )
                    weeks_to_upsert.append(rebuilt_w)
                    picks_to_upsert.extend(rebuilt_p)
                    gws_to_clean_before_upsert.add(target_gw)
                else:
                    prior_weeks = [w for w in existing_weeks if _safe_int(w["gw"]) < target_gw]
                    if not prior_weeks:
                        raise RuntimeError(f"Cannot rebuild non-launch GW {target_gw}: no prior week found.")
                    prior_w = max(prior_weeks, key=lambda w: _safe_int(w["gw"]))
                    prior_picks = fetch_supabase_table(
                        "fpl_model_team_picks",
                        f"select=*&season=eq.{season_q}&gw=eq.{_safe_int(prior_w['gw'])}&order=squad_slot.asc",
                        schema="public",
                    )
                    print(f"[SplitPitch XI] --rebuild-upcoming: rebuilding upcoming GW {target_gw} from GW {prior_w['gw']}...")
                    rebuilt_w, rebuilt_p, rebuilt_tx = plan_next_gw_from_previous(
                        prior_w,
                        prior_picks,
                        pool,
                        season=args.season,
                        target_gw=target_gw,
                        now_iso=now_iso,
                        decline_ids=decline_ids,
                    )
                    weeks_to_upsert.append(rebuilt_w)
                    picks_to_upsert.extend(rebuilt_p)
                    transfers_to_upsert.extend(rebuilt_tx)
                    gws_to_clean_before_upsert.add(target_gw)
            elif existing_target["status"] == "upcoming":
                print(f"[SplitPitch XI] GW {target_gw} already exists with status=upcoming; preserving current squad.")
            else:
                print(f"[SplitPitch XI] GW {target_gw} is {existing_target['status']} (immutable).")

    for wk in weeks_to_upsert:
        wk_picks = [p for p in picks_to_upsert if _safe_int(p["gw"]) == _safe_int(wk["gw"])]
        wk_tx = [t for t in transfers_to_upsert if _safe_int(t["gw"]) == _safe_int(wk["gw"])]
        if wk_picks:
            print_summary(wk, wk_picks, wk_tx)

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(
                {
                    "season": args.season,
                    "model_version": MODEL_VERSION,
                    "as_of_gw": snapshot_as_of_gw,
                    "target_gw": target_gw,
                    "decline_exclusions_count": len(decline_ids),
                    "weeks": weeks_to_upsert,
                    "picks": picks_to_upsert,
                    "transfers": transfers_to_upsert,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"[SplitPitch XI] Wrote output JSON to {out_path}")

    if args.dry_run:
        print("[SplitPitch XI] --dry-run enabled: skipping all Supabase writes.")
        return 0

    for schema in ("public", "dev"):
        for rw_gw in sorted(gws_to_clean_before_upsert):
            delete_supabase_rows("fpl_model_team_picks", {"season": args.season, "gw": rw_gw}, schema=schema)
            delete_supabase_rows("fpl_model_team_transfers", {"season": args.season, "gw": rw_gw}, schema=schema)
            print(f"[SplitPitch XI] Schema={schema}: cleared prior upcoming GW {rw_gw} picks & transfers before upsert.")
        w_cnt = upsert_supabase_rows("fpl_model_team_weeks", weeks_to_upsert, on_conflict="id", chunk_size=50, schema=schema)
        p_cnt = upsert_supabase_rows("fpl_model_team_picks", picks_to_upsert, on_conflict="id", chunk_size=100, schema=schema)
        t_cnt = upsert_supabase_rows("fpl_model_team_transfers", transfers_to_upsert, on_conflict="id", chunk_size=50, schema=schema)
        print(f"[SplitPitch XI] Schema={schema}: upserted {w_cnt} week(s), {p_cnt} pick(s), {t_cnt} transfer(s).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
