"""Walk-Forward Backtest & Calibration Evaluator for Spec 010 Model V2.

Runs two strictly leak-free evaluation tracks:
  - Track 1 (2324-2526, 1,140 PL matches from Football-Data.co.uk CSVs):
      Warm-up: 2324 GW1-GW19 (190 matches)
      Tuning:  2324 GW20 - 2425 GW38 (570 matches)
      Holdout: 2526 GW1-GW38 (380 matches, evaluated ONCE)
      Ablation: B0, M1 (Goals-Only), M2 (Goals + Shots/SOT), M_mkt (AvgCH/D/A)
      + Promoted-club cold-start slice (first 10 matches of promoted clubs)
  - Track 2 (2627, 150 finished matches from Supabase):
      Warm-started from 2526 CSV + promoted priors (Coventry, Hull, Ipswich)
      Ablation: B0, M1, M2, M3 (+FPL xG/xGA), M4 (+PL/CL Rest/Fatigue), M_mkt
      delta_avail = 0 strictly (no historical GW1-GW15 availability snapshots)
      + Full (150) & Post-Cold-Start GW6-GW15 (100) slices
      + CSV-Lag Stress Test (mask most recent completed matchday's shots/SOT)

CRITICAL: Market closing odds (AvgCH/D/A, B365CH/D/A) are loaded SOLELY for the
offline M_mkt benchmark and are NEVER passed to the Dixon-Coles engine.

Usage:
    python scripts/backtest_v2.py
"""

from __future__ import annotations

import csv
import math
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
import requests

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from compute_tactical_profiles_v2 import DEFAULT_SEASON, fetch_match_raw_stats
from dixon_coles_v2 import (
    MODEL_VERSION,
    MatchObservation,
    ModelConfig,
    build_match_observations_from_raw_stats,
    fit_dixon_coles,
    predict_match,
)
from free_data_common import (
    _supabase_headers,
    fetch_supabase_fixtures,
    fetch_supabase_teams,
    fetch_with_retry,
    get_supabase_config,
)
from sync_upcoming_predictions_v2 import (
    build_pl_cl_rest_history,
    compute_rest_days,
    fetch_pl_cl_schedule,
)
from team_mapping import HISTORICAL_CSV_TO_FD_ID, get_historical_fd_id_by_csv_name

PROMOTED_BY_SEASON: Dict[str, set[int]] = {
    "2023/2024": {328, 356, 389},    # Burnley, Sheffield United, Luton
    "2024/2025": {338, 349, 340},    # Leicester, Ipswich, Southampton
    "2025/2026": {341, 328, 71},     # Leeds, Burnley, Sunderland
    "2026/2027": {1076, 322, 349},   # Coventry, Hull, Ipswich
}


@dataclass(frozen=True)
class OddsRecord:
    """Offline-only de-vigged closing market benchmark."""

    avg_h: Optional[float]
    avg_d: Optional[float]
    avg_a: Optional[float]
    b365_h: Optional[float]
    b365_d: Optional[float]
    b365_a: Optional[float]

    def devig_avg(self) -> Optional[Tuple[float, float, float]]:
        return _devig(self.avg_h, self.avg_d, self.avg_a)

    def devig_b365(self) -> Optional[Tuple[float, float, float]]:
        return _devig(self.b365_h, self.b365_d, self.b365_a)


def _devig(h: Optional[float], d: Optional[float], a: Optional[float]) -> Optional[Tuple[float, float, float]]:
    if not h or not d or not a or h <= 1.0 or d <= 1.0 or a <= 1.0:
        return None
    qh, qd, qa = 1.0 / h, 1.0 / d, 1.0 / a
    tot = qh + qd + qa
    return (qh / tot, qd / tot, qa / tot)


