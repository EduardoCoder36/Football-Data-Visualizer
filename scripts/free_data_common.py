"""Shared HTTP retry & Supabase REST helpers for Spec 010 free-source ingesters.

Strictly £0/month dependencies (requests + python-dotenv). Zero silent fallbacks.
"""

from __future__ import annotations

import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import requests
from dotenv import load_dotenv

DEFAULT_BACKOFF_SECONDS: Tuple[int, ...] = (2, 6, 18)
DEFAULT_USER_AGENT = "SplitPitch-FreeDataIngester/1.0 (+https://github.com)"


def load_env() -> None:
    load_dotenv(".env.local")
    load_dotenv()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def parse_iso_utc(value: str) -> datetime:
    """Parse an ISO-8601 timestamp string into a timezone-aware UTC datetime."""
    cleaned = value.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def fetch_with_retry(
    url: str,
    *,
    timeout: int = 30,
    max_attempts: int = 3,
    backoff_seconds: Tuple[int, ...] = DEFAULT_BACKOFF_SECONDS,
    headers: Optional[Dict[str, str]] = None,
    session: Optional[requests.Session] = None,
) -> requests.Response:
    """HTTP GET with exponential backoff (2s, 6s, 18s) honoring Retry-After."""
    req_headers = {"User-Agent": DEFAULT_USER_AGENT, **(headers or {})}
    client = session or requests
    last_exc: Optional[Exception] = None

    for attempt in range(1, max_attempts + 1):
        try:
            resp = client.get(url, headers=req_headers, timeout=timeout)
            if resp.status_code == 429 or 500 <= resp.status_code < 600:
                if attempt == max_attempts:
                    resp.raise_for_status()
                retry_after_raw = resp.headers.get("Retry-After")
                if retry_after_raw and retry_after_raw.isdigit():
                    delay = float(retry_after_raw)
                else:
                    delay = float(backoff_seconds[min(attempt - 1, len(backoff_seconds) - 1)])
                time.sleep(delay)
                continue
            resp.raise_for_status()
            return resp
        except (requests.Timeout, requests.ConnectionError, requests.HTTPError) as exc:
            last_exc = exc
            if isinstance(exc, requests.HTTPError) and exc.response is not None:
                code = exc.response.status_code
                if code != 429 and code < 500:
                    raise
            if attempt == max_attempts:
                raise
            delay = float(backoff_seconds[min(attempt - 1, len(backoff_seconds) - 1)])
            time.sleep(delay)

    if last_exc is not None:
        raise last_exc
    raise RuntimeError(f"Failed to fetch {url} after {max_attempts} attempts")


def get_supabase_config() -> Tuple[str, str]:
    load_env()
    url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        raise RuntimeError(
            "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
        )
    return url, key


