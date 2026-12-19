"""Rewrite of Tactical Profile Calculator V2 (Spec 010 Free Data Contract).

Computes all 5 contract-verified 0-100 pillars, defensive clash counterparts,
honest-denominator per-90 rates, recency-weighted form, real-variance floor /
ceiling / chaos index, and Dixon-Coles latent ratings strictly from
`public.match_raw_stats` (+ `public.teams` for `is_promoted`).

Zero Understat, zero API-Football, zero dropped metrics, zero synthetic
fallbacks, and strictly zero `match_market_odds` reads.

Usage:
    python scripts/compute_tactical_profiles_v2.py --dry-run
    python scripts/compute_tactical_profiles_v2.py --season 2026/2027
"""

from __future__ import annotations

import argparse
import logging
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import pandas as pd
import requests

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from dixon_coles_v2 import (
    MODEL_VERSION,
    ModelConfig,
    build_match_observations_from_raw_stats,
    fit_dixon_coles,
)
from free_data_common import (
    _supabase_headers,
    fetch_supabase_teams,
    fetch_with_retry,
    get_supabase_config,
    upsert_supabase_rows,
    utc_now_iso,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("compute_tactical_profiles_v2")

DEFAULT_SEASON = "2026/2027"
SHRINKAGE_K = 6.0
FORM_WINDOW = 8
FORM_DECAY = 0.85
FORM_PRIOR_K = 3.0


def _scale_0_100(values: Dict[int, Optional[float]]) -> Dict[int, Optional[float]]:
    """Min-max scale non-null values across clubs onto [0, 100]; preserve None honestly."""
    valid = [float(v) for v in values.values() if v is not None and math.isfinite(float(v))]
    if not valid:
        return {k: None for k in values}
    lo = min(valid)
    hi = max(valid)
    out: Dict[int, Optional[float]] = {}
    for k, v in values.items():
        if v is None or not math.isfinite(float(v)):
            out[k] = None
        elif hi == lo:
            out[k] = 50.0
        else:
            out[k] = round(max(0.0, min(100.0, (float(v) - lo) / (hi - lo) * 100.0)), 4)
    return out


def _shrink(val: Optional[float], m: int, prior: float = 50.0, k: float = SHRINKAGE_K) -> float:
    if val is None or not math.isfinite(val):
        return round(prior, 2)
    w = float(m) / (float(m) + k)
    return round(max(0.0, min(100.0, w * val + (1.0 - w) * prior)), 2)


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def _map_linear(val: float, in_lo: float, in_hi: float, out_lo: float, out_hi: float) -> float:
    if in_hi == in_lo:
        return (out_lo + out_hi) / 2.0
    ratio = (val - in_lo) / (in_hi - in_lo)
    return _clamp(out_lo + ratio * (out_hi - out_lo), min(out_lo, out_hi), max(out_lo, out_hi))


def fetch_match_raw_stats(season: str = DEFAULT_SEASON) -> List[Dict[str, Any]]:
    """Fetch all PL match_raw_stats rows for `season` from Supabase."""
    url, key = get_supabase_config()
    params = (
        "select=id,fixture_id,season,competition_code,match_date,team_id,opponent_team_id,"
        "team_name,opponent_name,is_home,goals,expected_goals,expected_goals_conceded,"
        "goalkeeper_saves,shots_total,shots_on_target,corners,fouls,yellow_cards,red_cards,"
        "xg_source,stats_source"
        f"&competition_code=eq.PL&season=eq.{requests.utils.quote(season, safe='')}"
        "&order=match_date.asc,fixture_id.asc&limit=2000"
    )
    resp = fetch_with_retry(f"{url}/rest/v1/match_raw_stats?{params}", headers=_supabase_headers(key))
    rows = resp.json()
    for r in rows:
        for src_col in ("xg_source", "stats_source"):
            src_val = r.get(src_col)
            if src_val and "synthetic" in str(src_val).lower():
                raise ValueError(f"Synthetic provenance detected in match_raw_stats id={r.get('id')} ({src_col}={src_val})")
    return rows


def _assign_archetype(profile: Dict[str, Any]) -> str:
    """Deterministic honest archetype tag from verified free-contract pillars."""
    threat = float(profile["idx_attacking_threat"])
    finish = float(profile["idx_finishing_accuracy"])
    territory = float(profile["idx_territorial_pressure"])
    defense = float(profile["idx_defensive_solidity"])
    chaos = float(profile["chaos_index"])

    if chaos >= 72.0 and (threat >= 55.0 or defense < 45.0):
        return "High-Variance"
    if defense >= 68.0 and threat < 58.0:
        return "Low-Block Wall"
    if territory >= 68.0 and threat >= 62.0:
        return "High-Volume Pressure"
    if finish >= 66.0 and threat >= 55.0:
        return "Clinical Attack"
    if defense >= 65.0 and threat >= 65.0:
        return "All-Round Contender"
    if threat >= 65.0:
        return "Chance Creators"
    return "Balanced"


def compute_profiles_from_rows(
    raw_rows: Sequence[Dict[str, Any]],
    teams: Sequence[Dict[str, Any]],
    *,
    season: str = DEFAULT_SEASON,
    as_of: Optional[datetime] = None,
    dc_config: Optional[ModelConfig] = None,
) -> List[Dict[str, Any]]:
    """Pure computation of Spec 010 V2 tactical profiles from match_raw_stats rows."""
    if not raw_rows:
        raise ValueError(f"No match_raw_stats rows found for season {season}.")

    team_meta: Dict[int, Dict[str, Any]] = {int(t["id"]): t for t in teams}

    # Index rows by (fixture_id, team_id) to attach opponent stats honestly
    by_fixture_team: Dict[Tuple[int, int], Dict[str, Any]] = {
        (int(r["fixture_id"]), int(r["team_id"])): r for r in raw_rows
    }

    by_team: Dict[int, List[Dict[str, Any]]] = {}
    for r in raw_rows:
        tid = int(r["team_id"])
        by_team.setdefault(tid, []).append(r)

    team_ids = sorted(by_team.keys())
    for tid in team_ids:
        by_team[tid].sort(key=lambda x: (str(x["match_date"]), int(x["fixture_id"])))

    promoted_ids = {tid for tid in team_ids if bool(team_meta.get(tid, {}).get("is_promoted", False))}

    # Fit Dixon-Coles latent attack/defense parameters strictly on available finished rows
    obs = build_match_observations_from_raw_stats(raw_rows)
    fit_target_date = as_of or (
        max((m.match_date for m in obs), default=datetime.now(timezone.utc))
    )
    # Include the latest completed match strictly by advancing target_date by 1 second
    # when computing current-season team profile snapshots.
    if as_of is None and obs:
        fit_target_date = datetime.fromtimestamp(fit_target_date.timestamp() + 1.0, tz=timezone.utc)

    dc_fit = fit_dixon_coles(
        obs,
        fit_target_date,
        team_ids=team_ids,
        promoted_ids=promoted_ids,
        cfg=dc_config or ModelConfig(),
    )

    # First pass: compute raw verified per-90 rates with HONEST denominators
    raw_metrics: Dict[int, Dict[str, Any]] = {}
    counts: Dict[int, Dict[str, int]] = {}
    dominance_series: Dict[int, List[float]] = {}
    event_volume_series: Dict[int, List[float]] = {}
    disc_vol_series: Dict[int, float] = {}
    form_scores: Dict[int, float] = {}

    for tid in team_ids:
        rows = by_team[tid]
        m_total = len(rows)

        xg_rows = [
            r for r in rows
            if r.get("xg_source") is not None
            and r.get("expected_goals") is not None
            and r.get("expected_goals_conceded") is not None
        ]
        csv_rows = [
            r for r in rows
            if r.get("stats_source") is not None
            and r.get("shots_total") is not None
            and r.get("shots_on_target") is not None
            and r.get("corners") is not None
            and r.get("fouls") is not None
        ]

        m_xg = len(xg_rows)
        m_csv = len(csv_rows)
        counts[tid] = {"total": m_total, "xg": m_xg, "csv": m_csv}

        # Goals for / against across all finished rows
        goals_for_list: List[float] = []
        goals_ag_list: List[float] = []
        for r in rows:
            opp = by_fixture_team.get((int(r["fixture_id"]), int(r["opponent_team_id"])))
            gf = float(r["goals"])
            ga = float(opp["goals"]) if opp and opp.get("goals") is not None else 0.0
            goals_for_list.append(gf)
            goals_ag_list.append(ga)

        goals_p90 = sum(goals_for_list) / m_total if m_total > 0 else None
        ga_p90 = sum(goals_ag_list) / m_total if m_total > 0 else None

        # FPL-owned per-90 rates (denominator = xg_matches_played)
        xg_p90 = (sum(float(r["expected_goals"]) for r in xg_rows) / m_xg) if m_xg > 0 else None
        xga_p90 = (sum(float(r["expected_goals_conceded"]) for r in xg_rows) / m_xg) if m_xg > 0 else None
        saves_sum = sum(float(r["goalkeeper_saves"] or 0) for r in xg_rows)
        ga_xg_sum = sum(
            float(by_fixture_team[(int(r["fixture_id"]), int(r["opponent_team_id"]))]["goals"])
            for r in xg_rows
            if (int(r["fixture_id"]), int(r["opponent_team_id"])) in by_fixture_team
        )
        saves_p90 = (saves_sum / m_xg) if m_xg > 0 else None
        save_rate = (saves_sum / (saves_sum + ga_xg_sum)) if (saves_sum + ga_xg_sum) > 0 else None

        yellow_rows = [r for r in rows if r.get("yellow_cards") is not None]
        red_rows = [r for r in rows if r.get("red_cards") is not None]
        yellows_p90 = (sum(float(r["yellow_cards"]) for r in yellow_rows) / len(yellow_rows)) if yellow_rows else None
        reds_p90 = (sum(float(r["red_cards"]) for r in red_rows) / len(red_rows)) if red_rows else None

        # CSV-owned per-90 rates (denominator = csv_matches_played — NEVER total matches!)
        shots_p90: Optional[float] = None
        sot_p90: Optional[float] = None
        corners_p90: Optional[float] = None
        fouls_p90: Optional[float] = None
        sot_rate: Optional[float] = None
        goal_per_sot: Optional[float] = None
        finishing_over_xg: Optional[float] = None
        opp_shots_p90: Optional[float] = None
        opp_sot_p90: Optional[float] = None
        opp_corners_p90: Optional[float] = None

        if m_csv > 0:
            shots_sum = sum(float(r["shots_total"]) for r in csv_rows)
            sot_sum = sum(float(r["shots_on_target"]) for r in csv_rows)
            corners_sum = sum(float(r["corners"]) for r in csv_rows)
            fouls_sum = sum(float(r["fouls"]) for r in csv_rows)
            csv_goals_sum = sum(float(r["goals"]) for r in csv_rows)

            shots_p90 = shots_sum / m_csv
            sot_p90 = sot_sum / m_csv
            corners_p90 = corners_sum / m_csv
            fouls_p90 = fouls_sum / m_csv
            sot_rate = (sot_sum / shots_sum) if shots_sum > 0 else 0.0
            goal_per_sot = (csv_goals_sum / sot_sum) if sot_sum > 0 else 0.0

            csv_xg_rows = [r for r in csv_rows if r.get("expected_goals") is not None]
            if csv_xg_rows:
                finishing_over_xg = sum(float(r["goals"]) - float(r["expected_goals"]) for r in csv_xg_rows) / len(csv_xg_rows)

            # Opponent CSV stats (only over matches where opponent also has non-null CSV stats)
            opp_csv_pairs = []
            for r in csv_rows:
                opp = by_fixture_team.get((int(r["fixture_id"]), int(r["opponent_team_id"])))
                if (
                    opp
                    and opp.get("stats_source") is not None
                    and opp.get("shots_total") is not None
                    and opp.get("shots_on_target") is not None
                    and opp.get("corners") is not None
                ):
                    opp_csv_pairs.append(opp)
            if opp_csv_pairs:
                m_opp = len(opp_csv_pairs)
                opp_shots_p90 = sum(float(o["shots_total"]) for o in opp_csv_pairs) / m_opp
                opp_sot_p90 = sum(float(o["shots_on_target"]) for o in opp_csv_pairs) / m_opp
                opp_corners_p90 = sum(float(o["corners"]) for o in opp_csv_pairs) / m_opp

        # Real-variance per-match dominance & event volume (Spec 010 Sec 1B)
        d_list: List[float] = []
        e_list: List[float] = []
        match_perf_scores: List[float] = []
        for r in rows:
            opp = by_fixture_team.get((int(r["fixture_id"]), int(r["opponent_team_id"])))
            gf = float(r["goals"])
            ga = float(opp["goals"]) if opp and opp.get("goals") is not None else 0.0
            gd = gf - ga
            pts = 100.0 if gf > ga else (50.0 if gf == ga else 0.0)

            xg = float(r["expected_goals"]) if r.get("expected_goals") is not None else None
            xga = float(r["expected_goals_conceded"]) if r.get("expected_goals_conceded") is not None else None

            if xg is not None and xga is not None:
                xgd = xg - xga
                d_i = 0.65 * xgd + 0.35 * gd
                e_i = xg + xga + gf + ga
                xg_score = _map_linear(xgd, -2.5, 2.5, 0.0, 100.0)
                s_i = 0.45 * pts + 0.55 * xg_score
            else:
                # Never fabricate xG: use pure goals difference only when xG row is still pending
                d_i = gd
                e_i = 2.0 * (gf + ga)
                s_i = pts

            d_list.append(d_i)
            e_list.append(e_i)
            match_perf_scores.append(s_i)

        dominance_series[tid] = d_list
        event_volume_series[tid] = e_list

        # Disciplinary volatility: mean(yellow + 3*red) + 0.15 * fouls_p90 (when CSV non-null)
        card_rows = [r for r in rows if r.get("yellow_cards") is not None and r.get("red_cards") is not None]
        card_mean = (
            sum(float(r["yellow_cards"]) + 3.0 * float(r["red_cards"]) for r in card_rows) / len(card_rows)
            if card_rows
            else 0.0
        )
        disc_vol_series[tid] = card_mean + (0.15 * fouls_p90 if fouls_p90 is not None else 0.0)

        # Recency-weighted Form (last 8 matches, lambda = 0.85, prior k = 3 toward 50.0)
        recent = match_perf_scores[-FORM_WINDOW:]
        k = len(recent)
        if k > 0:
            ws = [FORM_DECAY ** (k - 1 - idx) for idx in range(k)]
            w_bar = sum(w * s for w, s in zip(ws, recent)) / sum(ws)
            form_scores[tid] = round((k * w_bar + FORM_PRIOR_K * 50.0) / (k + FORM_PRIOR_K), 2)
        else:
            form_scores[tid] = 50.0

        raw_metrics[tid] = {
            "xg_p90": xg_p90,
            "xga_p90": xga_p90,
            "goals_p90": goals_p90,
            "goals_against_p90": ga_p90,
            "saves_p90": saves_p90,
            "save_rate": save_rate,
            "shots_p90": shots_p90,
            "sot_p90": sot_p90,
            "corners_p90": corners_p90,
            "fouls_p90": fouls_p90,
            "yellows_p90": yellows_p90,
            "reds_p90": reds_p90,
            "sot_rate": sot_rate,
            "goal_per_sot": goal_per_sot,
            "finishing_over_xg": finishing_over_xg,
            "opp_shots_p90": opp_shots_p90,
            "opp_sot_p90": opp_sot_p90,
            "opp_corners_p90": opp_corners_p90,
        }

    # League-wide 0-100 min-max scaling across clubs
    s_xg = _scale_0_100({t: raw_metrics[t]["xg_p90"] for t in team_ids})
    s_goals = _scale_0_100({t: raw_metrics[t]["goals_p90"] for t in team_ids})
    s_xga = _scale_0_100({t: raw_metrics[t]["xga_p90"] for t in team_ids})
    s_save_rate = _scale_0_100({t: raw_metrics[t]["save_rate"] for t in team_ids})

    s_sot_rate = _scale_0_100({t: raw_metrics[t]["sot_rate"] for t in team_ids})
    s_fin_over = _scale_0_100({t: raw_metrics[t]["finishing_over_xg"] for t in team_ids})
    s_goal_sot = _scale_0_100({t: raw_metrics[t]["goal_per_sot"] for t in team_ids})

    s_shots = _scale_0_100({t: raw_metrics[t]["shots_p90"] for t in team_ids})
    s_corners = _scale_0_100({t: raw_metrics[t]["corners_p90"] for t in team_ids})

    s_opp_shots = _scale_0_100({t: raw_metrics[t]["opp_shots_p90"] for t in team_ids})
    s_opp_sot = _scale_0_100({t: raw_metrics[t]["opp_sot_p90"] for t in team_ids})
    s_opp_corners = _scale_0_100({t: raw_metrics[t]["opp_corners_p90"] for t in team_ids})

    s_fouls = _scale_0_100({t: raw_metrics[t]["fouls_p90"] for t in team_ids})
    s_yellows = _scale_0_100({t: raw_metrics[t]["yellows_p90"] for t in team_ids})
    s_reds = _scale_0_100({t: raw_metrics[t]["reds_p90"] for t in team_ids})

    # Real-variance chaos components
    std_d = {t: (float(np.std(dominance_series[t], ddof=1)) if len(dominance_series[t]) >= 2 else 0.0) for t in team_ids}
    mean_e = {t: (float(np.mean(event_volume_series[t])) if event_volume_series[t] else 0.0) for t in team_ids}
    s_std_d = _scale_0_100(std_d)
    s_mean_e = _scale_0_100(mean_e)
    s_disc_vol = _scale_0_100(disc_vol_series)

    now_iso = utc_now_iso()
    profiles: List[Dict[str, Any]] = []

    for tid in team_ids:
        m_total = counts[tid]["total"]
        m_xg = counts[tid]["xg"]
        m_csv = counts[tid]["csv"]
        is_prom = tid in promoted_ids
        rm = raw_metrics[tid]

        # 1. Attacking Threat (xG)
        if s_xg[tid] is not None and s_goals[tid] is not None:
            raw_threat = 0.75 * s_xg[tid] + 0.25 * s_goals[tid]
        else:
            raw_threat = s_goals[tid]
        idx_threat = _shrink(raw_threat, m_xg if s_xg[tid] is not None else m_total)

        # 2. Finishing & Shot Accuracy
        if s_sot_rate[tid] is not None and s_fin_over[tid] is not None and s_goal_sot[tid] is not None:
            raw_fin = 0.45 * s_sot_rate[tid] + 0.35 * s_fin_over[tid] + 0.20 * s_goal_sot[tid]
        elif s_sot_rate[tid] is not None and s_goal_sot[tid] is not None:
            raw_fin = (0.45 * s_sot_rate[tid] + 0.20 * s_goal_sot[tid]) / 0.65
        else:
            raw_fin = None
        idx_finish = _shrink(raw_fin, m_csv)

        # 3. Territorial Pressure
        if s_shots[tid] is not None and s_corners[tid] is not None:
            raw_terr = 0.55 * s_shots[tid] + 0.45 * s_corners[tid]
        else:
            raw_terr = None
        idx_territory = _shrink(raw_terr, m_csv)

        # 4. Defensive Solidity
        if s_xga[tid] is not None and s_save_rate[tid] is not None:
            raw_def = 0.70 * (100.0 - s_xga[tid]) + 0.30 * s_save_rate[tid]
        elif s_xga[tid] is not None:
            raw_def = 100.0 - s_xga[tid]
        else:
            raw_def = None
        idx_defense = _shrink(raw_def, m_xg)

        # 4b. Defensive clash counterparts (CSV denominator)
        raw_shot_supp = (100.0 - s_opp_sot[tid]) if s_opp_sot[tid] is not None else None
        idx_shot_supp = _shrink(raw_shot_supp, m_csv)

        if s_opp_shots[tid] is not None and s_opp_corners[tid] is not None:
            raw_terr_res = 0.55 * (100.0 - s_opp_shots[tid]) + 0.45 * (100.0 - s_opp_corners[tid])
        else:
            raw_terr_res = None
        idx_terr_res = _shrink(raw_terr_res, m_csv)

        # 5. Match Discipline (higher = more disciplined)
        disc_parts: List[Tuple[float, float]] = []
        if s_fouls[tid] is not None:
            disc_parts.append((0.50, s_fouls[tid]))
        if s_yellows[tid] is not None:
            disc_parts.append((0.35, s_yellows[tid]))
        if s_reds[tid] is not None:
            disc_parts.append((0.15, s_reds[tid]))
        if disc_parts:
            w_sum = sum(w for w, _ in disc_parts)
            raw_disc = 100.0 - (sum(w * v for w, v in disc_parts) / w_sum)
        else:
            raw_disc = None
        idx_discipline = _shrink(raw_disc, min(m_csv, m_xg) if m_csv > 0 else m_xg)

        # Dynamic Floor & Ceiling (15th / 85th percentile real dominance)
        r_vals = [_map_linear(d, -2.50, 2.50, 50.0, 100.0) for d in dominance_series[tid]]
        prior_floor, prior_ceil = (50.0, 66.0) if is_prom else (55.0, 72.0)
        w_m = float(m_total) / (float(m_total) + SHRINKAGE_K)
        if r_vals:
            q15 = float(np.percentile(r_vals, 15))
            q85 = float(np.percentile(r_vals, 85))
            floor_val = round(_clamp(w_m * q15 + (1.0 - w_m) * prior_floor, 50.0, 100.0), 2)
            ceil_val = round(_clamp(w_m * q85 + (1.0 - w_m) * prior_ceil, floor_val, 100.0), 2)
        else:
            floor_val, ceil_val = prior_floor, prior_ceil

        # Real-variance Chaos Index
        raw_chaos = (
            0.50 * (s_std_d[tid] if s_std_d[tid] is not None else 50.0)
            + 0.30 * (s_mean_e[tid] if s_mean_e[tid] is not None else 50.0)
            + 0.20 * (s_disc_vol[tid] if s_disc_vol[tid] is not None else 50.0)
        )
        chaos_idx = _shrink(raw_chaos, m_total)

        def _r3(v: Optional[float]) -> Optional[float]:
            return round(float(v), 3) if v is not None else None

        team_name = str(team_meta.get(tid, {}).get("name") or by_team[tid][0]["team_name"])
        profile: Dict[str, Any] = {
            "id": f"{season}_{tid}",
            "season": season,
            "team_id": tid,
            "team": team_name,
            "matches_played": m_total,
            "xg_matches_played": m_xg,
            "csv_matches_played": m_csv,
            "idx_attacking_threat": idx_threat,
            "idx_finishing_accuracy": idx_finish,
            "idx_territorial_pressure": idx_territory,
            "idx_defensive_solidity": idx_defense,
            "idx_shot_suppression": idx_shot_supp,
            "idx_territory_resistance": idx_terr_res,
            "idx_discipline": idx_discipline,
            "dc_attack": round(dc_fit.alpha.get(tid, 0.0), 4),
            "dc_defense": round(dc_fit.beta.get(tid, 0.0), 4),
            "form_score": form_scores[tid],
            "floor": floor_val,
            "ceiling": ceil_val,
            "chaos_index": chaos_idx,
            "xg_p90": _r3(rm["xg_p90"]),
            "xga_p90": _r3(rm["xga_p90"]),
            "goals_p90": _r3(rm["goals_p90"]),
            "goals_against_p90": _r3(rm["goals_against_p90"]),
            "saves_p90": _r3(rm["saves_p90"]),
            "shots_p90": _r3(rm["shots_p90"]),
            "sot_p90": _r3(rm["sot_p90"]),
            "corners_p90": _r3(rm["corners_p90"]),
            "fouls_p90": _r3(rm["fouls_p90"]),
            "yellows_p90": _r3(rm["yellows_p90"]),
            "reds_p90": _r3(rm["reds_p90"]),
            "opp_shots_p90": _r3(rm["opp_shots_p90"]),
            "opp_sot_p90": _r3(rm["opp_sot_p90"]),
            "opp_corners_p90": _r3(rm["opp_corners_p90"]),
            "model_version": MODEL_VERSION,
            "data_as_of": fit_target_date.replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "updated_at": now_iso,
        }
        profile["archetype"] = _assign_archetype(profile)
        profiles.append(profile)

    profiles.sort(key=lambda p: (p["dc_attack"] - p["dc_defense"]), reverse=True)
    return profiles


def _validate_profiles(profiles: Sequence[Dict[str, Any]]) -> None:
    for p in profiles:
        for col in (
            "idx_attacking_threat",
            "idx_finishing_accuracy",
            "idx_territorial_pressure",
            "idx_defensive_solidity",
            "idx_shot_suppression",
            "idx_territory_resistance",
            "idx_discipline",
            "form_score",
            "chaos_index",
        ):
            v = p.get(col)
            if v is None or not math.isfinite(float(v)) or not (0.0 <= float(v) <= 100.0):
                raise ValueError(f"Profile bound violation for team_id={p['team_id']} {col}={v}")
        fl = float(p["floor"])
        cl = float(p["ceiling"])
        if not (50.0 <= fl <= cl <= 100.0):
            raise ValueError(f"Floor/ceiling violation for team_id={p['team_id']}: floor={fl}, ceiling={cl}")


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Compute Spec 010 V2 Tactical Profiles from match_raw_stats.")
    parser.add_argument("--season", default=DEFAULT_SEASON, help="Season key (default: 2026/2027)")
    parser.add_argument("--dry-run", action="store_true", help="Print computed profiles without writing to Supabase.")
    args = parser.parse_args(argv)

    logger.info("Fetching public.teams and public.match_raw_stats (season=%s)...", args.season)
    teams = fetch_supabase_teams()
    raw_rows = fetch_match_raw_stats(args.season)
    logger.info("Loaded %d raw team-match rows across %d teams.", len(raw_rows), len({r["team_id"] for r in raw_rows}))

    profiles = compute_profiles_from_rows(raw_rows, teams, season=args.season)
    _validate_profiles(profiles)

    if len(profiles) != 20:
        logger.warning("Expected 20 PL clubs, computed %d profiles.", len(profiles))

    preview_cols = [
        "team",
        "matches_played",
        "xg_matches_played",
        "csv_matches_played",
        "dc_attack",
        "dc_defense",
        "form_score",
        "floor",
        "ceiling",
        "chaos_index",
        "idx_attacking_threat",
        "idx_finishing_accuracy",
        "idx_territorial_pressure",
        "idx_defensive_solidity",
        "idx_discipline",
        "archetype",
    ]
    df_prev = pd.DataFrame(profiles)[preview_cols]
    print("\n" + "=" * 120)
    print(f"SPEC 010 V2 TACTICAL PROFILES ({args.season}, model={MODEL_VERSION}, dry_run={args.dry_run})")
    print("=" * 120)
    pd.set_option("display.max_columns", 30)
    pd.set_option("display.width", 220)
    print(df_prev.to_string(index=False))
    print("=" * 120)

    if args.dry_run:
        logger.info("DRY RUN complete — zero rows written to Supabase.")
        return 0

    written = upsert_supabase_rows("team_tactical_profiles_v2", profiles, on_conflict="id")
    logger.info("Upserted %d profiles into public.team_tactical_profiles_v2.", written)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
