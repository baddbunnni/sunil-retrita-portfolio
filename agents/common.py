"""Shared helpers: Supabase REST calls, run logging and phone alerts.

Secrets come from environment variables set by GitHub Actions:
  SUPABASE_URL                 your project URL
  SUPABASE_SERVICE_ROLE_KEY    the secret key (only ever stored in GitHub secrets)
  NTFY_TOPIC                   optional: a long random ntfy.sh topic for phone alerts
"""
from __future__ import annotations

import html
import os
import re
import sys
import traceback
from contextlib import contextmanager
from datetime import datetime, timezone
from urllib.parse import urlsplit

import requests

UA = "Mozilla/5.0 (personal-dashboard-agent; low-volume reader)"
TIMEOUT = 25

_session = requests.Session()
_session.headers["User-Agent"] = UA


def http_get(url: str, **kw) -> requests.Response:
    r = _session.get(url, timeout=TIMEOUT, **kw)
    r.raise_for_status()
    return r


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean(text: str | None, limit: int = 280) -> str:
    """Strip HTML and squash whitespace; cut to a sentence-ish length."""
    if not text:
        return ""
    t = html.unescape(re.sub(r"<[^>]+>", " ", text))
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > limit:
        t = t[:limit].rsplit(" ", 1)[0] + "…"
    return t


class DB:
    def __init__(self) -> None:
        raw = os.environ.get("SUPABASE_URL", "").strip()
        parts = urlsplit(raw)
        url = f"{parts.scheme}://{parts.netloc}" if parts.scheme and parts.netloc else ""  # drop any /rest/v1 path
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        if not url or not key:
            sys.exit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (GitHub secrets).")
        self.root = url
        self.base = f"{url}/rest/v1"
        self.h = {"apikey": key, "Content-Type": "application/json"}
        if key.startswith("eyJ"):  # legacy JWT-style service_role key
            self.h["Authorization"] = f"Bearer {key}"

    def _req(self, method: str, path: str, **kw) -> requests.Response:
        headers = {**self.h, **kw.pop("headers", {})}
        r = requests.request(method, f"{self.base}/{path}", headers=headers, timeout=TIMEOUT, **kw)
        if r.status_code >= 400:
            raise RuntimeError(f"Supabase {method} {path.split('?')[0]} failed: {r.status_code} {r.text[:300]}")
        return r

    def select(self, table: str, query: str = "") -> list[dict]:
        return self._req("GET", f"{table}?{query}").json()

    def insert(self, table: str, row: dict) -> dict:
        r = self._req("POST", table, json=row, headers={"Prefer": "return=representation"})
        return r.json()[0]

    def upsert(self, table: str, rows: list[dict], on_conflict: str) -> None:
        for i in range(0, len(rows), 200):
            self._req("POST", f"{table}?on_conflict={on_conflict}", json=rows[i:i + 200],
                      headers={"Prefer": "resolution=merge-duplicates,return=minimal"})

    def update(self, table: str, query: str, values: dict) -> None:
        self._req("PATCH", f"{table}?{query}", json=values, headers={"Prefer": "return=minimal"})

    def storage_list(self, bucket: str) -> list[dict]:
        r = requests.post(f"{self.root}/storage/v1/object/list/{bucket}", headers=self.h, timeout=TIMEOUT,
                          json={"prefix": "", "limit": 20, "sortBy": {"column": "updated_at", "order": "desc"}})
        if r.status_code >= 400:
            raise RuntimeError(f"Storage list failed: {r.status_code} {r.text[:200]}")
        return [o for o in r.json() if o.get("id")]  # folders have no id

    def storage_get(self, bucket: str, name: str) -> bytes:
        r = requests.get(f"{self.root}/storage/v1/object/{bucket}/{name}", headers=self.h, timeout=60)
        if r.status_code >= 400:
            raise RuntimeError(f"Storage download failed: {r.status_code}")
        return r.content

    def storage_put(self, bucket: str, name: str, data: bytes, content_type: str) -> None:
        r = requests.post(f"{self.root}/storage/v1/object/{bucket}/{name}", data=data, timeout=60,
                          headers={**self.h, "Content-Type": content_type, "x-upsert": "true"})
        if r.status_code >= 400:
            raise RuntimeError(f"Storage upload failed: {r.status_code} {r.text[:200]}")

    def storage_delete(self, bucket: str, names: list[str]) -> None:
        if names:
            requests.delete(f"{self.root}/storage/v1/object/{bucket}", headers=self.h, json={"prefixes": names}, timeout=30)

    def delete(self, table: str, query: str) -> None:
        self._req("DELETE", f"{table}?{query}", headers={"Prefer": "return=minimal"})


class Run:
    def __init__(self) -> None:
        self.summary = ""
        self.items = 0
        self.warnings: list[str] = []

    def warn(self, msg: str) -> None:
        print("warning:", msg)
        self.warnings.append(msg)


@contextmanager
def agent_run(db: DB, agent: str):
    """Logs a run row: 'running' at the start, then 'done' or 'error'."""
    row = db.insert("agent_runs", {"agent": agent, "status": "running"})
    run = Run()
    try:
        yield run
    except Exception as e:  # noqa: BLE001 - record any failure, then fail the job
        traceback.print_exc()
        db.update("agent_runs", f"id=eq.{row['id']}", {
            "status": "error", "finished_at": now_iso(), "error": clean(str(e), 300), "items_found": run.items})
        raise
    summary = run.summary
    if run.warnings:
        summary += f" ({len(run.warnings)} source{'s' if len(run.warnings) > 1 else ''} skipped)"
    db.update("agent_runs", f"id=eq.{row['id']}", {
        "status": "done", "finished_at": now_iso(), "summary": summary, "items_found": run.items})
    print(summary)


def notify(title: str, message: str, url: str | None = None, priority: str = "default") -> None:
    """Free phone push through ntfy.sh, only if NTFY_TOPIC is set. Never fails the run."""
    topic = os.environ.get("NTFY_TOPIC", "").strip()
    if not topic:
        return
    headers = {"Title": title.encode("utf-8"), "Priority": priority, "Tags": "bell"}
    if url and url.startswith("https://"):
        headers["Click"] = url
    try:
        requests.post(f"https://ntfy.sh/{topic}", data=message.encode("utf-8"), headers=headers, timeout=15)
    except requests.RequestException as e:
        print("ntfy failed:", e)