def _supabase_headers(key: str, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    base = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if extra:
        base.update(extra)
    return base


def fetch_supabase_teams() -> List[Dict[str, Any]]:
    url, key = get_supabase_config()
    resp = fetch_with_retry(
        f"{url}/rest/v1/teams?select=id,name,short_name,tla,is_promoted&limit=100",
        headers=_supabase_headers(key),
    )
    return resp.json()


def fetch_supabase_fixtures(season: str = "2026/2027", status: Optional[str] = None) -> List[Dict[str, Any]]:
    url, key = get_supabase_config()
    params = (
        f"select=id,season,matchday,home_team_id,away_team_id,"
        f"home_score,away_score,status,kickoff"
        f"&season=eq.{requests.utils.quote(season, safe='')}"
        f"&order=kickoff.asc,id.asc"
        f"&limit=1000"
    )
    if status:
        params += f"&status=eq.{requests.utils.quote(status, safe='')}"
    resp = fetch_with_retry(
        f"{url}/rest/v1/fixtures?{params}",
        headers=_supabase_headers(key),
    )
    return resp.json()


def upsert_supabase_rows(
    table: str,
    rows: List[Dict[str, Any]],
    *,
    on_conflict: str,
    chunk_size: int = 200,
    schema: str = "public",
) -> int:
    """Upsert rows into a Supabase table via PostgREST."""
    if not rows:
        return 0
    url, key = get_supabase_config()
    extra = {"Prefer": "resolution=merge-duplicates,return=minimal"}
    if schema != "public":
        extra["Content-Profile"] = schema
        extra["Accept-Profile"] = schema
    headers = _supabase_headers(key, extra)
    endpoint = f"{url}/rest/v1/{table}?on_conflict={requests.utils.quote(on_conflict, safe=',')}"
    written = 0
    for i in range(0, len(rows), chunk_size):
        chunk = rows[i : i + chunk_size]
        resp = requests.post(endpoint, headers=headers, json=chunk, timeout=30)
        resp.raise_for_status()
        written += len(chunk)
    return written


def fetch_supabase_table(
    table: str,
    query: str = "select=*&limit=1000",
    *,
    schema: str = "public",
    page_size: int = 1000,
    fetch_all: bool = False,
) -> List[Dict[str, Any]]:
    """Fetch rows from a Supabase table via PostgREST with optional pagination."""
    url, key = get_supabase_config()
    extra: Dict[str, str] = {}
    if schema != "public":
        extra["Accept-Profile"] = schema
    if not fetch_all:
        resp = fetch_with_retry(
            f"{url}/rest/v1/{table}?{query}",
            headers=_supabase_headers(key, extra),
        )
        return resp.json()

    results: List[Dict[str, Any]] = []
    offset = 0
    while True:
        paged_headers = _supabase_headers(
            key,
            {**extra, "Range-Unit": "items", "Range": f"{offset}-{offset + page_size - 1}"},
        )
        resp = fetch_with_retry(
            f"{url}/rest/v1/{table}?{query}",
            headers=paged_headers,
        )
        batch = resp.json()
        if not batch:
            break
        results.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return results


def delete_supabase_rows(
    table: str,
    match_params: Dict[str, Any],
    *,
    schema: str = "public",
) -> None:
    """Delete matching rows from a Supabase table via PostgREST."""
    url, key = get_supabase_config()
    query = "&".join(
        f"{k}=eq.{requests.utils.quote(str(v), safe='')}" for k, v in match_params.items()
    )
    extra = {"Prefer": "return=minimal"}
    if schema != "public":
        extra["Content-Profile"] = schema
        extra["Accept-Profile"] = schema
    resp = requests.delete(
        f"{url}/rest/v1/{table}?{query}",
        headers=_supabase_headers(key, extra),
        timeout=30,
    )
    resp.raise_for_status()


def table_exists_in_supabase(table: str, *, schema: str = "public") -> bool:
    """Return True if the table is exposed in PostgREST for the given schema."""
    url, key = get_supabase_config()
    extra: Dict[str, str] = {}
    if schema != "public":
        extra["Accept-Profile"] = schema
    resp = requests.get(
        f"{url}/rest/v1/{table}?select=*&limit=1",
        headers=_supabase_headers(key, extra),
        timeout=15,
    )
    if resp.status_code == 200:
        return True
    if resp.status_code in (404,):
        return False
    # PostgREST returns 404 PGRST205 when table is missing, occasionally 400/406
    body = resp.text or ""
    if "PGRST205" in body or "Could not find the table" in body:
        return False
    return resp.status_code == 200


def patch_supabase_row(
    table: str,
    match_params: Dict[str, Any],
    payload: Dict[str, Any],
) -> None:
    """PATCH an existing row in Supabase without overwriting omitted columns."""
    url, key = get_supabase_config()
    query = "&".join(
        f"{k}=eq.{requests.utils.quote(str(v), safe='')}" for k, v in match_params.items()
    )
    headers = _supabase_headers(key, {"Prefer": "return=minimal"})
    resp = requests.patch(f"{url}/rest/v1/{table}?{query}", headers=headers, json=payload, timeout=30)
    resp.raise_for_status()
