"""FPL Recommendations Engine (Spec 016 — 2026/27 Scoring Rules).

Computes three mutually exclusive recommendation categories split into
position-relative price tiers (Cheap / Mid / Expensive):
  1. On the Rise (`rise`)       — Positive rolling 4-5 GW underlying trend + fixtures + reliable mins
  2. In Decline (`decline`)     — Strict ownership floor (`selected_by_percent > 8.0`)
  3. Long Shots (`long_shot`)   — Strict differential ceiling (`selected_by_percent <= 8.0`) + explicit Risk Tag

Uses ONLY:
  - Official FPL player snapshots & GW match logs (`fpl_player_snapshots`, `fpl_player_gw_logs`
    or `--input-json` from `ingest_fpl_player_telemetry.py --dry-run`)
  - SplitPitch `public.match_predictions_v2` (team expected goals lambda_home/lambda_away & rho_param)
  - SplitPitch `public.teams` (canonical names/TLAs)

Target tables (dual-schema sync when NOT running --dry-run):
  - public.fpl_recommendations & dev.fpl_recommendations

Usage:
  .\.venv\Scripts\python.exe scripts/compute_fpl_recommendations.py --dry-run --input-json scratch/fpl_player_telemetry_dry_run.json --output-json scratch/fpl_recommendations_dry_run.json
  .\.venv\Scripts\python.exe scripts/compute_fpl_recommendations.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import re
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from free_data_common import (  # noqa: E402
    delete_supabase_rows,
    fetch_supabase_table,
    fetch_supabase_teams,
    table_exists_in_supabase,
    upsert_supabase_rows,
    utc_now_iso,
)
from ingest_fpl_player_telemetry import PRICE_TIER_BANDS, classify_price_tier  # noqa: E402
from team_mapping import BY_FD_ID  # noqa: E402

MODEL_VERSION = "fpl-rec-v1.0-2627"
GOAL_PTS = {"GK": 10.0, "DEF": 6.0, "MID": 5.0, "FWD": 4.0}
CS_PTS = {"GK": 4.0, "DEF": 4.0, "MID": 1.0, "FWD": 0.0}
# Empirical Bayes priors for per-match DefCon threshold hit-rate (2026/27 rules)
# DEF: 10+ CBIT | MID/FWD: 12+ CBIRT | GK: ineligible
DEFCON_PRIOR_RATE = {"GK": 0.0, "DEF": 0.24, "MID": 0.14, "FWD": 0.02}
DEFCON_PRIOR_WEIGHT = 3.0
MIN_OWNERSHIP_DECLINE = 8.0
LONG_SHOT_MAX_OWNERSHIP = 8.0
TARGET_PER_TIER = 6
MIN_PER_TIER = 2
PRICE_TIERS = ("cheap", "mid", "expensive")
CATEGORIES = ("rise", "decline", "long_shot")
UPCOMING_HORIZON = 5


def _safe_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        v = float(val)
        return v if math.isfinite(v) else default
    except (TypeError, ValueError):
        return default


def _safe_int(val: Any, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        v = float(val)
        return int(v) if math.isfinite(v) else default
    except (TypeError, ValueError):
        return default


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def dixon_coles_tau(x: int, y: int, lam_x: float, lam_y: float, rho: float) -> float:
    if x == 0 and y == 0:
        return max(0.0, 1.0 - lam_x * lam_y * rho)
    if x == 1 and y == 0:
        return max(0.0, 1.0 + lam_y * rho)
    if x == 0 and y == 1:
        return max(0.0, 1.0 + lam_x * rho)
    if x == 1 and y == 1:
        return max(0.0, 1.0 - rho)
    return 1.0


def poisson_pmf(k: int, lam: float) -> float:
    if lam <= 0.0:
        return 1.0 if k == 0 else 0.0
    return math.exp(-lam) * (lam ** k) / math.factorial(k)


def dixon_coles_clean_sheet_prob(team_xg: float, opp_xg: float, rho: float) -> float:
    """Probability the team concedes 0 goals under Dixon-Coles (summed over x=0..10)."""
    total = 0.0
    opp_zero = poisson_pmf(0, opp_xg)
    for x in range(11):
        tau = dixon_coles_tau(x, 0, team_xg, opp_xg, rho)
        total += tau * poisson_pmf(x, team_xg) * opp_zero
    return _clamp(total, 0.01, 0.90)


def fixture_difficulty_bucket(position: str, team_xg: float, opp_xg: float, cs_prob: float) -> int:
    """1 (easiest) to 5 (hardest) derived strictly from match_predictions_v2 xG/CS."""
    if position in ("GK", "DEF"):
        score = 52.0 * cs_prob + 48.0 * _clamp((2.2 - opp_xg) / 1.7, 0.0, 1.0)
        # Note: scaled 0..100 approx
        score_100 = 100.0 * (0.55 * _clamp(cs_prob / 0.48, 0.0, 1.0) + 0.45 * _clamp((2.2 - opp_xg) / 1.7, 0.0, 1.0))
    else:
        score_100 = 100.0 * (0.75 * _clamp((team_xg - 0.55) / 1.85, 0.0, 1.0) + 0.25 * _clamp((2.2 - opp_xg) / 1.7, 0.0, 1.0))
    if score_100 >= 74:
        return 1
    if score_100 >= 58:
        return 2
    if score_100 >= 42:
        return 3
    if score_100 >= 28:
        return 4
    return 5


def build_team_upcoming_fixtures(
    predictions: Sequence[Dict[str, Any]],
    team_meta: Dict[int, Dict[str, Any]],
    as_of_gw: int,
    horizon: int = UPCOMING_HORIZON,
) -> Tuple[Dict[int, List[Dict[str, Any]]], float]:
    """Build next-N upcoming fixtures per team from public.match_predictions_v2."""
    by_team: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    lambdas: List[float] = []

    upcoming_preds = [
        p
        for p in predictions
        if str(p.get("status") or "") not in ("FINISHED", "AWARDED")
        and _safe_int(p.get("matchday")) >= as_of_gw
        and p.get("lambda_home") is not None
        and p.get("lambda_away") is not None
    ]
    # Prefer strictly > as_of_gw when enough fixtures exist, otherwise include >= as_of_gw
    strict_future = [p for p in upcoming_preds if _safe_int(p.get("matchday")) > as_of_gw]
    pool = strict_future if len(strict_future) >= 40 else upcoming_preds
    pool.sort(key=lambda r: (_safe_int(r.get("matchday")), str(r.get("utc_date") or ""), _safe_int(r.get("match_id"))))

    for p in pool:
        h_id = _safe_int(p.get("home_team_id"))
        a_id = _safe_int(p.get("away_team_id"))
        lam_h = _clamp(_safe_float(p.get("lambda_home"), 1.35), 0.15, 5.0)
        lam_a = _clamp(_safe_float(p.get("lambda_away"), 1.15), 0.15, 5.0)
        rho = _clamp(_safe_float(p.get("rho_param"), -0.10), -0.25, 0.25)
        gw = _safe_int(p.get("matchday"))
        lambdas.extend([lam_h, lam_a])

        for is_home, tid, opp_id, t_xg, o_xg in (
            (True, h_id, a_id, lam_h, lam_a),
            (False, a_id, h_id, lam_a, lam_h),
        ):
            if len(by_team[tid]) >= horizon:
                continue
            opp_canon = BY_FD_ID.get(opp_id)
            opp_tla = opp_canon.fpl_short_name if opp_canon else str(team_meta.get(opp_id, {}).get("tla") or f"T{opp_id}")
            opp_name = opp_canon.fpl_name if opp_canon else str(team_meta.get(opp_id, {}).get("short_name") or f"Team {opp_id}")
            cs_prob = dixon_coles_clean_sheet_prob(t_xg, o_xg, rho)
            by_team[tid].append(
                {
                    "gw": gw,
                    "opponent_team_id": opp_id,
                    "opponent_tla": opp_tla,
                    "opponent_name": opp_name,
                    "is_home": is_home,
                    "team_xg": round(t_xg, 2),
                    "opp_xg": round(o_xg, 2),
                    "cs_prob": round(cs_prob, 3),
                }
            )

    avg_lambda = sum(lambdas) / len(lambdas) if lambdas else 1.35
    return by_team, max(0.8, avg_lambda)


def compute_fixture_ease_score(
    position: str,
    fixtures: Sequence[Dict[str, Any]],
) -> float:
    """0–100 fixture ease score grounded strictly in match_predictions_v2."""
    if not fixtures:
        return 50.0
    scores: List[float] = []
    for fx in fixtures:
        t_xg = _safe_float(fx["team_xg"], 1.3)
        o_xg = _safe_float(fx["opp_xg"], 1.3)
        cs = _safe_float(fx["cs_prob"], 0.25)
        if position in ("GK", "DEF"):
            s = 100.0 * (0.55 * _clamp(cs / 0.48, 0.0, 1.0) + 0.45 * _clamp((2.2 - o_xg) / 1.7, 0.0, 1.0))
        elif position == "MID":
            s = 100.0 * (
                0.65 * _clamp((t_xg - 0.55) / 1.85, 0.0, 1.0)
                + 0.20 * _clamp((2.2 - o_xg) / 1.7, 0.0, 1.0)
                + 0.15 * _clamp(cs / 0.48, 0.0, 1.0)
            )
        else:
            s = 100.0 * (0.85 * _clamp((t_xg - 0.55) / 1.85, 0.0, 1.0) + 0.15 * _clamp((2.2 - o_xg) / 1.7, 0.0, 1.0))
        scores.append(s)
    return round(_clamp(sum(scores) / len(scores), 5.0, 95.0), 1)


def decorate_upcoming_fixtures(
    position: str,
    fixtures: Sequence[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    decorated: List[Dict[str, Any]] = []
    for fx in fixtures:
        t_xg = _safe_float(fx["team_xg"], 1.3)
        o_xg = _safe_float(fx["opp_xg"], 1.3)
        cs = _safe_float(fx["cs_prob"], 0.25)
        decorated.append(
            {
                "gw": _safe_int(fx["gw"]),
                "opponent_tla": str(fx["opponent_tla"]),
                "opponent_name": str(fx["opponent_name"]),
                "is_home": bool(fx["is_home"]),
                "team_xg": round(t_xg, 2),
                "opp_xg": round(o_xg, 2),
                "cs_prob": round(cs, 3),
                "difficulty": fixture_difficulty_bucket(position, t_xg, o_xg, cs),
            }
        )
    return decorated


def compute_player_metrics(
    snap: Dict[str, Any],
    player_logs: Sequence[Dict[str, Any]],
    upcoming_raw: Sequence[Dict[str, Any]],
    avg_lambda: float,
    as_of_gw: int,
) -> Dict[str, Any]:
    """Compute rolling 5-GW trends, shrunk DefCon hit-rate, and 2026/27 projected xPts."""
    pos = str(snap["position"])
    price_m = _safe_float(snap["price_m"])
    price_tier = classify_price_tier(pos, price_m)
    ownership = _safe_float(snap["selected_by_percent"])
    status = str(snap.get("status") or "a")
    cop = snap.get("chance_of_playing_next_round")
    cop_val = _safe_int(cop, 100) if cop is not None else (100 if status == "a" else 0)
    avail_factor = 1.0 if status == "a" else _clamp(cop_val / 100.0, 0.0, 0.9)

    season_mins = _safe_int(snap.get("minutes"))
    season_starts = _safe_int(snap.get("starts"))
    season_xg = _safe_float(snap.get("expected_goals"))
    season_xa = _safe_float(snap.get("expected_assists"))
    season_xgi = _safe_float(snap.get("expected_goal_involvements"))
    season_goals = _safe_int(snap.get("goals_scored"))
    season_saves = _safe_int(snap.get("saves"))
    season_yc = _safe_int(snap.get("yellow_cards"))
    season_rc = _safe_int(snap.get("red_cards"))
    season_bps = _safe_float(snap.get("bps"))

    # Group GW logs by gw descending and build window over the last 5 completed GWs
    sorted_logs = sorted(player_logs, key=lambda r: (_safe_int(r["gw"]), _safe_int(r["fpl_fixture_id"])))
    recent_5_gws = [r for r in sorted_logs if _safe_int(r["gw"]) > as_of_gw - 5]
    older_logs = [r for r in sorted_logs if _safe_int(r["gw"]) <= as_of_gw - 5]
    last_5_apps = sorted_logs[-5:]

    r5_mins = sum(_safe_int(r["minutes"]) for r in recent_5_gws)
    r5_starts = sum(_safe_int(r["starts"]) for r in recent_5_gws)
    r5_xg = sum(_safe_float(r["expected_goals"]) for r in recent_5_gws)
    r5_xa = sum(_safe_float(r["expected_assists"]) for r in recent_5_gws)
    r5_xgi = sum(_safe_float(r["expected_goal_involvements"]) for r in recent_5_gws)
    r5_bps = sum(_safe_float(r["bps"]) for r in recent_5_gws)
    r5_saves = sum(_safe_int(r["saves"]) for r in recent_5_gws)
    r5_pts = sum(_safe_int(r["total_points"]) for r in recent_5_gws)
    r5_apps = len(recent_5_gws)

    # Denominator of 5 GWs so missed/benched GWs naturally lower avg minutes
    rolling_minutes_avg = round(r5_mins / 5.0, 1)
    season_apps = max(1, len(sorted_logs))
    season_minutes_avg = season_mins / max(1, as_of_gw) if as_of_gw > 0 else 0.0
    older_mins_avg = (
        sum(_safe_int(r["minutes"]) for r in older_logs) / max(1, as_of_gw - 5)
        if as_of_gw > 5
        else season_minutes_avg
    )
    minutes_drop = max(0.0, older_mins_avg - rolling_minutes_avg)

    # Underlying per-90 rates (stabilize very small rolling samples)
    baseline_xg_p90 = (season_xg / season_mins * 90.0) if season_mins >= 90 else 0.0
    baseline_xa_p90 = (season_xa / season_mins * 90.0) if season_mins >= 90 else 0.0
    baseline_xgi_p90 = (season_xgi / season_mins * 90.0) if season_mins >= 90 else 0.0

    rolling_xg_p90 = (r5_xg / r5_mins * 90.0) if r5_mins >= 90 else baseline_xg_p90 * 0.5
    rolling_xa_p90 = (r5_xa / r5_mins * 90.0) if r5_mins >= 90 else baseline_xa_p90 * 0.5
    rolling_xgi_p90 = (r5_xgi / r5_mins * 90.0) if r5_mins >= 90 else baseline_xgi_p90 * 0.5

    xgi_trend_delta = rolling_xgi_p90 - baseline_xgi_p90

    # Per-match DefCon threshold hit-rate (empirical Bayes shrinkage toward position prior)
    prior_rate = DEFCON_PRIOR_RATE[pos]
    if pos == "GK":
        raw_defcon_hit_rate = 0.0
        shrunk_defcon_hit_rate = 0.0
        season_defcon_hits = 0
    else:
        season_defcon_hits = sum(1 for r in sorted_logs if bool(r.get("defcon_hit")))
        recent_defcon_hits = sum(1 for r in last_5_apps if bool(r.get("defcon_hit")))
        n_recent = len(last_5_apps)
        raw_defcon_hit_rate = (recent_defcon_hits / n_recent) if n_recent > 0 else 0.0
        # Blend last-5 match hits with prior + small season weight
        eff_hits = recent_defcon_hits + DEFCON_PRIOR_WEIGHT * prior_rate
        eff_n = n_recent + DEFCON_PRIOR_WEIGHT
        shrunk_defcon_hit_rate = _clamp(eff_hits / eff_n, 0.0, 0.95)

    # Rolling BPS avg per played appearance (or 0 if absent)
    rolling_bps_avg = (r5_bps / r5_apps) if r5_apps > 0 else (season_bps / season_apps)

    # Blended rates for 2026/27 xPts projection
    blend_w = _clamp(r5_mins / 360.0, 0.0, 0.65)
    proj_xg_p90 = blend_w * rolling_xg_p90 + (1.0 - blend_w) * baseline_xg_p90
    proj_xa_p90 = blend_w * rolling_xa_p90 + (1.0 - blend_w) * baseline_xa_p90
    saves_p90 = (
        0.55 * (r5_saves / r5_mins * 90.0 if r5_mins >= 90 else 0.0)
        + 0.45 * (season_saves / season_mins * 90.0 if season_mins >= 90 else 0.0)
        if pos == "GK"
        else 0.0
    )
    yc_p90 = (season_yc / season_mins * 90.0) if season_mins >= 90 else 0.08
    rc_p90 = (season_rc / season_mins * 90.0) if season_mins >= 90 else 0.005

    # Expected minutes factor per upcoming fixture
    if r5_apps > 0:
        avg_app_mins = r5_mins / r5_apps
    elif season_apps > 0:
        avg_app_mins = season_mins / season_apps
    else:
        avg_app_mins = 0.0
    start_prob = _clamp((r5_starts / 5.0) * 0.75 + 0.25 * (avg_app_mins / 90.0), 0.0, 1.0)
    exp_mins_per_fix = _clamp(rolling_minutes_avg * 0.75 + (season_mins / max(1, as_of_gw)) * 0.25, 0.0, 90.0)
    exp_mins_per_fix *= avail_factor
    p_play = _clamp(exp_mins_per_fix / 60.0, 0.0, 1.0)
    p_60plus = _clamp((exp_mins_per_fix - 22.0) / 52.0, 0.0, 0.96) * avail_factor
    mins_fraction = _clamp(exp_mins_per_fix / 90.0, 0.0, 1.0)

    # 2026/27 BPS bonus proxy (rebalanced BPS favors SOT, key actions, clean sheets, DefCon)
    exp_bonus_base = _clamp((rolling_bps_avg - 11.0) / 28.0, 0.0, 1.15) * p_60plus

    # Compute exact 5-GW projected xPts from match_predictions_v2
    fixtures_decorated = decorate_upcoming_fixtures(pos, upcoming_raw)
    fixture_ease = compute_fixture_ease_score(pos, upcoming_raw)
    proj_xpts_next5 = 0.0
    avg_opp_xg = sum(_safe_float(f["opp_xg"], 1.3) for f in fixtures_decorated) / max(1, len(fixtures_decorated))
    avg_team_xg = sum(_safe_float(f["team_xg"], 1.3) for f in fixtures_decorated) / max(1, len(fixtures_decorated))
    avg_cs_prob = sum(_safe_float(f["cs_prob"], 0.25) for f in fixtures_decorated) / max(1, len(fixtures_decorated))

    for fx in fixtures_decorated:
        t_xg = _safe_float(fx["team_xg"], avg_lambda)
        o_xg = _safe_float(fx["opp_xg"], avg_lambda)
        cs_p = _safe_float(fx["cs_prob"], 0.25)
        att_scale = _clamp(t_xg / avg_lambda, 0.50, 1.75)
        def_scale = _clamp(o_xg / avg_lambda, 0.55, 1.65)

        app_pts = 1.0 * p_play + 1.0 * p_60plus
        goal_pts = GOAL_PTS[pos] * proj_xg_p90 * mins_fraction * att_scale
        assist_pts = 3.0 * proj_xa_p90 * mins_fraction * att_scale
        cs_pts = CS_PTS[pos] * cs_p * p_60plus
        gc_pts = (-0.5 * o_xg * p_60plus) if pos in ("GK", "DEF") else 0.0
        save_pts = ((saves_p90 * mins_fraction * def_scale) / 3.0) if pos == "GK" else 0.0
        card_pts = -(1.0 * yc_p90 + 3.0 * rc_p90) * mins_fraction
        defcon_pts = (2.0 * shrunk_defcon_hit_rate * p_60plus) if pos != "GK" else 0.0
        bonus_pts = exp_bonus_base * (0.75 + 0.25 * att_scale)

        proj_xpts_next5 += app_pts + goal_pts + assist_pts + cs_pts + gc_pts + save_pts + card_pts + defcon_pts + bonus_pts

    # Normalize if fewer than 5 fixtures remain
    if 0 < len(fixtures_decorated) < UPCOMING_HORIZON:
        proj_xpts_next5 *= UPCOMING_HORIZON / len(fixtures_decorated)

    goals_minus_xg = round(season_goals - season_xg, 2)
    recent_missed_gap = any(_safe_int(r["minutes"]) == 0 for r in recent_5_gws) or (len(recent_5_gws) < 4 and as_of_gw >= 6)

    # Full name
    first = str(snap.get("first_name") or "").strip()
    second = str(snap.get("second_name") or "").strip()
    full_name = f"{first} {second}".strip() or str(snap["web_name"])

    return {
        "fpl_player_id": _safe_int(snap["fpl_player_id"]),
        "web_name": str(snap["web_name"]),
        "full_name": full_name,
        "team_id": _safe_int(snap["team_id"]),
        "team_tla": str(snap["team_tla"]),
        "team_name": str(snap["team_name"]),
        "element_type": _safe_int(snap["element_type"]),
        "position": pos,
        "price_m": round(price_m, 2),
        "price_tier": price_tier,
        "selected_by_percent": round(ownership, 2),
        "status": status,
        "chance_of_playing_next_round": cop_val if cop is not None else None,
        "news": str(snap.get("news") or "").strip(),
        "season_minutes": season_mins,
        "season_starts": season_starts,
        "season_apps": season_apps,
        "season_goals": season_goals,
        "season_xg": round(season_xg, 2),
        "season_xgi": round(season_xgi, 2),
        "season_defcon_hits": season_defcon_hits,
        "recent_apps_5": r5_apps,
        "r5_pts": r5_pts,
        "r5_mins": r5_mins,
        "rolling_minutes_avg": rolling_minutes_avg,
        "season_minutes_avg": round(season_minutes_avg, 1),
        "minutes_drop": round(minutes_drop, 1),
        "rolling_starts_5": r5_starts,
        "rolling_xgi_p90": round(rolling_xgi_p90, 3),
        "baseline_xgi_p90": round(baseline_xgi_p90, 3),
        "xgi_trend_delta": round(xgi_trend_delta, 3),
        "rolling_defcon_hit_rate": round(raw_defcon_hit_rate if pos != "GK" else 0.0, 3),
        "shrunk_defcon_hit_rate": round(shrunk_defcon_hit_rate, 3),
        "rolling_bps_avg": round(rolling_bps_avg, 2),
        "saves_p90": round(saves_p90, 2),
        "goals_minus_xg": goals_minus_xg,
        "projected_xpts_next5": round(_clamp(proj_xpts_next5, 0.0, 65.0), 2),
        "fixture_ease_score": fixture_ease,
        "avg_opp_xg": round(avg_opp_xg, 2),
        "avg_team_xg": round(avg_team_xg, 2),
        "avg_cs_prob": round(avg_cs_prob, 3),
        "upcoming_fixtures_json": fixtures_decorated,
        "recent_missed_gap": recent_missed_gap,
        "start_prob": round(start_prob, 2),
    }


def _pick_variant(player_id: int, variants: Sequence[str]) -> str:
    """Deterministically select a varied plain-English template per player."""
    return variants[abs(player_id) % len(variants)]


def _fixture_tone(m: Dict[str, Any]) -> str:
    """Qualitative description of upcoming fixtures without repeating team codes."""
    fxs = m["upcoming_fixtures_json"]
    home_count = sum(1 for fx in fxs if fx.get("is_home"))
    ease = m["fixture_ease_score"]
    if ease >= 60.0:
        if home_count >= 3:
            return "a friendly run of home fixtures"
        return "a kind stretch of upcoming fixtures"
    if ease >= 48.0:
        if home_count >= 3:
            return "a balanced schedule skewed toward home games"
        return "a steady run of playable fixtures"
    return "a trickier run of matches"


def _score_decline(m: Dict[str, Any]) -> Tuple[float, str]:
    """Score widely-owned players (>8.0%) showing warning signs."""
    reasons: List[Tuple[float, str]] = []
    score = 0.0
    pid = _safe_int(m["fpl_player_id"])

    # 1. Injury / suspension / doubt flag
    if m["status"] in ("i", "s", "n") or (
        m["chance_of_playing_next_round"] is not None
        and m["chance_of_playing_next_round"] <= 50
    ):
        c = 4.2
        score += c
        # injury / suspension flag
        reasons.append((c, "injury"))
    elif m["status"] == "d" or (
        m["chance_of_playing_next_round"] is not None
        and m["chance_of_playing_next_round"] <= 75
    ):
        c = 2.4
        score += c
        # doubtful flag
        reasons.append((c, "doubt"))

    # 2. Minutes / rotation drop
    if m["minutes_drop"] >= 18.0:
        c = _clamp(m["minutes_drop"] / 15.0, 0.8, 3.2)
        score += c
        reasons.append((c, "minutes_drop"))
    elif m["rolling_minutes_avg"] < 55.0:
        c = _clamp((60.0 - m["rolling_minutes_avg"]) / 18.0, 0.6, 2.6)
        score += c
        reasons.append((c, "low_minutes"))

    # 3. Falling underlying xGI/90
    if m["xgi_trend_delta"] < -0.05 and m["position"] != "GK":
        c = _clamp(abs(m["xgi_trend_delta"]) * 6.5, 0.5, 3.2)
        score += c
        reasons.append((c, "cooling_threat"))

    # 4. Unsustainable finishing overperformance (Goals >> xG, both absolute & relative)
    xg_denom = max(m["season_xg"], 0.8)
    overperf_ratio = m["season_goals"] / xg_denom if m["position"] != "GK" else 1.0
    if m["position"] != "GK" and (
        (m["goals_minus_xg"] >= 2.0 and overperf_ratio >= 1.35)
        or m["goals_minus_xg"] >= 3.5
    ):
        c = _clamp((m["goals_minus_xg"] - 1.2) * 1.05, 0.7, 3.0)
        score += c
        reasons.append((c, "hot_finishing"))

    # 5. Negative fixture swing (low fixture_ease_score from match_predictions_v2)
    if m["fixture_ease_score"] < 46.0:
        c = _clamp((48.0 - m["fixture_ease_score"]) / 11.0, 0.5, 2.8)
        score += c
        reasons.append((c, "tough_run"))

    # 6. Weak absolute upcoming xPts (avoid penalizing £15m premiums solely on pts/£m ratio)
    xpts_floor = 13.0 if m["position"] == "GK" else 15.5
    if m["projected_xpts_next5"] < xpts_floor:
        c = _clamp((xpts_floor - m["projected_xpts_next5"]) * 0.28, 0.4, 2.4)
        score += c
        reasons.append((c, "low_outlook"))

    reasons.sort(key=lambda x: x[0], reverse=True)
    primary = reasons[0][1] if reasons else "trailing"
    secondary = reasons[1][1] if len(reasons) > 1 else ""

    if primary == "injury":
        headline = _pick_variant(
            pid,
            (
                "Availability is a major concern right now—worth moving on while value holds.",
                "Sidelined or heavily limited for now, making this a clean spot to sell and reinvest.",
                "Fitness setbacks have knocked him off course—better options are ready to step straight in.",
            ),
        )
    elif primary == "doubt":
        if secondary == "tough_run":
            headline = "Carrying a fitness doubt right before a tough run—an easy transfer out if you need cover."
        else:
            headline = _pick_variant(
                pid,
                (
                    "Questionable fitness clouds his short-term outlook, so consider pivoting to a safer starter.",
                    "Not guaranteed to start while nursing a knock—hard to trust as a hold this week.",
                ),
            )
    elif primary in ("minutes_drop", "low_minutes"):
        if secondary == "tough_run":
            headline = "Minutes have dipped just as the schedule turns nasty—time to look elsewhere."
        elif secondary == "cooling_threat":
            headline = "Playing time and attacking threat have both faded recently—worth stepping aside."
        else:
            headline = _pick_variant(
                pid,
                (
                    "Minutes have dried up lately, leaving too much value sitting on the bench.",
                    "No longer locking down ninety minutes a week—rotation risk is eating into returns.",
                    "Recent playing time has slipped sharply, making it smart to move on before prices drop.",
                ),
            )
    elif primary == "cooling_threat":
        if secondary == "tough_run":
            headline = "Attacking output has cooled off right before a difficult spell—tough case to hold."
        elif secondary == "hot_finishing":
            headline = "Chances have thinned out after a lucky finishing streak—regression risk is building."
        else:
            headline = _pick_variant(
                pid,
                (
                    "Goal threat has noticeably cooled in recent weeks—better momentum lies elsewhere.",
                    "Not getting into the same dangerous positions lately, putting returns at risk.",
                    "Creative and shooting numbers have flattened out—sensible candidate to bank funds from.",
                ),
            )
    elif primary == "hot_finishing":
        if secondary == "tough_run":
            headline = "Recent goals have outpaced the chances created, and tougher defences are up next."
        else:
            headline = _pick_variant(
                pid,
                (
                    "Clinical finishing has masked modest chances—hard to count on that hot streak continuing.",
                    "Goals have come well ahead of underlying chances, making him a classic sell-high candidate.",
                    "Overperforming his recent look-ins—worth cashing in before returns cool back down.",
                ),
            )
    elif primary == "tough_run":
        if secondary == "cooling_threat":
            headline = "Form has dipped heading into a brutal stretch of games—good moment to pivot."
        else:
            headline = _pick_variant(
                pid,
                (
                    "A demanding fixture run caps his short-term ceiling—easy spot to rotate funds.",
                    "Facing much stiffer opposition ahead, so other picks offer a smoother path to points.",
                    "The schedule swings sharply against him from here—sensible time to hop off the ride.",
                ),
            )
    else:
        headline = _pick_variant(
            pid,
            (
                "Short-term outlook trails similar-priced rivals—solid candidate to upgrade this week.",
                "Quiet upside over the next few weeks leaves better value sitting elsewhere in this bracket.",
                "Momentum has stalled compared with peers, making this a practical spot to cash out.",
            ),
        )
    return round(score, 3), headline


def _score_rise(m: Dict[str, Any]) -> Tuple[float, str]:
    """Score reliable, rising assets backed by underlying metrics and fixtures."""
    pos = m["position"]
    pid = _safe_int(m["fpl_player_id"])
    val_ratio = m["projected_xpts_next5"] / max(4.0, m["price_m"])

    trend_boost = _clamp(m["xgi_trend_delta"] * 5.2, -0.8, 3.2) if pos != "GK" else 0.0
    defcon_boost = (m["shrunk_defcon_hit_rate"] * 2.8) if pos in ("DEF", "MID") else 0.0
    # Balanced GK boost so top keepers appear alongside outfield attackers in On the Rise
    gk_boost = (
        1.15
        + _clamp((m["saves_p90"] - 2.0) * 0.65, 0.0, 1.1)
        + _clamp((m["avg_cs_prob"] - 0.22) * 5.0, 0.0, 1.0)
    ) if pos == "GK" else 0.0
    fix_boost = (m["fixture_ease_score"] - 50.0) / 14.0
    xpts_component = m["projected_xpts_next5"] * 0.21
    mins_stability = _clamp((m["rolling_minutes_avg"] - 55.0) / 35.0, 0.0, 1.2)
    bps_component = _clamp((m["rolling_bps_avg"] - 14.0) / 14.0, 0.0, 1.2)
    val_bonus = _clamp((val_ratio - 3.0) * 0.65, 0.0, 1.4)

    # Penalize unsustainable hot-streak overperformance slightly
    overperf_pen = max(0.0, (m["goals_minus_xg"] - 2.0) * 0.45) if pos != "GK" else 0.0

    score = xpts_component + trend_boost + defcon_boost + gk_boost + fix_boost + mins_stability + bps_component + val_bonus - overperf_pen
    fx_tone = _fixture_tone(m)
    nailed = m["rolling_minutes_avg"] >= 80.0

    if pos == "GK":
        if m["avg_cs_prob"] >= 0.32:
            rationale = _pick_variant(
                pid,
                (
                    f"Commanding clean-sheet odds behind a steady defence with {fx_tone}.",
                    f"Safe weekly starter with strong shutout potential entering {fx_tone}.",
                    f"One of the sturdiest defensive platforms around as his team faces {fx_tone}.",
                ),
            )
        else:
            rationale = _pick_variant(
                pid,
                (
                    f"Busy shot-stopper racking up reliable save points with {fx_tone}.",
                    f"Locked-in number one blending save volume with clean-sheet upside into {fx_tone}.",
                    f"Consistent glovework keeps his floor high heading into {fx_tone}.",
                ),
            )
    elif pos == "DEF":
        if m["rolling_defcon_hit_rate"] >= 0.55:
            rationale = _pick_variant(
                pid,
                (
                    f"Regularly earns the defensive bonus and plays near-full games into {fx_tone}.",
                    f"A rock-solid floor thanks to frequent defensive bonus returns and nailed minutes.",
                    f"Stacks defensive actions week after week, adding clean-sheet upside for {fx_tone}.",
                ),
            )
        elif m["xgi_trend_delta"] >= 0.06:
            rationale = _pick_variant(
                pid,
                (
                    f"Getting forward with real threat lately while facing {fx_tone}.",
                    f"Lively attacking outlet from the back paired with clean-sheet promise ahead.",
                ),
            )
        else:
            rationale = _pick_variant(
                pid,
                (
                    f"Trusted starter backed by strong shutout chances heading into {fx_tone}.",
                    f"Steady minutes and defensive solidity make him a sharp buy for {fx_tone}.",
                    f"Well-placed for clean sheets and bonus points across {fx_tone}.",
                ),
            )
    else:
        if m["xgi_trend_delta"] >= 0.08:
            rationale = _pick_variant(
                pid,
                (
                    f"Strong recent goal threat with {'nailed minutes' if nailed else 'growing involvement'} heading into {fx_tone}.",
                    f"Attacking form is surging right on cue for {fx_tone}.",
                    f"Seeing plenty of quality chances lately and looks primed to haul across {fx_tone}.",
                ),
            )
        elif pos == "MID" and m["rolling_defcon_hit_rate"] >= 0.35:
            rationale = _pick_variant(
                pid,
                (
                    f"Blends steady defensive bonus points with lively attacking upside into {fx_tone}.",
                    f"Safe weekly floor from relentless off-ball work plus genuine goal threat ahead.",
                ),
            )
        else:
            rationale = _pick_variant(
                pid,
                (
                    f"Consistent threat with {'locked-in starts' if nailed else 'solid minutes'} entering {fx_tone}.",
                    f"Reliable route to attacking returns with {fx_tone} right around the corner.",
                    f"Steady recent form and a strong outlook make him a smart buy into {fx_tone}.",
                ),
            )
    return round(score, 3), rationale


def _classify_long_shot_risk(m: Dict[str, Any]) -> Tuple[Optional[str], str]:
    """Assign an explicit Risk Tag and plain-English gamble description for Long Shots."""
    if m["status"] == "d" or (m["chance_of_playing_next_round"] is not None and m["chance_of_playing_next_round"] in (50, 75)):
        return "Injury Return", "he is still nursing a knock and not guaranteed to start"
    if m["recent_missed_gap"] and m["season_minutes"] >= 300:
        return "Injury Return", "he recently missed time and still has to prove full match fitness"
    if m["season_minutes"] < 450 or m["season_apps"] < 5:
        return "Small Sample", "it is still a tiny sample of minutes this season"
    if 20.0 <= m["rolling_minutes_avg"] < 68.0 or m["rolling_starts_5"] < 4:
        return "Rotation Risk", "starts have been inconsistent so minutes remain a gamble"
    if m["avg_opp_xg"] >= 1.38 or m["team_tla"] in ("COV", "HUL", "IPS", "SUN", "LEE"):
        return "Volatile Side", "his team blows hot and cold defensively"
    if m["rolling_minutes_avg"] < 82.0:
        return "Rotation Risk", "his place in the eleven is not completely locked down yet"
    return "Variance Punt", "he is a low-owned differential banking on form clicking"


def _score_long_shot(m: Dict[str, Any]) -> Tuple[float, str, str]:
    """Score differentials (<=8.0% owned) with a genuine upside trigger and explicit Risk Tag."""
    pos = m["position"]
    pid = _safe_int(m["fpl_player_id"])
    risk_tag, risk_phrase = _classify_long_shot_risk(m)
    assert risk_tag is not None

    # Genuine upside triggers
    per90_upside = _clamp(m["rolling_xgi_p90"] * 3.8 + m["baseline_xgi_p90"] * 2.2, 0.0, 5.5) if pos != "GK" else _clamp(m["saves_p90"] * 0.9, 0.0, 4.0)
    defcon_upside = (m["shrunk_defcon_hit_rate"] * 3.0) if pos in ("DEF", "MID") else 0.0
    fix_swing = _clamp((m["fixture_ease_score"] - 45.0) / 10.0, -0.5, 3.5)
    xpts_upside = m["projected_xpts_next5"] * 0.14
    ownership_bonus = _clamp((LONG_SHOT_MAX_OWNERSHIP - m["selected_by_percent"]) / 8.0, 0.0, 0.8)

    score = per90_upside + defcon_upside + fix_swing + xpts_upside + ownership_bonus
    fx_tone = _fixture_tone(m)

    if pos != "GK" and max(m["rolling_xgi_p90"], m["baseline_xgi_p90"]) >= 0.35:
        upside = _pick_variant(
            pid,
            (
                f"Real attacking spark heading into {fx_tone}",
                f"High goal-threat ceiling despite {fx_tone}"
                if m["fixture_ease_score"] < 48.0
                else f"High goal-threat ceiling lined up for {fx_tone}",
            ),
        )
    elif pos in ("DEF", "MID") and m["rolling_defcon_hit_rate"] >= 0.35:
        upside = _pick_variant(
            pid,
            (
                "Quietly stacks defensive bonus returns each week",
                f"Reliable defensive-work floor going into {fx_tone}",
            ),
        )
    elif pos == "GK":
        upside = f"Plenty of shot-stopping appeal into {fx_tone}"
    else:
        upside = _pick_variant(
            pid,
            (
                f"Intriguing differential facing {fx_tone}",
                f"Differential with a chance to surprise despite {fx_tone}"
                if m["fixture_ease_score"] < 48.0
                else f"Differential runway to surprise rivals over {fx_tone}",
            ),
        )

    rationale = f"{upside}—just know {risk_phrase}."
    return round(score, 3), risk_tag, rationale


def _select_balanced_top_n(
    candidates: List[Tuple[float, Dict[str, Any], str, Optional[str]]],
    limit: int,
    *,
    already_used: set[int],
) -> List[Tuple[float, Dict[str, Any], str, Optional[str]]]:
    """Select top candidates with gentle positional diversity (avoid 6 of the same position)."""
    sorted_cands = [c for c in sorted(candidates, key=lambda x: x[0], reverse=True) if c[1]["fpl_player_id"] not in already_used]
    chosen: List[Tuple[float, Dict[str, Any], str, Optional[str]]] = []
    pos_counts: Dict[str, int] = defaultdict(int)
    max_per_pos = max(3, (limit // 2) + 1)

    for c in sorted_cands:
        if len(chosen) >= limit:
            break
        pos = c[1]["position"]
        if pos_counts[pos] >= max_per_pos:
            continue
        chosen.append(c)
        pos_counts[pos] += 1

    # Backfill if positional cap left room
    if len(chosen) < limit:
        chosen_ids = {c[1]["fpl_player_id"] for c in chosen}
        for c in sorted_cands:
            if len(chosen) >= limit:
                break
            if c[1]["fpl_player_id"] not in chosen_ids:
                chosen.append(c)
                chosen_ids.add(c[1]["fpl_player_id"])

    return chosen


def generate_recommendations(
    snapshots: Sequence[Dict[str, Any]],
    gw_logs: Sequence[Dict[str, Any]],
    predictions: Sequence[Dict[str, Any]],
    teams: Sequence[Dict[str, Any]],
    *,
    season: str = "2026/2027",
    as_of_gw: Optional[int] = None,
) -> List[Dict[str, Any]]:
    if not snapshots:
        raise ValueError("Cannot generate recommendations from empty snapshots.")
    if not predictions:
        raise ValueError("Cannot generate recommendations from empty match_predictions_v2.")

    resolved_gw = as_of_gw or max(_safe_int(s.get("as_of_gw"), 1) for s in snapshots)
    team_meta = {int(t["id"]): t for t in teams}
    upcoming_by_team, avg_lambda = build_team_upcoming_fixtures(predictions, team_meta, resolved_gw)

    logs_by_player: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for row in gw_logs:
        logs_by_player[_safe_int(row["fpl_player_id"])].append(row)

    metrics_list: List[Dict[str, Any]] = []
    for s in snapshots:
        pid = _safe_int(s["fpl_player_id"])
        tid = _safe_int(s["team_id"])
        upcoming_raw = upcoming_by_team.get(tid, [])
        if not upcoming_raw:
            continue
        metrics_list.append(compute_player_metrics(s, logs_by_player.get(pid, []), upcoming_raw, avg_lambda, resolved_gw))

    generated_at = utc_now_iso()
    used_ids: set[int] = set()
    output_rows: List[Dict[str, Any]] = []

    def _emit(
        category: str,
        tier: str,
        picked: List[Tuple[float, Dict[str, Any], str, Optional[str]]],
    ) -> None:
        for rank, (score, m, rationale, risk_tag) in enumerate(picked, start=1):
            pid = m["fpl_player_id"]
            used_ids.add(pid)
            output_rows.append(
                {
                    "id": f"{season}_{category}_{pid}",
                    "season": season,
                    "as_of_gw": resolved_gw,
                    "fpl_player_id": pid,
                    "web_name": m["web_name"],
                    "full_name": m["full_name"],
                    "team_id": m["team_id"],
                    "team_tla": m["team_tla"],
                    "team_name": m["team_name"],
                    "element_type": m["element_type"],
                    "position": m["position"],
                    "price_m": m["price_m"],
                    "price_tier": tier,
                    "selected_by_percent": m["selected_by_percent"],
                    "status": m["status"],
                    "chance_of_playing_next_round": m["chance_of_playing_next_round"],
                    "news": m["news"],
                    "category": category,
                    "rank_in_bucket": rank,
                    "composite_score": round(score, 3),
                    "projected_xpts_next5": m["projected_xpts_next5"],
                    "rolling_xgi_p90": m["rolling_xgi_p90"],
                    "baseline_xgi_p90": m["baseline_xgi_p90"],
                    "xgi_trend_delta": m["xgi_trend_delta"],
                    "rolling_minutes_avg": m["rolling_minutes_avg"],
                    "rolling_starts_5": m["rolling_starts_5"],
                    "rolling_defcon_hit_rate": m["rolling_defcon_hit_rate"],
                    "rolling_bps_avg": m["rolling_bps_avg"],
                    "goals_minus_xg": m["goals_minus_xg"],
                    "fixture_ease_score": m["fixture_ease_score"],
                    "upcoming_fixtures_json": m["upcoming_fixtures_json"],
                    "risk_tag": risk_tag if category == "long_shot" else None,
                    "rationale": rationale,
                    "model_version": MODEL_VERSION,
                    "generated_at": generated_at,
                }
            )

    # 1. IN DECLINE (Strict ownership floor: selected_by_percent > 8.0)
    for tier in PRICE_TIERS:
        cands: List[Tuple[float, Dict[str, Any], str, Optional[str]]] = []
        for m in metrics_list:
            if m["price_tier"] != tier:
                continue
            if m["selected_by_percent"] <= MIN_OWNERSHIP_DECLINE:
                continue
            if m["season_minutes"] < 90:
                continue
            score, rationale = _score_decline(m)
            # Include any widely-owned player with a decline signal (or backfill weakest in tier to hit MIN_PER_TIER)
            cands.append((score, m, rationale, None))
        positive = [c for c in cands if c[0] >= 0.8]
        pool = positive if len(positive) >= MIN_PER_TIER else cands
        picked = _select_balanced_top_n(pool, TARGET_PER_TIER, already_used=used_ids)
        _emit("decline", tier, picked)

    # 2. ON THE RISE (Reliable availability & minutes, not in decline)
    for tier in PRICE_TIERS:
        cands = []
        for m in metrics_list:
            if m["price_tier"] != tier or m["fpl_player_id"] in used_ids:
                continue
            available = m["status"] == "a" or (m["chance_of_playing_next_round"] is not None and m["chance_of_playing_next_round"] >= 75)
            if not available:
                continue
            if m["rolling_minutes_avg"] < 55.0 and m["rolling_starts_5"] < 3:
                continue
            if m["season_minutes"] < 270:
                continue
            score, rationale = _score_rise(m)
            cands.append((score, m, rationale, None))
        picked = _select_balanced_top_n(cands, TARGET_PER_TIER, already_used=used_ids)
        _emit("rise", tier, picked)

    # 3. LONG SHOTS (Strict differential ceiling: selected_by_percent <= 8.0 + Risk Tag)
    for tier in PRICE_TIERS:
        cands = []
        for m in metrics_list:
            if m["price_tier"] != tier or m["fpl_player_id"] in used_ids:
                continue
            if m["selected_by_percent"] > LONG_SHOT_MAX_OWNERSHIP:
                continue
            if m["status"] in ("i", "s", "n"):
                continue
            if m["season_minutes"] < 90 or m["r5_mins"] < 25:
                continue
            # Require genuine upside trigger (above-average xPts, xGI/90, DefCon, or fixture run)
            has_upside = (
                m["rolling_xgi_p90"] >= 0.28
                or m["baseline_xgi_p90"] >= 0.28
                or m["rolling_defcon_hit_rate"] >= 0.25
                or m["fixture_ease_score"] >= 58.0
                or m["projected_xpts_next5"] >= 16.0
            )
            if not has_upside:
                continue
            score, risk_tag, rationale = _score_long_shot(m)
            cands.append((score, m, rationale, risk_tag))
        picked = _select_balanced_top_n(cands, TARGET_PER_TIER, already_used=used_ids)
        _emit("long_shot", tier, picked)

    validate_recommendations(output_rows)
    return output_rows


def validate_recommendations(rows: Sequence[Dict[str, Any]]) -> None:
    """Hard integrity assertions enforcing every product & statistical rule."""
    if not rows:
        raise ValueError("No recommendation rows generated.")

    seen_players: set[int] = set()
    bucket_counts: Dict[Tuple[str, str], int] = defaultdict(int)
    numeric_fields = (
        "price_m",
        "selected_by_percent",
        "composite_score",
        "projected_xpts_next5",
        "rolling_xgi_p90",
        "baseline_xgi_p90",
        "xgi_trend_delta",
        "rolling_minutes_avg",
        "rolling_defcon_hit_rate",
        "rolling_bps_avg",
        "goals_minus_xg",
        "fixture_ease_score",
    )

    for r in rows:
        pid = int(r["fpl_player_id"])
        if pid in seen_players:
            raise ValueError(f"Duplicate player_id={pid} ({r['web_name']}) across recommendations!")
        seen_players.add(pid)

        cat = r["category"]
        tier = r["price_tier"]
        pos = r["position"]
        own = float(r["selected_by_percent"])
        price = float(r["price_m"])

        if cat not in CATEGORIES:
            raise ValueError(f"Invalid category={cat} for {r['web_name']}")
        if tier not in PRICE_TIERS:
            raise ValueError(f"Invalid price_tier={tier} for {r['web_name']}")
        if classify_price_tier(pos, price) != tier:
            raise ValueError(f"Price tier mismatch for {r['web_name']} ({pos} £{price}m -> {tier})")
        if cat == "decline" and own <= MIN_OWNERSHIP_DECLINE:
            raise ValueError(f"In Decline ownership violation: {r['web_name']} has {own}% <= 8.0%")
        if cat == "long_shot":
            if own > LONG_SHOT_MAX_OWNERSHIP:
                raise ValueError(f"Long Shot ownership violation: {r['web_name']} has {own}% > 8.0%")
            if not (r.get("risk_tag") or "").strip():
                raise ValueError(f"Long Shot missing risk_tag: {r['web_name']}")
        if not (r.get("rationale") or "").strip():
            raise ValueError(f"Missing rationale for {r['web_name']}")
        rat_lower = str(r["rationale"]).lower()
        forbidden_substrings = (
            "dixon-coles",
            "vs baseline",
            "avg cs",
            "saves/90",
            "min/gw",
            "(+",
            "(-",
        )
        for token in forbidden_substrings:
            if token in rat_lower:
                raise ValueError(
                    f"Jargon token '{token}' found in rationale for {r['web_name']}: {r['rationale']}"
                )
        forbidden_patterns = (
            r"\bxgi\b",
            r"\bxpts\b",
            r"\bxg\b",
            r"\bxga\b",
            r"\bdefcon\b",
            r"\bcbit\b",
            r"\bcbirt\b",
            r"\bbps\b",
        )
        for pat in forbidden_patterns:
            if re.search(pat, rat_lower):
                raise ValueError(
                    f"Jargon pattern '{pat}' found in rationale for {r['web_name']}: {r['rationale']}"
                )

        for field in numeric_fields:
            v = r.get(field)
            if v is None or not math.isfinite(float(v)):
                raise ValueError(f"Non-finite or null {field}={v} for {r['web_name']}")

        bucket_counts[(cat, tier)] += 1

    for cat in CATEGORIES:
        for tier in PRICE_TIERS:
            cnt = bucket_counts[(cat, tier)]
            if cnt < MIN_PER_TIER:
                raise ValueError(f"Bucket ({cat}, {tier}) underpopulated: {cnt} < {MIN_PER_TIER}")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Compute SplitPitch FPL Recommendations (Spec 016).")
    parser.add_argument("--season", default="2026/2027", help="Season label (default: 2026/2027)")
    parser.add_argument("--input-json", default="", help="Optional telemetry JSON from ingest_fpl_player_telemetry.py --dry-run")
    parser.add_argument("--output-json", default="", help="Optional output JSON path for inspection")
    parser.add_argument("--dry-run", action="store_true", help="Compute and validate without writing to Supabase")
    args = parser.parse_args(argv)

    if args.input_json:
        payload = json.loads(Path(args.input_json).read_text(encoding="utf-8"))
        snapshots = payload["snapshots"]
        gw_logs = payload["gw_logs"]
        as_of_gw = int(payload["as_of_gw"])
        print(f"[FPL-Rec] Loaded {len(snapshots)} snapshots & {len(gw_logs)} GW logs from {args.input_json} (GW{as_of_gw}).")
    else:
        print(f"[FPL-Rec] Loading player telemetry from public Supabase tables (season={args.season})...")
        snapshots = fetch_supabase_table(
            "fpl_player_snapshots",
            f"select=*&season=eq.{args.season.replace('/', '%2F')}&limit=1000",
            schema="public",
            fetch_all=True,
        )
        gw_logs = fetch_supabase_table(
            "fpl_player_gw_logs",
            f"select=*&season=eq.{args.season.replace('/', '%2F')}&order=gw.asc,fpl_fixture_id.asc",
            schema="public",
            fetch_all=True,
        )
        as_of_gw = max((_safe_int(s.get("as_of_gw"), 1) for s in snapshots), default=1)

    teams = fetch_supabase_teams()
    predictions = fetch_supabase_table(
        "match_predictions_v2",
        (
            "select=match_id,matchday,utc_date,status,home_team_id,away_team_id,"
            "lambda_home,lambda_away,rho_param"
            f"&season=eq.{args.season.replace('/', '%2F')}&order=matchday.asc&limit=1000"
        ),
        schema="public",
    )

    recs = generate_recommendations(
        snapshots,
        gw_logs,
        predictions,
        teams,
        season=args.season,
        as_of_gw=as_of_gw,
    )

    # Print concise sanity summary
    print(f"[FPL-Rec] Generated {len(recs)} validated recommendations (model={MODEL_VERSION}, as_of_gw={as_of_gw}).")
    print(f"[FPL-Rec] Price tier bands (£m): {PRICE_TIER_BANDS}")
    for cat in CATEGORIES:
        cat_rows = [r for r in recs if r["category"] == cat]
        tier_dist = {t: sum(1 for r in cat_rows if r["price_tier"] == t) for t in PRICE_TIERS}
        pos_dist = {p: sum(1 for r in cat_rows if r["position"] == p) for p in ("GK", "DEF", "MID", "FWD")}
        print(f"  - {cat:9s}: total={len(cat_rows):2d} | tiers={tier_dist} | pos={pos_dist}")
        for sample in cat_rows[:3]:
            tag = f" [{sample['risk_tag']}]" if sample.get("risk_tag") else ""
            print(
                f"      * {sample['web_name']} ({sample['team_tla']} {sample['position']}, "
                f"£{sample['price_m']:.1f}m [{sample['price_tier']}], {sample['selected_by_percent']:.1f}%, "
                f"xPts5={sample['projected_xpts_next5']:.1f}){tag} — {sample['rationale']}"
            )

    if args.output_json:
        out_path = Path(args.output_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(
                {
                    "season": args.season,
                    "as_of_gw": as_of_gw,
                    "model_version": MODEL_VERSION,
                    "price_tier_bands": {k: list(v) for k, v in PRICE_TIER_BANDS.items()},
                    "count": len(recs),
                    "recommendations": recs,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
        print(f"[FPL-Rec] Wrote recommendations JSON to {out_path}")

    if args.dry_run:
        print("[FPL-Rec] --dry-run enabled: skipping all Supabase writes.")
        return 0

    for schema in ("public", "dev"):
        if not table_exists_in_supabase("fpl_recommendations", schema=schema):
            raise RuntimeError(
                f"Table {schema}.fpl_recommendations does not exist in Supabase. "
                "Apply supabase/migrations/20261221120000_spec016_fpl_recommendations.sql first."
            )
        delete_supabase_rows("fpl_recommendations", {"season": args.season}, schema=schema)
        written = upsert_supabase_rows("fpl_recommendations", recs, on_conflict="id", chunk_size=200, schema=schema)
        print(f"[FPL-Rec] Schema={schema}: replaced season rows with {written} recommendations.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
