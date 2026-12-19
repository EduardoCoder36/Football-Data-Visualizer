"""Canonical Premier League team mapping keyed strictly on ``public.teams.id``.

CRITICAL: Never join on ``public.teams.tla`` — both Manchester City FC (id=65)
and Manchester United FC (id=66) share ``tla = 'MAN'``.

All external lookups fail loudly via ``UnmappedTeamError``. Fuzzy matching and
silent row skipping are strictly forbidden.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Tuple


class UnmappedTeamError(KeyError):
    """Raised when an external team ID or name is absent from the canonical map."""


@dataclass(frozen=True)
class CanonicalTeam:
    fd_id: int
    fd_name: str
    fpl_id: int
    fpl_name: str
    fpl_short_name: str
    csv_name: str
    is_promoted_2026_27: bool = False


# Verified 2026/27 Premier League Canonical Map (20 / 20 clubs) — Spec 010
PL_2026_27_TEAMS: Tuple[CanonicalTeam, ...] = (
    CanonicalTeam(1044, "AFC Bournemouth", 3, "Bournemouth", "BOU", "Bournemouth", False),
    CanonicalTeam(57, "Arsenal FC", 1, "Arsenal", "ARS", "Arsenal", False),
    CanonicalTeam(58, "Aston Villa FC", 2, "Aston Villa", "AVL", "Aston Villa", False),
    CanonicalTeam(402, "Brentford FC", 4, "Brentford", "BRE", "Brentford", False),
    CanonicalTeam(397, "Brighton & Hove Albion FC", 5, "Brighton", "BHA", "Brighton", False),
    CanonicalTeam(61, "Chelsea FC", 6, "Chelsea", "CHE", "Chelsea", False),
    CanonicalTeam(1076, "Coventry City FC", 7, "Coventry City", "COV", "Coventry", True),
    CanonicalTeam(354, "Crystal Palace FC", 8, "Crystal Palace", "CRY", "Crystal Palace", False),
    CanonicalTeam(62, "Everton FC", 9, "Everton", "EVE", "Everton", False),
    CanonicalTeam(63, "Fulham FC", 10, "Fulham", "FUL", "Fulham", False),
    CanonicalTeam(322, "Hull City AFC", 11, "Hull City", "HUL", "Hull", True),
    CanonicalTeam(349, "Ipswich Town FC", 12, "Ipswich Town", "IPS", "Ipswich", True),
    CanonicalTeam(341, "Leeds United FC", 13, "Leeds", "LEE", "Leeds", False),
    CanonicalTeam(64, "Liverpool FC", 14, "Liverpool", "LIV", "Liverpool", False),
    CanonicalTeam(65, "Manchester City FC", 15, "Man City", "MCI", "Man City", False),
    CanonicalTeam(66, "Manchester United FC", 16, "Man Utd", "MUN", "Man United", False),
    CanonicalTeam(67, "Newcastle United FC", 17, "Newcastle", "NEW", "Newcastle", False),
    CanonicalTeam(351, "Nottingham Forest FC", 18, "Nott'm Forest", "NFO", "Nott'm Forest", False),
    CanonicalTeam(71, "Sunderland AFC", 20, "Sunderland", "SUN", "Sunderland", False),
    CanonicalTeam(73, "Tottenham Hotspur FC", 19, "Spurs", "TOT", "Tottenham", False),
)

BY_FD_ID: Dict[int, CanonicalTeam] = {t.fd_id: t for t in PL_2026_27_TEAMS}
BY_FPL_ID: Dict[int, CanonicalTeam] = {t.fpl_id: t for t in PL_2026_27_TEAMS}
BY_CSV_NAME: Dict[str, CanonicalTeam] = {t.csv_name: t for t in PL_2026_27_TEAMS}
BY_FD_NAME: Dict[str, CanonicalTeam] = {t.fd_name: t for t in PL_2026_27_TEAMS}

# Sanity assertions at import time so duplicates/missing clubs fail immediately.
assert len(PL_2026_27_TEAMS) == 20, "Expected exactly 20 PL 2026/27 clubs"
assert len(BY_FD_ID) == 20, "Duplicate fd_id in canonical map"
assert len(BY_FPL_ID) == 20, "Duplicate fpl_id in canonical map"
assert len(BY_CSV_NAME) == 20, "Duplicate csv_name in canonical map"

# Separate map of relegated/historical PL clubs appearing in 2023/24–2025/26
# Football-Data.co.uk CSVs (for offline backtesting only). Kept isolated from
# the strict 20-club live 2026/27 lookup tables above.
HISTORICAL_CSV_TO_FD_ID: Dict[str, int] = {
    **{t.csv_name: t.fd_id for t in PL_2026_27_TEAMS},
    "Burnley": 328,
    "Leicester": 338,
    "Luton": 389,
    "Sheffield United": 356,
    "Southampton": 340,
    "West Ham": 563,
    "Wolves": 76,
}


def get_team_by_fd_id(fd_id: int) -> CanonicalTeam:
    if fd_id not in BY_FD_ID:
        raise UnmappedTeamError(
            f"Unmapped football-data.org team id={fd_id!r} for 2026/27 PL. "
            "Add it explicitly to scripts/team_mapping.py before ingesting."
        )
    return BY_FD_ID[fd_id]


def get_team_by_fpl_id(fpl_id: int) -> CanonicalTeam:
    if fpl_id not in BY_FPL_ID:
        raise UnmappedTeamError(
            f"Unmapped FPL team id={fpl_id!r} for 2026/27 PL. "
            "Add it explicitly to scripts/team_mapping.py before ingesting."
        )
    return BY_FPL_ID[fpl_id]


def get_team_by_csv_name(csv_name: str) -> CanonicalTeam:
    cleaned = (csv_name or "").strip()
    if cleaned not in BY_CSV_NAME:
        raise UnmappedTeamError(
            f"Unmapped Football-Data.co.uk team name={csv_name!r} for 2026/27 PL. "
            "Add it explicitly to scripts/team_mapping.py before ingesting."
        )
    return BY_CSV_NAME[cleaned]


def get_historical_fd_id_by_csv_name(csv_name: str) -> int:
    cleaned = (csv_name or "").strip()
    if cleaned not in HISTORICAL_CSV_TO_FD_ID:
        raise UnmappedTeamError(
            f"Unmapped historical Football-Data.co.uk team name={csv_name!r}. "
            "Add it explicitly to HISTORICAL_CSV_TO_FD_ID in scripts/team_mapping.py."
        )
    return HISTORICAL_CSV_TO_FD_ID[cleaned]


def validate_fpl_teams_payload(fpl_teams: list[dict]) -> None:
    """Verify every FPL bootstrap team maps cleanly to our 20 canonical clubs."""
    seen_ids = set()
    for row in fpl_teams:
        tid = int(row["id"])
        get_team_by_fpl_id(tid)
        seen_ids.add(tid)
    missing = set(BY_FPL_ID.keys()) - seen_ids
    if missing:
        raise UnmappedTeamError(
            f"FPL bootstrap payload is missing canonical fpl_id(s): {sorted(missing)}"
        )
