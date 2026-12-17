"""Job scout: pulls roles from free job APIs and scores them against Sunil's skills.

Sources (all free):
  * Remotive public API (remote roles)
  * Arbeitnow public API (Europe, some UK)
  * Adzuna API (UK-wide, incl. Birmingham) if ADZUNA_APP_ID and ADZUNA_APP_KEY are set.
    A free key comes from developer.adzuna.com.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

import config
from common import DB, agent_run, clean, http_get


def score(title: str, text: str, location: str) -> tuple[int, list[str]]:
    blob = f" {title} {title} {text} ".lower()
    pts, why = 30, []
    for kw, p in config.JOB_SKILLS.items():
        if kw in blob:
            pts += p
            if len(why) < 3:
                why.append(kw.strip().title() if len(kw) > 3 else kw.strip().upper())
    for kw, p in config.JOB_PENALTIES.items():
        if kw in f" {title.lower()} ":
            pts += p
    loc = location.lower()
    place = max((p for kw, p in config.JOB_PLACES.items() if kw in loc), default=0)
    pts += place
    reasons = []
    if why:
        reasons.append("Matches " + ", ".join(why))
    if place >= 10:
        reasons.append(f"Location: {location}")
    return max(0, min(99, pts)), reasons


def remotive(run) -> list[dict]:
    out = []
    for q in config.JOB_SEARCHES[:3]:
        try:
            data = http_get("https://remotive.com/api/remote-jobs", params={"search": q, "limit": 50}).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Remotive: {e}")
            return out
        for j in data.get("jobs", []):
            loc = j.get("candidate_required_location") or "Remote"
            if not any(k in loc.lower() for k in ("uk", "united kingdom", "europe", "worldwide", "anywhere", "emea")):
                continue
            out.append({"url": j.get("url", ""), "title": j.get("title", ""), "company": j.get("company_name"),
                        "location": f"Remote ({loc})", "salary": j.get("salary") or None,
                        "posted_at": j.get("publication_date"), "text": j.get("description", ""), "source": "Remotive"})
    return out


def arbeitnow(run) -> list[dict]:
    try:
        data = http_get("https://www.arbeitnow.com/api/job-board-api").json()
    except Exception as e:  # noqa: BLE001
        run.warn(f"Arbeitnow: {e}")
        return []
    out = []
    for j in data.get("data", []):
        loc = j.get("location") or ""
        if not (j.get("remote") or "united kingdom" in loc.lower() or "uk" in loc.lower()):
            continue
        ts = j.get("created_at")
        out.append({"url": j.get("url", ""), "title": j.get("title", ""), "company": j.get("company_name"),
                    "location": ("Remote" if j.get("remote") else loc) or "Remote", "salary": None,
                    "posted_at": datetime.fromtimestamp(ts, timezone.utc).isoformat() if ts else None,
                    "text": j.get("description", ""), "source": "Arbeitnow"})
    return out


def adzuna(run) -> list[dict]:
    app_id, key = os.environ.get("ADZUNA_APP_ID"), os.environ.get("ADZUNA_APP_KEY")
    if not app_id or not key:
        return []
    out = []
    for q, where in (("machine learning", "Birmingham"), ("data analyst", "Birmingham"), ("artificial intelligence", "Birmingham"), ("fintech python", "UK")):
        try:
            data = http_get("https://api.adzuna.com/v1/api/jobs/gb/search/1", params={
                "app_id": app_id, "app_key": key, "what": q, "where": where, "distance": 40,
                "results_per_page": 30, "max_days_old": 10, "content-type": "application/json"}).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Adzuna: {str(e).split('?')[0]}")  # never print the key
            return out
        for j in data.get("results", []):
            lo, hi = j.get("salary_min"), j.get("salary_max")
            sal = f"£{round(lo / 1000)}–{round(hi / 1000)}k" if lo and hi and lo != hi else (f"£{round(lo / 1000)}k" if lo else None)
            out.append({"url": j.get("redirect_url", ""), "title": j.get("title", ""),
                        "company": (j.get("company") or {}).get("display_name"),
                        "location": (j.get("location") or {}).get("display_name", where), "salary": sal,
                        "posted_at": j.get("created"), "text": j.get("description", ""), "source": "Adzuna"})
    return out


def main() -> None:
    db = DB()
    with agent_run(db, "jobs") as run:
        found = remotive(run) + arbeitnow(run) + adzuna(run)
        rows = {}
        for j in found:
            if not j["url"].startswith("https://") or not j["title"]:
                continue
            title = clean(j["title"], 160)
            s, reasons = score(title, clean(j.pop("text"), 4000), j["location"] or "")
            if s < config.JOB_MIN_SCORE:
                continue
            rows[j["url"]] = {**j, "title": title, "score": s, "reasons": reasons, "tags": []}
        if rows:
            db.upsert("job_items", list(rows.values()), "url")
        top = max((r["score"] for r in rows.values()), default=0)
        run.items = len(rows)
        run.summary = f"{len(rows)} matches from {len(found)} roles checked" + (f"; best match scores {top}." if rows else ".")


if __name__ == "__main__":
    main()
