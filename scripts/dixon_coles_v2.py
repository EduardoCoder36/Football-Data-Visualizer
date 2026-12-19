"""Pure-NumPy Dixon-Coles V2 Engine (model_version = 'v2.2-dc-free').

Implements Spec 010 Section 1A & 2B with zero external ML/SciPy dependencies
and zero Supabase/network side effects so it can be shared identically by:
  - scripts/compute_tactical_profiles_v2.py
  - scripts/sync_upcoming_predictions_v2.py
  - scripts/backtest_v2.py

Strictly free-contract inputs only. NEVER reads match_market_odds.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

MODEL_VERSION = "v2.2-dc-free"
MAX_GOALS = 8
_FACTORIALS = np.array([math.factorial(k) for k in range(MAX_GOALS + 1)], dtype=np.float64)


@dataclass(frozen=True)
class ModelConfig:
    """Hyperparameters for time-decayed ridge-regularized Dixon-Coles V2."""

    xi: float = 0.0040            # Time decay rate (day^-1; ~173d half-life)
    tau2: float = 6.0             # Ridge penalty (effective prior matches)
    alpha_prom: float = -0.18     # Promoted-club log-attack prior
    beta_prom: float = 0.18       # Promoted-club log-defense weakness prior
    w_g: float = 0.25             # Live Full target weight: actual goals
    w_xg: float = 0.60            # Live Full target weight: FPL expected_goals
    w_sot: float = 0.15           # Live Full target weight: shot-to-goal OLS proxy
    w_g_hist: float = 0.50        # History (no xG) target weight: actual goals
    gamma_rest: float = 0.05      # Rest/fatigue log-rate scale (PL+CL only)
    gamma_avail: float = 0.25     # Availability deficit log-rate scale
    s_ref_avail: float = 0.88     # Healthy PL baseline available_minutes_share
    goals_only: bool = False      # Ablation switch for M1 Goals-Only benchmark
    use_xg: bool = True           # Ablation switch to disable xG (for M2)
    use_rest: bool = True         # Ablation switch to disable rest modifier
    use_availability: bool = True # Ablation switch to disable availability modifier


@dataclass(frozen=True)
class MatchObservation:
    """One completed Premier League match strictly from Guaranteed Columns."""

    fixture_id: int
    match_date: datetime
    home_team_id: int
    away_team_id: int
    home_goals: int
    away_goals: int
    season: str = ""
    home_xg: Optional[float] = None
    away_xg: Optional[float] = None
    home_xga: Optional[float] = None
    away_xga: Optional[float] = None
    home_shots: Optional[int] = None
    away_shots: Optional[int] = None
    home_sot: Optional[int] = None
    away_sot: Optional[int] = None


@dataclass(frozen=True)
class ShotToGoalParams:
    """Non-negative OLS: E[goals] = alpha0 + alpha1*SOT + alpha2*(shots - SOT)."""

    alpha0: float = 0.05
    alpha1: float = 0.26
    alpha2: float = 0.03

    def predict(self, shots_total: float, shots_on_target: float) -> float:
        off_target = max(0.0, float(shots_total) - float(shots_on_target))
        val = self.alpha0 + self.alpha1 * float(shots_on_target) + self.alpha2 * off_target
        return max(0.0, val)


@dataclass
class DixonColesFit:
    """Fitted latent parameters of the time-decayed ridge Dixon-Coles model."""

    mu: float
    eta_h: float
    alpha: Dict[int, float]
    beta: Dict[int, float]
    rho: float
    sot_params: ShotToGoalParams
    matches_played_by_team: Dict[int, int] = field(default_factory=dict)
    n_training_matches: int = 0
    converged: bool = True

    def base_lambdas(self, home_team_id: int, away_team_id: int, cfg: ModelConfig, promoted_ids: set[int]) -> Tuple[float, float]:
        a_h = self.alpha.get(home_team_id, cfg.alpha_prom if home_team_id in promoted_ids else 0.0)
        b_h = self.beta.get(home_team_id, cfg.beta_prom if home_team_id in promoted_ids else 0.0)
        a_a = self.alpha.get(away_team_id, cfg.alpha_prom if away_team_id in promoted_ids else 0.0)
        b_a = self.beta.get(away_team_id, cfg.beta_prom if away_team_id in promoted_ids else 0.0)
        log_lh = self.mu + a_h + b_a + self.eta_h
        log_la = self.mu + a_a + b_h
        return float(math.exp(np.clip(log_lh, -2.5, 2.2))), float(math.exp(np.clip(log_la, -2.5, 2.2)))


# ---------------------------------------------------------------------------
# 1. Shot-to-Goal Non-Negative OLS (exact active-set for p = 3)
# ---------------------------------------------------------------------------
def fit_shot_to_goal_ols(matches: Sequence[MatchObservation]) -> ShotToGoalParams:
    """Fit non-negative OLS of goals on [1, SOT, max(0, shots - SOT)]."""
    xs: List[Tuple[float, float, float]] = []
    ys: List[float] = []

    for m in matches:
        if m.home_shots is not None and m.home_sot is not None:
            xs.append((1.0, float(m.home_sot), max(0.0, float(m.home_shots - m.home_sot))))
            ys.append(float(m.home_goals))
        if m.away_shots is not None and m.away_sot is not None:
            xs.append((1.0, float(m.away_sot), max(0.0, float(m.away_shots - m.away_sot))))
            ys.append(float(m.away_goals))

    if len(ys) < 20:
        return ShotToGoalParams()

    X = np.asarray(xs, dtype=np.float64)
    y = np.asarray(ys, dtype=np.float64)

    best_sse = float("inf")
    best_coef = np.array([0.05, 0.26, 0.03], dtype=np.float64)

    # Exact NNLS by evaluating all 2^3 subsets of active positive features.
    for mask in range(8):
        cols = [j for j in range(3) if (mask >> j) & 1]
        if not cols:
            coef = np.zeros(3, dtype=np.float64)
        else:
            sub_coef, _, _, _ = np.linalg.lstsq(X[:, cols], y, rcond=None)
            if np.any(sub_coef < 0.0):
                continue
            coef = np.zeros(3, dtype=np.float64)
            for idx, j in enumerate(cols):
                coef[j] = float(sub_coef[idx])
        resid = y - X @ coef
        sse = float(resid @ resid)
        if sse < best_sse:
            best_sse = sse
            best_coef = coef

    return ShotToGoalParams(
        alpha0=float(best_coef[0]),
        alpha1=float(best_coef[1]),
        alpha2=float(best_coef[2]),
    )


# ---------------------------------------------------------------------------
# 2. Regime-Aware Effective Goal Target (Honest Lag & Historical Modes)
# ---------------------------------------------------------------------------
def effective_goal_target(
    goals: float,
    xg: Optional[float],
    opp_xga: Optional[float],
    shots_total: Optional[int],
    shots_on_target: Optional[int],
    sot_params: ShotToGoalParams,
    cfg: ModelConfig,
) -> float:
    """Blend actual goals with available chance-quality signals (never fakes NULLs as 0)."""
    g = float(goals)
    if cfg.goals_only:
        return g

    # Use team's xG when present; if missing but opponent's exact 90-min xGA exists, use it.
    xg_eff: Optional[float] = None
    if cfg.use_xg:
        if xg is not None:
            xg_eff = float(xg)
        elif opp_xga is not None:
            xg_eff = float(opp_xga)

    g_sot: Optional[float] = None
    if shots_total is not None and shots_on_target is not None:
        g_sot = sot_params.predict(shots_total, shots_on_target)

    if xg_eff is not None and g_sot is not None:
        # Live Full
        w_sum = cfg.w_g + cfg.w_xg + cfg.w_sot
        val = (cfg.w_g * g + cfg.w_xg * xg_eff + cfg.w_sot * g_sot) / w_sum
    elif xg_eff is not None:
        # 24-72h Honest CSV Lag: renormalize strictly over (w_g, w_xg)
        w_sum = cfg.w_g + cfg.w_xg
        val = (cfg.w_g * g + cfg.w_xg * xg_eff) / w_sum
    elif g_sot is not None:
        # Historical (2324-2526 CSV, no FPL xG)
        val = cfg.w_g_hist * g + (1.0 - cfg.w_g_hist) * g_sot
    else:
        val = g

    return max(0.0, float(val))


# ---------------------------------------------------------------------------
# 3. Time-Decayed Ridge Quasi-Poisson MLE (Damped Newton-Raphson in NumPy)
# ---------------------------------------------------------------------------
def _fit_rho_mle(
    matches: Sequence[MatchObservation],
    weights: np.ndarray,
    lambda_h: np.ndarray,
    lambda_a: np.ndarray,
) -> float:
    """1D MLE for Dixon-Coles low-score correlation rho in [-0.15, +0.05] on actual integer goals."""
    if not matches:
        return 0.0

    hg = np.array([m.home_goals for m in matches], dtype=np.int32)
    ag = np.array([m.away_goals for m in matches], dtype=np.int32)

    m00 = (hg == 0) & (ag == 0)
    m01 = (hg == 0) & (ag == 1)
    m10 = (hg == 1) & (ag == 0)
    m11 = (hg == 1) & (ag == 1)

    if not (np.any(m00) or np.any(m01) or np.any(m10) or np.any(m11)):
        return 0.0

    w00, lh00, la00 = weights[m00], lambda_h[m00], lambda_a[m00]
    w01, lh01 = weights[m01], lambda_h[m01]
    w10, la10 = weights[m10], lambda_a[m10]
    w11 = weights[m11]

    def neg_ll(rho: float) -> float:
        t00 = 1.0 - lh00 * la00 * rho
        t01 = 1.0 + lh01 * rho
        t10 = 1.0 + la10 * rho
        t11 = 1.0 - rho
        if (
            (t00.size and np.any(t00 <= 1e-6))
            or (t01.size and np.any(t01 <= 1e-6))
            or (t10.size and np.any(t10 <= 1e-6))
            or (t11 <= 1e-6)
        ):
            return float("inf")
        ll = 0.0
        if t00.size:
            ll += float(np.sum(w00 * np.log(t00)))
        if t01.size:
            ll += float(np.sum(w01 * np.log(t01)))
        if t10.size:
            ll += float(np.sum(w10 * np.log(t10)))
        if w11.size:
            ll += float(np.sum(w11) * math.log(t11))
        return -ll

    grid = np.linspace(-0.15, 0.05, 81)
    vals = [neg_ll(float(r)) for r in grid]
    best_idx = int(np.argmin(vals))
    best_rho = float(grid[best_idx])

    # Local fine refinement around best grid point
    lo = max(-0.15, best_rho - 0.005)
    hi = min(0.05, best_rho + 0.005)
    fine_grid = np.linspace(lo, hi, 41)
    fine_vals = [neg_ll(float(r)) for r in fine_grid]
    return float(fine_grid[int(np.argmin(fine_vals))])


def fit_dixon_coles(
    matches: Sequence[MatchObservation],
    target_date: datetime,
    *,
    team_ids: Optional[Iterable[int]] = None,
    promoted_ids: Optional[Iterable[int]] = None,
    cfg: Optional[ModelConfig] = None,
    sot_params: Optional[ShotToGoalParams] = None,
    max_iter: int = 25,
    tol: float = 1e-8,
) -> DixonColesFit:
    """Fit time-decayed, ridge-penalized Dixon-Coles strictly on matches with match_date < target_date."""
    config = cfg or ModelConfig()
    prom_set = set(promoted_ids or ())

    # Strict temporal guard: zero lookahead leakage.
    train = [m for m in matches if m.match_date < target_date]
    if sot_params is None:
        sot_params = fit_shot_to_goal_ols(train) if not config.goals_only else ShotToGoalParams()

    all_ids = set(team_ids or ())
    mp_count: Dict[int, int] = {}
    for m in train:
        all_ids.add(m.home_team_id)
        all_ids.add(m.away_team_id)
        mp_count[m.home_team_id] = mp_count.get(m.home_team_id, 0) + 1
        mp_count[m.away_team_id] = mp_count.get(m.away_team_id, 0) + 1

    sorted_ids = sorted(all_ids)
    n_teams = len(sorted_ids)
    if n_teams == 0:
        raise ValueError("Cannot fit Dixon-Coles with zero teams.")

    if len(train) == 0:
        return DixonColesFit(
            mu=0.20,
            eta_h=0.24,
            alpha={tid: (config.alpha_prom if tid in prom_set else 0.0) for tid in sorted_ids},
            beta={tid: (config.beta_prom if tid in prom_set else 0.0) for tid in sorted_ids},
            rho=0.0,
            sot_params=sot_params,
            matches_played_by_team=mp_count,
            n_training_matches=0,
            converged=True,
        )

    id_to_idx = {tid: i for i, tid in enumerate(sorted_ids)}
    n_m = len(train)

    h_idx = np.array([id_to_idx[m.home_team_id] for m in train], dtype=np.int32)
    a_idx = np.array([id_to_idx[m.away_team_id] for m in train], dtype=np.int32)
    dt_days = np.array(
        [max(0.0, (target_date - m.match_date).total_seconds() / 86400.0) for m in train],
        dtype=np.float64,
    )
    w = np.exp(-config.xi * dt_days)

    y_h = np.array(
        [
            effective_goal_target(
                m.home_goals, m.home_xg, m.away_xga, m.home_shots, m.home_sot, sot_params, config
            )
            for m in train
        ],
        dtype=np.float64,
    )
    y_a = np.array(
        [
            effective_goal_target(
                m.away_goals, m.away_xg, m.home_xga, m.away_shots, m.away_sot, sot_params, config
            )
            for m in train
        ],
        dtype=np.float64,
    )

    alpha0 = np.array(
        [config.alpha_prom if tid in prom_set else 0.0 for tid in sorted_ids],
        dtype=np.float64,
    )
    beta0 = np.array(
        [config.beta_prom if tid in prom_set else 0.0 for tid in sorted_ids],
        dtype=np.float64,
    )

    # Parameter vector: [mu, eta_h, alpha_0..alpha_{K-1}, beta_0..beta_{K-1}]
    dim = 2 + 2 * n_teams
    a_off = 2
    b_off = 2 + n_teams
    sz_pen = 50.0  # Soft sum-to-zero identifiability constraint on alpha

    theta = np.zeros(dim, dtype=np.float64)
    theta[0] = math.log(max(0.25, float(np.sum(w * (y_h + y_a)) / max(1e-9, 2.0 * np.sum(w)))))
    theta[1] = 0.22
    theta[a_off:b_off] = alpha0.copy()
    theta[b_off:] = beta0.copy()

    def obj_and_grad(th: np.ndarray) -> Tuple[float, np.ndarray, np.ndarray, np.ndarray]:
        mu = th[0]
        eta = th[1]
        alpha = th[a_off:b_off]
        beta = th[b_off:]

        log_lh = np.clip(mu + alpha[h_idx] + beta[a_idx] + eta, -5.0, 5.0)
        log_la = np.clip(mu + alpha[a_idx] + beta[h_idx], -5.0, 5.0)
        lh = np.exp(log_lh)
        la = np.exp(log_la)

        # Quasi-Poisson deviance (up to constant) + ridge prior + sum-to-zero on alpha
        loss = float(np.sum(w * ((lh - y_h * log_lh) + (la - y_a * log_la))))
        da = alpha - alpha0
        db = beta - beta0
        loss += 0.5 * config.tau2 * float(np.sum(da * da) + np.sum(db * db))
        sum_a = float(np.sum(alpha))
        loss += 0.5 * sz_pen * sum_a * sum_a

        rh = w * (lh - y_h)
        ra = w * (la - y_a)

        grad = np.zeros(dim, dtype=np.float64)
        grad[0] = float(np.sum(rh + ra))
        grad[1] = float(np.sum(rh))
        np.add.at(grad[a_off:b_off], h_idx, rh)
        np.add.at(grad[a_off:b_off], a_idx, ra)
        np.add.at(grad[b_off:], a_idx, rh)
        np.add.at(grad[b_off:], h_idx, ra)
        grad[a_off:b_off] += config.tau2 * da + sz_pen * sum_a
        grad[b_off:] += config.tau2 * db
        return loss, grad, lh, la

    converged = False
    for _ in range(max_iter):
        loss, grad, lh, la = obj_and_grad(theta)
        gnorm = float(np.max(np.abs(grad)))
        if gnorm < tol:
            converged = True
            break

        wlh = w * lh
        wla = w * la

        H = np.zeros((dim, dim), dtype=np.float64)
        H[0, 0] = float(np.sum(wlh + wla))
        H[0, 1] = H[1, 0] = float(np.sum(wlh))
        H[1, 1] = float(np.sum(wlh))

        # Cross terms mu/eta with alpha/beta
        np.add.at(H[0, a_off:b_off], h_idx, wlh)
        np.add.at(H[0, a_off:b_off], a_idx, wla)
        np.add.at(H[0, b_off:], a_idx, wlh)
        np.add.at(H[0, b_off:], h_idx, wla)
        H[a_off:b_off, 0] = H[0, a_off:b_off]
        H[b_off:, 0] = H[0, b_off:]

        np.add.at(H[1, a_off:b_off], h_idx, wlh)
        np.add.at(H[1, b_off:], a_idx, wlh)
        H[a_off:b_off, 1] = H[1, a_off:b_off]
        H[b_off:, 1] = H[1, b_off:]

        # Diagonal & off-diagonal blocks for alpha and beta (must index H directly, not a copy)
        idx_k = np.arange(n_teams)
        np.add.at(H, (a_off + h_idx, a_off + h_idx), wlh)
        np.add.at(H, (a_off + a_idx, a_off + a_idx), wla)
        np.add.at(H, (b_off + a_idx, b_off + a_idx), wlh)
        np.add.at(H, (b_off + h_idx, b_off + h_idx), wla)

        np.add.at(H, (a_off + h_idx, b_off + a_idx), wlh)
        np.add.at(H, (b_off + a_idx, a_off + h_idx), wlh)
        np.add.at(H, (a_off + a_idx, b_off + h_idx), wla)
        np.add.at(H, (b_off + h_idx, a_off + a_idx), wla)

        # Ridge + sum-to-zero curvature + tiny Levenberg damping
        H[a_off:b_off, a_off:b_off] += sz_pen
        H[a_off + idx_k, a_off + idx_k] += config.tau2
        H[b_off + idx_k, b_off + idx_k] += config.tau2
        H[0, 0] += 1e-6
        H[1, 1] += 1e-6

        try:
            step = np.linalg.solve(H, -grad)
        except np.linalg.LinAlgError:
            step = np.linalg.lstsq(H + 1e-4 * np.eye(dim), -grad, rcond=None)[0]

        # Backtracking Armijo line search
        slope = float(grad @ step)
        if slope >= 0.0:
            step = -grad / (gnorm + 1.0)
            slope = float(grad @ step)

        t = 1.0
        accepted = False
        while t >= 1e-4:
            cand = theta + t * step
            cand_loss, _, _, _ = obj_and_grad(cand)
            if cand_loss <= loss + 1e-4 * t * slope:
                theta = cand
                accepted = True
                break
            t *= 0.5
        if not accepted:
            break

    # Final lambdas & rho MLE on actual integer goals
    _, _, final_lh, final_la = obj_and_grad(theta)
    alpha_vec = theta[a_off:b_off].copy()
    beta_vec = theta[b_off:].copy()

    # Exact centering (alpha_mean absorbed into mu and alpha? Note keeping prior invariance
    # just shifts mu cleanly so alpha stays centered around 0).
    a_shift = float(np.mean(alpha_vec))
    mu_val = float(theta[0]) + a_shift
    alpha_vec -= a_shift

    rho = _fit_rho_mle(train, w, final_lh, final_la)

    return DixonColesFit(
        mu=mu_val,
        eta_h=float(theta[1]),
        alpha={sorted_ids[i]: float(alpha_vec[i]) for i in range(n_teams)},
        beta={sorted_ids[i]: float(beta_vec[i]) for i in range(n_teams)},
        rho=rho,
        sot_params=sot_params,
        matches_played_by_team=mp_count,
        n_training_matches=n_m,
        converged=converged,
    )


# ---------------------------------------------------------------------------
# 4. Bounded Pre-Match Modifiers (PL+CL Rest & Squad Availability)
# ---------------------------------------------------------------------------
def compute_rest_modifier(rest_days: float, gamma_rest: float = 0.05) -> Tuple[float, float, bool]:
    """Return (delta_atk, delta_def, is_fatigued) on log-rate scale."""
    days = max(0.0, float(rest_days))
    is_fatigued = days < 5.0
    u = max(0.0, min(1.0, (5.0 - days) / 2.5))
    delta_atk = -gamma_rest * u
    delta_def = 0.5 * gamma_rest * u
    return delta_atk, delta_def, is_fatigued


def compute_availability_modifier(
    available_minutes_share: Optional[float],
    matches_played: int,
    gamma_avail: float = 0.25,
    s_ref: float = 0.88,
) -> Tuple[float, float]:
    """Return (delta_atk, delta_def) on log-rate scale using FPL availability share."""
    if available_minutes_share is None:
        return 0.0, 0.0
    share = max(0.0, min(1.0, float(available_minutes_share)))
    deficit = max(0.0, min(0.35, s_ref - share))
    w_avail = min(1.0, max(0.0, float(matches_played) / 4.0))
    delta_atk = -gamma_avail * w_avail * deficit
    delta_def = 0.5 * gamma_avail * w_avail * deficit
    return delta_atk, delta_def


def scoreline_probs_1x2(
    lambda_h: float,
    lambda_a: float,
    rho: float,
    max_goals: int = MAX_GOALS,
) -> Tuple[float, float, float]:
    """Evaluate exact bivariate Dixon-Coles matrix (0..max_goals) and sum to 1X2."""
    lh = max(1e-4, float(lambda_h))
    la = max(1e-4, float(lambda_a))
    ks = np.arange(max_goals + 1, dtype=np.float64)
    facts = _FACTORIALS[: max_goals + 1] if max_goals <= MAX_GOALS else np.array([math.factorial(int(k)) for k in ks])

    p_x = np.exp(-lh) * (lh ** ks) / facts
    p_y = np.exp(-la) * (la ** ks) / facts
    mat = np.outer(p_x, p_y)

    # Low-score Dixon-Coles tau adjustment (clamped positive for safety)
    mat[0, 0] *= max(1e-6, 1.0 - lh * la * rho)
    mat[0, 1] *= max(1e-6, 1.0 + lh * rho)
    mat[1, 0] *= max(1e-6, 1.0 + la * rho)
    mat[1, 1] *= max(1e-6, 1.0 - rho)

    total = float(np.sum(mat))
    if total <= 0.0 or not math.isfinite(total):
        raise ValueError(f"Invalid scoreline matrix sum={total} for lh={lh}, la={la}, rho={rho}")
    mat /= total

    p_h = float(np.sum(np.tril(mat, k=-1)))
    p_d = float(np.sum(np.diag(mat)))
    p_a = float(np.sum(np.triu(mat, k=1)))

    # Round to 4 decimals with exact sum = 1.0000
    r_h = round(p_h, 4)
    r_d = round(p_d, 4)
    r_a = round(1.0 - r_h - r_d, 4)
    if r_a < 0.0:
        r_a = 0.0
        r_d = round(1.0 - r_h, 4)
    return r_h, r_d, r_a


def predict_match(
    fit: DixonColesFit,
    home_team_id: int,
    away_team_id: int,
    *,
    promoted_ids: Optional[Iterable[int]] = None,
    cfg: Optional[ModelConfig] = None,
    home_rest_days: float = 7.0,
    away_rest_days: float = 7.0,
    home_avail_share: Optional[float] = None,
    away_avail_share: Optional[float] = None,
) -> Dict[str, float | bool]:
    """Produce calibrated 1X2 probabilities and projected xG for a single fixture."""
    config = cfg or ModelConfig()
    prom_set = set(promoted_ids or ())

    lh0, la0 = fit.base_lambdas(home_team_id, away_team_id, config, prom_set)
    log_lh = math.log(lh0)
    log_la = math.log(la0)

    if config.use_rest:
        r_h_atk, r_h_def, h_fat = compute_rest_modifier(home_rest_days, config.gamma_rest)
        r_a_atk, r_a_def, a_fat = compute_rest_modifier(away_rest_days, config.gamma_rest)
    else:
        r_h_atk = r_h_def = r_a_atk = r_a_def = 0.0
        h_fat = home_rest_days < 5.0
        a_fat = away_rest_days < 5.0

    mp_h = fit.matches_played_by_team.get(home_team_id, 0)
    mp_a = fit.matches_played_by_team.get(away_team_id, 0)

    if config.use_availability:
        av_h_atk, av_h_def = compute_availability_modifier(
            home_avail_share, mp_h, config.gamma_avail, config.s_ref_avail
        )
        av_a_atk, av_a_def = compute_availability_modifier(
            away_avail_share, mp_a, config.gamma_avail, config.s_ref_avail
        )
    else:
        av_h_atk = av_h_def = av_a_atk = av_a_def = 0.0

    lh = float(math.exp(np.clip(log_lh + r_h_atk + r_a_def + av_h_atk + av_a_def, -2.5, 2.2)))
    la = float(math.exp(np.clip(log_la + r_a_atk + r_h_def + av_a_atk + av_h_def, -2.5, 2.2)))
    p_h, p_d, p_a = scoreline_probs_1x2(lh, la, fit.rho)

    return {
        "prob_home": p_h,
        "prob_draw": p_d,
        "prob_away": p_a,
        "lambda_home": round(lh, 4),
        "lambda_away": round(la, 4),
        "rho_param": round(fit.rho, 4),
        "rest_mod_home_atk": round(r_h_atk, 4),
        "rest_mod_away_atk": round(r_a_atk, 4),
        "home_fatigued": bool(h_fat),
        "away_fatigued": bool(a_fat),
        "avail_mod_home_atk": round(av_h_atk, 4),
        "avail_mod_away_atk": round(av_a_atk, 4),
        "is_cold_start": bool(mp_h < 3 or mp_a < 3),
    }


def compute_tactical_clashes(
    home_profile: Dict[str, float],
    away_profile: Dict[str, float],
) -> Tuple[float, float, float, float, float]:
    """Compute the 4 honest directional clash deltas & composite tactical_delta (Spec 010 Sec 2B)."""
    chance = (
        float(home_profile["idx_attacking_threat"]) - float(away_profile["idx_defensive_solidity"])
    ) - (
        float(away_profile["idx_attacking_threat"]) - float(home_profile["idx_defensive_solidity"])
    )
    finish = (
        float(home_profile["idx_finishing_accuracy"]) - float(away_profile["idx_shot_suppression"])
    ) - (
        float(away_profile["idx_finishing_accuracy"]) - float(home_profile["idx_shot_suppression"])
    )
    territory = (
        float(home_profile["idx_territorial_pressure"]) - float(away_profile["idx_territory_resistance"])
    ) - (
        float(away_profile["idx_territorial_pressure"]) - float(home_profile["idx_territory_resistance"])
    )
    discipline = float(home_profile["idx_discipline"]) - float(away_profile["idx_discipline"])

    tactical_delta = 0.40 * chance + 0.25 * finish + 0.25 * territory + 0.10 * discipline
    return (
        round(chance, 2),
        round(finish, 2),
        round(territory, 2),
        round(discipline, 2),
        round(tactical_delta, 2),
    )


def build_match_observations_from_raw_stats(
    rows: Sequence[Dict],
) -> List[MatchObservation]:
    """Pair home/away rows from public.match_raw_stats into MatchObservation list."""
    by_fixture: Dict[int, Dict[bool, Dict]] = {}
    for r in rows:
        fid = int(r["fixture_id"])
        is_home = bool(r["is_home"])
        by_fixture.setdefault(fid, {})[is_home] = r

    observations: List[MatchObservation] = []
    for fid, pair in by_fixture.items():
        if True not in pair or False not in pair:
            continue
        hr = pair[True]
        ar = pair[False]
        if hr.get("goals") is None or ar.get("goals") is None:
            continue
        raw_date = str(hr["match_date"]).strip()
        if raw_date.endswith("Z"):
            raw_date = raw_date[:-1] + "+00:00"
        dt = datetime.fromisoformat(raw_date)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)

        def _opt_float(v):
            return float(v) if v is not None else None

        def _opt_int(v):
            return int(v) if v is not None else None

        observations.append(
            MatchObservation(
                fixture_id=fid,
                match_date=dt,
                home_team_id=int(hr["team_id"]),
                away_team_id=int(ar["team_id"]),
                home_goals=int(hr["goals"]),
                away_goals=int(ar["goals"]),
                season=str(hr.get("season") or ""),
                home_xg=_opt_float(hr.get("expected_goals")),
                away_xg=_opt_float(ar.get("expected_goals")),
                home_xga=_opt_float(hr.get("expected_goals_conceded")),
                away_xga=_opt_float(ar.get("expected_goals_conceded")),
                home_shots=_opt_int(hr.get("shots_total")),
                away_shots=_opt_int(ar.get("shots_total")),
                home_sot=_opt_int(hr.get("shots_on_target")),
                away_sot=_opt_int(ar.get("shots_on_target")),
            )
        )

    observations.sort(key=lambda m: (m.match_date, m.fixture_id))
    return observations