def load_csv_season(code: str, season_label: str, base_id: int) -> Tuple[List[MatchObservation], Dict[int, OddsRecord]]:
    path = REPO_ROOT / "data" / "football_data_uk" / f"{code}_E0.csv"
    if not path.exists():
        raise FileNotFoundError(f"Missing cached CSV: {path}")

    matches: List[MatchObservation] = []
    odds_map: Dict[int, OddsRecord] = {}

    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader):
            h_name = (row.get("HomeTeam") or "").strip()
            a_name = (row.get("AwayTeam") or "").strip()
            if not h_name or not a_name:
                continue
            h_id = get_historical_fd_id_by_csv_name(h_name)
            a_id = get_historical_fd_id_by_csv_name(a_name)
            date_str = (row.get("Date") or "").strip()
            time_str = (row.get("Time") or "15:00").strip()
            try:
                dt = datetime.strptime(f"{date_str} {time_str}", "%d/%m/%Y %H:%M").replace(tzinfo=timezone.utc)
            except ValueError:
                dt = datetime.strptime(date_str, "%d/%m/%Y").replace(tzinfo=timezone.utc)

            def _opt_int(col: str) -> Optional[int]:
                raw = (row.get(col) or "").strip()
                return int(float(raw)) if raw else None

            def _opt_float(col: str) -> Optional[float]:
                raw = (row.get(col) or "").strip()
                return float(raw) if raw else None

            fid = base_id + idx
            matches.append(
                MatchObservation(
                    fixture_id=fid,
                    match_date=dt,
                    home_team_id=h_id,
                    away_team_id=a_id,
                    home_goals=int(row["FTHG"]),
                    away_goals=int(row["FTAG"]),
                    season=season_label,
                    home_shots=_opt_int("HS"),
                    away_shots=_opt_int("AS"),
                    home_sot=_opt_int("HST"),
                    away_sot=_opt_int("AST"),
                )
            )
            odds_map[fid] = OddsRecord(
                avg_h=_opt_float("AvgCH"),
                avg_d=_opt_float("AvgCD"),
                avg_a=_opt_float("AvgCA"),
                b365_h=_opt_float("B365CH"),
                b365_d=_opt_float("B365CD"),
                b365_a=_opt_float("B365CA"),
            )

    matches.sort(key=lambda m: (m.match_date, m.fixture_id))
    return matches, odds_map


def fetch_market_odds_offline(season: str = DEFAULT_SEASON) -> Dict[int, OddsRecord]:
    """Offline-only reader for public.match_market_odds (strictly backtest benchmarking)."""
    url, key = get_supabase_config()
    params = (
        "select=fixture_id,avg_close_h,avg_close_d,avg_close_a,b365_close_h,b365_close_d,b365_close_a"
        f"&season=eq.{requests.utils.quote(season, safe='')}&limit=500"
    )
    resp = fetch_with_retry(f"{url}/rest/v1/match_market_odds?{params}", headers=_supabase_headers(key))
    out: Dict[int, OddsRecord] = {}
    for r in resp.json():
        out[int(r["fixture_id"])] = OddsRecord(
            avg_h=float(r["avg_close_h"]) if r.get("avg_close_h") is not None else None,
            avg_d=float(r["avg_close_d"]) if r.get("avg_close_d") is not None else None,
            avg_a=float(r["avg_close_a"]) if r.get("avg_close_a") is not None else None,
            b365_h=float(r["b365_close_h"]) if r.get("b365_close_h") is not None else None,
            b365_d=float(r["b365_close_d"]) if r.get("b365_close_d") is not None else None,
            b365_a=float(r["b365_close_a"]) if r.get("b365_close_a") is not None else None,
        )
    return out


# ---------------------------------------------------------------------------
# Scoring Rules & Calibration Diagnostics
# ---------------------------------------------------------------------------
def _outcome_onehot(home_goals: int, away_goals: int) -> Tuple[float, float, float]:
    if home_goals > away_goals:
        return (1.0, 0.0, 0.0)
    if home_goals == away_goals:
        return (0.0, 1.0, 0.0)
    return (0.0, 0.0, 1.0)


def compute_metrics(preds: Sequence[Tuple[Tuple[float, float, float], Tuple[float, float, float]]]) -> Dict[str, float]:
    """Compute RPS, Multi-class Brier, Log-Loss, ECE, and Outcome-Level Bias."""
    n = len(preds)
    if n == 0:
        return {"n": 0, "rps": float("nan"), "brier": float("nan"), "logloss": float("nan"), "ece": float("nan")}

    rps_sum = 0.0
    brier_sum = 0.0
    ll_sum = 0.0
    p_flat: List[float] = []
    y_flat: List[float] = []
    ph_sum = pd_sum = pa_sum = 0.0
    yh_sum = yd_sum = ya_sum = 0.0

    for (ph, pd, pa), (yh, yd, ya) in preds:
        rps = 0.5 * ((ph - yh) ** 2 + ((ph + pd) - (yh + yd)) ** 2)
        brier = (ph - yh) ** 2 + (pd - yd) ** 2 + (pa - ya) ** 2
        p_true = ph if yh > 0.5 else (pd if yd > 0.5 else pa)
        ll = -math.log(max(1e-6, p_true))

        rps_sum += rps
        brier_sum += brier
        ll_sum += ll

        ph_sum += ph; pd_sum += pd; pa_sum += pa
        yh_sum += yh; yd_sum += yd; ya_sum += ya
        p_flat.extend([ph, pd, pa])
        y_flat.extend([yh, yd, ya])

    ece, _ = compute_calibration_bins(p_flat, y_flat)
    return {
        "n": n,
        "rps": rps_sum / n,
        "brier": brier_sum / n,
        "logloss": ll_sum / n,
        "ece": ece,
        "bias_h": (ph_sum - yh_sum) / n,
        "bias_d": (pd_sum - yd_sum) / n,
        "bias_a": (pa_sum - ya_sum) / n,
    }


def compute_calibration_bins(p_flat: Sequence[float], y_flat: Sequence[float], n_bins: int = 10) -> Tuple[float, List[Dict[str, float]]]:
    total = len(p_flat)
    bins: List[Dict[str, float]] = []
    ece = 0.0
    p_arr = np.asarray(p_flat, dtype=np.float64)
    y_arr = np.asarray(y_flat, dtype=np.float64)

    for b in range(n_bins):
        lo = b / n_bins
        hi = (b + 1) / n_bins
        if b < n_bins - 1:
            mask = (p_arr >= lo) & (p_arr < hi)
        else:
            mask = (p_arr >= lo) & (p_arr <= hi)
        cnt = int(np.sum(mask))
        if cnt == 0:
            bins.append({"lo": lo, "hi": hi, "n": 0, "mean_p": float("nan"), "obs": float("nan")})
            continue
        mean_p = float(np.mean(p_arr[mask]))
        obs = float(np.mean(y_arr[mask]))
        ece += (cnt / total) * abs(mean_p - obs)
        bins.append({"lo": lo, "hi": hi, "n": cnt, "mean_p": mean_p, "obs": obs})
    return ece, bins


def _print_metrics_table(title: str, rows: List[Tuple[str, Dict[str, float]]]) -> None:
    print(f"\n--- {title} ---")
    print(f"{'Model':<28} {'N':>5} {'RPS':>8} {'Brier':>8} {'LogLoss':>8} {'ECE':>7} {'BiasH':>7} {'BiasD':>7} {'BiasA':>7}")
    print("-" * 102)
    for name, m in rows:
        print(
            f"{name:<28} {m['n']:>5d} {m['rps']:>8.4f} {m['brier']:>8.4f} {m['logloss']:>8.4f} "
            f"{m['ece']:>7.4f} {m['bias_h']:>+7.4f} {m['bias_d']:>+7.4f} {m['bias_a']:>+7.4f}"
        )


def _print_calibration_bins(title: str, preds: Sequence[Tuple[Tuple[float, float, float], Tuple[float, float, float]]]) -> None:
    p_flat: List[float] = []
    y_flat: List[float] = []
    for (ph, pd, pa), (yh, yd, ya) in preds:
        p_flat.extend([ph, pd, pa])
        y_flat.extend([yh, yd, ya])
    ece, bins = compute_calibration_bins(p_flat, y_flat)
    print(f"\n--- Calibration Bins: {title} (ECE={ece:.4f}) ---")
    print(f"{'Bin':<12} {'N':>6} {'MeanPred':>10} {'Observed':>10} {'Gap':>9}")
    for b in bins:
        rng = f"[{b['lo']:.1f}, {b['hi']:.1f})"
        if b["n"] == 0:
            print(f"{rng:<12} {0:>6d} {'—':>10} {'—':>10} {'—':>9}")
        else:
            print(f"{rng:<12} {b['n']:>6d} {b['mean_p']:>10.4f} {b['obs']:>10.4f} {b['mean_p'] - b['obs']:>+9.4f}")


# ---------------------------------------------------------------------------
# Walk-Forward Replay Engine (Grouped Strictly by Calendar Date)
# ---------------------------------------------------------------------------
def _walk_forward_dc(
    all_matches: Sequence[MatchObservation],
    eval_matches: Sequence[MatchObservation],
    cfg: ModelConfig,
    *,
    rest_history: Optional[Dict[int, List[datetime]]] = None,
    mask_latest_day_csv: bool = False,
) -> Dict[int, Tuple[float, float, float]]:
    """Refit strictly before each UTC calendar date in eval_matches."""
    by_day: Dict[str, List[MatchObservation]] = {}
    for m in eval_matches:
        day_key = m.match_date.strftime("%Y-%m-%d")
        by_day.setdefault(day_key, []).append(m)

    preds: Dict[int, Tuple[float, float, float]] = {}
    for day_key in sorted(by_day.keys()):
        day_games = by_day[day_key]
        cutoff = datetime.strptime(day_key, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        train_pool = [m for m in all_matches if m.match_date < cutoff]

        if mask_latest_day_csv and train_pool:
            latest_day = max(m.match_date.strftime("%Y-%m-%d") for m in train_pool)
            train_pool = [
                MatchObservation(
                    fixture_id=m.fixture_id,
                    match_date=m.match_date,
                    home_team_id=m.home_team_id,
                    away_team_id=m.away_team_id,
                    home_goals=m.home_goals,
                    away_goals=m.away_goals,
                    season=m.season,
                    home_xg=m.home_xg,
                    away_xg=m.away_xg,
                    home_xga=m.home_xga,
                    away_xga=m.away_xga,
                    home_shots=None,
                    away_shots=None,
                    home_sot=None,
                    away_sot=None,
                )
                if m.match_date.strftime("%Y-%m-%d") == latest_day
                else m
                for m in train_pool
            ]

        # Determine active promoted set strictly for the season being predicted
        cur_season = day_games[0].season
        prom_ids = PROMOTED_BY_SEASON.get(cur_season, set())
        fit = fit_dixon_coles(train_pool, cutoff, promoted_ids=prom_ids, cfg=cfg)

        for g in day_games:
            h_rest = compute_rest_days(rest_history.get(g.home_team_id, []), g.match_date) if rest_history else 7.0
            a_rest = compute_rest_days(rest_history.get(g.away_team_id, []), g.match_date) if rest_history else 7.0
            out = predict_match(
                fit,
                g.home_team_id,
                g.away_team_id,
                promoted_ids=prom_ids,
                cfg=cfg,
                home_rest_days=h_rest,
                away_rest_days=a_rest,
                home_avail_share=None,  # Strictly zero lookahead leakage
                away_avail_share=None,
            )
            preds[g.fixture_id] = (float(out["prob_home"]), float(out["prob_draw"]), float(out["prob_away"]))
    return preds


def _walk_forward_base_rate(
    all_matches: Sequence[MatchObservation],
    eval_matches: Sequence[MatchObservation],
) -> Dict[int, Tuple[float, float, float]]:
    """B0 naive expanding historical H/D/A frequencies."""
    preds: Dict[int, Tuple[float, float, float]] = {}
    for g in eval_matches:
        prior = [m for m in all_matches if m.match_date < g.match_date]
        if not prior:
            preds[g.fixture_id] = (0.44, 0.26, 0.30)
            continue
        nh = sum(1 for m in prior if m.home_goals > m.away_goals)
        nd = sum(1 for m in prior if m.home_goals == m.away_goals)
        na = sum(1 for m in prior if m.home_goals < m.away_goals)
        tot = float(len(prior))
        preds[g.fixture_id] = (nh / tot, nd / tot, na / tot)
    return preds


def _pair(eval_matches: Sequence[MatchObservation], pred_map: Dict[int, Tuple[float, float, float]]) -> List[Tuple[Tuple[float, float, float], Tuple[float, float, float]]]:
    out = []
    for m in eval_matches:
        if m.fixture_id in pred_map:
            out.append((pred_map[m.fixture_id], _outcome_onehot(m.home_goals, m.away_goals)))
    return out


# ---------------------------------------------------------------------------
# Track 1 & Track 2 Runners
# ---------------------------------------------------------------------------
def run_track1() -> Tuple[ModelConfig, List[MatchObservation]]:
    print("\n" + "=" * 102)
    print("TRACK 1 — MULTI-SEASON HISTORICAL BASELINE (2023/24 – 2025/26, 1,140 PL MATCHES)")
    print("=" * 102)

    m23, o23 = load_csv_season("2324", "2023/2024", 23000)
    m24, o24 = load_csv_season("2425", "2024/2025", 24000)
    m25, o25 = load_csv_season("2526", "2025/2026", 25000)
    all_hist = sorted(m23 + m24 + m25, key=lambda m: (m.match_date, m.fixture_id))
    all_odds = {**o23, **o24, **o25}

    tune_matches = m23[190:] + m24  # 190 + 380 = 570 matches
    holdout_matches = m25           # 380 untouched holdout matches

    # Compact grid search on tuning window ONLY (minimizing out-of-sample RPS)
    print(f"Tuning (xi, tau2, w_g_hist) strictly on {len(tune_matches)} matches (2324 GW20 - 2425 GW38)...")
    best_rps = float("inf")
    best_cfg = ModelConfig(use_xg=False, use_rest=False, use_availability=False)

    for xi in (0.0025, 0.0035, 0.0045, 0.0060):
        for tau2 in (4.0, 6.0, 8.0):
            for w_g_hist in (0.35, 0.50, 0.65):
                cand = ModelConfig(
                    xi=xi,
                    tau2=tau2,
                    w_g_hist=w_g_hist,
                    use_xg=False,
                    use_rest=False,
                    use_availability=False,
                )
                pm = _walk_forward_dc(all_hist, tune_matches, cand)
                m_res = compute_metrics(_pair(tune_matches, pm))
                if m_res["rps"] < best_rps:
                    best_rps = m_res["rps"]
                    best_cfg = cand

    print(
        f"Locked Track 1 params: xi={best_cfg.xi:.4f}, tau2={best_cfg.tau2:.1f}, "
        f"w_g_hist={best_cfg.w_g_hist:.2f} (tune RPS={best_rps:.4f})"
    )

    # Evaluate untouched 2526 holdout ONCE
    b0_map = _walk_forward_base_rate(all_hist, holdout_matches)
    m1_cfg = ModelConfig(xi=best_cfg.xi, tau2=best_cfg.tau2, goals_only=True, use_xg=False, use_rest=False, use_availability=False)
    m1_map = _walk_forward_dc(all_hist, holdout_matches, m1_cfg)
    m2_map = _walk_forward_dc(all_hist, holdout_matches, best_cfg)

    mkt_map: Dict[int, Tuple[float, float, float]] = {}
    for m in holdout_matches:
        dv = all_odds[m.fixture_id].devig_avg()
        if dv is not None:
            mkt_map[m.fixture_id] = dv

    _print_metrics_table(
        "Track 1 — Untouched 2025/26 Holdout (380 matches)",
        [
            ("B0 Naive Base-Rate", compute_metrics(_pair(holdout_matches, b0_map))),
            ("M1 DC Goals-Only", compute_metrics(_pair(holdout_matches, m1_map))),
            ("M2 DC Goals + Shots/SOT", compute_metrics(_pair(holdout_matches, m2_map))),
            ("M_mkt De-Vigged AvgC", compute_metrics(_pair(holdout_matches, mkt_map))),
        ],
    )
    _print_calibration_bins("Track 1 Holdout — M2 DC Goals + Shots/SOT", _pair(holdout_matches, m2_map))

    # Promoted-club cold-start slice (first 10 matches of promoted clubs in 2425 & 2526)
    prom_eval: List[MatchObservation] = []
    for season_ms, season_label in ((m24, "2024/2025"), (m25, "2025/2026")):
        prom_ids = PROMOTED_BY_SEASON[season_label]
        seen_count: Dict[int, int] = {tid: 0 for tid in prom_ids}
        for m in season_ms:
            hit = False
            for tid in (m.home_team_id, m.away_team_id):
                if tid in prom_ids and seen_count[tid] < 10:
                    seen_count[tid] += 1
                    hit = True
            if hit:
                prom_eval.append(m)

    noprior_cfg = ModelConfig(
        xi=best_cfg.xi,
        tau2=best_cfg.tau2,
        alpha_prom=0.0,
        beta_prom=0.0,
        w_g_hist=best_cfg.w_g_hist,
        use_xg=False,
        use_rest=False,
        use_availability=False,
    )
    m2_prom_prior = _walk_forward_dc(all_hist, prom_eval, best_cfg)
    m2_no_prior = _walk_forward_dc(all_hist, prom_eval, noprior_cfg)
    _print_metrics_table(
        f"Track 1 — Promoted-Club Cold-Start Slice (GW1-GW10, 2425+2526, N={len(prom_eval)})",
        [
            ("M2 No Promoted Prior (0,0)", compute_metrics(_pair(prom_eval, m2_no_prior))),
            ("M2 Promoted Prior (-0.18,+0.18)", compute_metrics(_pair(prom_eval, m2_prom_prior))),
        ],
    )

    return best_cfg, m25


def run_track2(track1_cfg: ModelConfig, warm_2526: List[MatchObservation]) -> None:
    print("\n" + "=" * 102)
    print("TRACK 2 — 2026/27 LIVE-CONTRACT UPLIFT (150 FINISHED MATCHES, ZERO AVAILABILITY LOOKAHEAD)")
    print("=" * 102)

    raw_rows = fetch_match_raw_stats(DEFAULT_SEASON)
    fixtures = fetch_supabase_fixtures(season=DEFAULT_SEASON)
    schedule_rows = fetch_pl_cl_schedule()
    odds_map = fetch_market_odds_offline(DEFAULT_SEASON)

    md_by_fid = {int(f["id"]): int(f["matchday"]) for f in fixtures}
    live_2627 = build_match_observations_from_raw_stats(raw_rows)
    live_2627.sort(key=lambda m: (m.match_date, m.fixture_id))
    post_cold_start = [m for m in live_2627 if md_by_fid.get(m.fixture_id, 0) >= 6]

    rest_history = build_pl_cl_rest_history(schedule_rows)
    all_obs = sorted(warm_2526 + live_2627, key=lambda m: (m.match_date, m.fixture_id))

    b0_map = _walk_forward_base_rate(all_obs, live_2627)
    m1_map = _walk_forward_dc(
        all_obs,
        live_2627,
        ModelConfig(xi=track1_cfg.xi, tau2=track1_cfg.tau2, goals_only=True, use_xg=False, use_rest=False, use_availability=False),
    )
    m2_map = _walk_forward_dc(
        all_obs,
        live_2627,
        ModelConfig(xi=track1_cfg.xi, tau2=track1_cfg.tau2, w_g_hist=track1_cfg.w_g_hist, use_xg=False, use_rest=False, use_availability=False),
    )
    m3_cfg = ModelConfig(xi=track1_cfg.xi, tau2=track1_cfg.tau2, w_g_hist=track1_cfg.w_g_hist, use_xg=True, use_rest=False, use_availability=False)
    m3_map = _walk_forward_dc(all_obs, live_2627, m3_cfg)

    m4_cfg = ModelConfig(xi=track1_cfg.xi, tau2=track1_cfg.tau2, w_g_hist=track1_cfg.w_g_hist, use_xg=True, use_rest=True, use_availability=False)
    m4_map = _walk_forward_dc(all_obs, live_2627, m4_cfg, rest_history=rest_history)

    m4_lag_map = _walk_forward_dc(all_obs, live_2627, m4_cfg, rest_history=rest_history, mask_latest_day_csv=True)

    mkt_map: Dict[int, Tuple[float, float, float]] = {}
    for m in live_2627:
        if m.fixture_id in odds_map:
            dv = odds_map[m.fixture_id].devig_avg()
            if dv is not None:
                mkt_map[m.fixture_id] = dv

    _print_metrics_table(
        "Track 2 — Full 2026/27 GW1–GW15 (150 finished matches)",
        [
            ("B0 Naive Base-Rate", compute_metrics(_pair(live_2627, b0_map))),
            ("M1 DC Goals-Only", compute_metrics(_pair(live_2627, m1_map))),
            ("M2 DC Goals + Shots/SOT", compute_metrics(_pair(live_2627, m2_map))),
            ("M3 + FPL xG/xGA", compute_metrics(_pair(live_2627, m3_map))),
            ("M4 Full (M3 + PL/CL Rest)", compute_metrics(_pair(live_2627, m4_map))),
            ("M4 CSV-Lag Masked Stress", compute_metrics(_pair(live_2627, m4_lag_map))),
            ("M_mkt De-Vigged AvgC", compute_metrics(_pair(live_2627, mkt_map))),
        ],
    )

    m4_full = compute_metrics(_pair(live_2627, m4_map))
    m4_lag = compute_metrics(_pair(live_2627, m4_lag_map))
    drift = abs(m4_lag["rps"] - m4_full["rps"])
    print(f"CSV-Lag Stress Test RPS drift: {drift:.6f} (target < 0.001000 — {'PASS' if drift < 0.001 else 'FAIL'})")

    _print_metrics_table(
        f"Track 2 — Post-Cold-Start GW6–GW15 ({len(post_cold_start)} matches)",
        [
            ("B0 Naive Base-Rate", compute_metrics(_pair(post_cold_start, b0_map))),
            ("M1 DC Goals-Only", compute_metrics(_pair(post_cold_start, m1_map))),
            ("M2 DC Goals + Shots/SOT", compute_metrics(_pair(post_cold_start, m2_map))),
            ("M3 + FPL xG/xGA", compute_metrics(_pair(post_cold_start, m3_map))),
            ("M4 Full (M3 + PL/CL Rest)", compute_metrics(_pair(post_cold_start, m4_map))),
            ("M_mkt De-Vigged AvgC", compute_metrics(_pair(post_cold_start, mkt_map))),
        ],
    )
    _print_calibration_bins("Track 2 Full GW1–GW15 — M4 Full Free-Contract V2", _pair(live_2627, m4_map))


def main() -> int:
    print("=" * 102)
    print(f"SPLIT PITCH — SPEC 010 WALK-FORWARD BACKTEST & CALIBRATION ({MODEL_VERSION})")
    print("=" * 102)
    best_cfg, warm_2526 = run_track1()
    run_track2(best_cfg, warm_2526)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
