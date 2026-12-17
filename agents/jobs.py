"""Job scout: pulls roles from free job APIs and scores them against Sunil's skills.

Sources (all free):
  * Remotive public API (remote roles)
  * Arbeitnow public API (Europe, some UK)
  * Adzuna API (UK-wide, incl. Birmingham) if ADZUNA_APP_ID and ADZUNA_APP_KEY are set.
    A free key comes from developer.adzuna.com.
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone

import config
from common import DB, agent_run, clean, http_get
from cv import load_cv


GERMAN_WORDS = {"und", "die", "der", "das", "wir", "sie", "mit", "für", "ist", "eine", "ein", "auf", "bei", "von", "zu", "unsere", "deine", "ihre"}
LEVELS = r"(fluent|fluency|native|proficient|proficiency|business[- ]level|excellent|very good|good|strong|advanced|working knowledge)"


def needs_other_language(title: str, text: str) -> str | None:
    """Name of a non-English language the role needs, or None."""
    t = f" {title} {text} ".lower()
    if re.search(r"\((m/w/d|w/m/d|m/f/d|f/m/d|all genders)\)", t):
        return "German"
    words = re.findall(r"[a-zäöüß]+", t)
    if words and sum(w in GERMAN_WORDS for w in words) / len(words) > 0.04:
        return "German"
    for lang in config.OTHER_LANGUAGES:
        if lang in config.OK_LANGUAGES:
            continue
        if re.search(rf"{LEVELS}[^.]{{0,40}}\b{lang}\b", t) or re.search(rf"\b{lang}\b[^.]{{0,30}}\b(required|essential|mandatory|must|is a must|c1|c2|b2|native|fluent)\b", t):
            return lang.title()
    return None


def score(title: str, text: str, location: str, cv_skills: list[str]) -> tuple[int, list[str]]:
    blob = f" {title} {title} {text} ".lower()
    has = lambda kw: re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", blob)  # noqa: E731
    reasons = []
    if cv_skills:
        hits = [s for s in cv_skills if has(s)]
        pts = 25 + min(55, 7 * len(hits))
        if hits:
            reasons.append("Matches your CV: " + ", ".join(config.skill_label(h) for h in hits[:4]))
    else:
        pts, why = 30, []
        for kw, p in config.JOB_SKILLS.items():
            if kw in blob:
                pts += p
                why.append(kw.strip().title())
        if why:
            reasons.append("Matches " + ", ".join(why[:3]))
    for kw, p in config.JOB_PENALTIES.items():
        if kw in f" {title.lower()} ":
            pts += p
    loc = location.lower()
    place = max((p for kw, p in config.JOB_PLACES.items() if kw in loc), default=0)
    pts += place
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
        _, cv_skills = load_cv(db)
        found = remotive(run) + arbeitnow(run) + adzuna(run)
        rows, skipped_lang = {}, 0
        for j in found:
            if not j["url"].startswith("https://") or not j["title"]:
                continue
            title = clean(j["title"], 160)
            text = clean(j.pop("text"), 6000)
            if needs_other_language(title, text):
                skipped_lang += 1
                continue
            s, reasons = score(title, text, j["location"] or "", cv_skills)
            if s < config.JOB_MIN_SCORE:
                continue
            rows[j["url"]] = {**j, "title": title, "score": s, "reasons": reasons, "tags": [], "description": text}
        if rows:
            db.upsert("job_items", list(rows.values()), "url")
        top = max((r["score"] for r in rows.values()), default=0)
        run.items = len(rows)
        basis = "your CV" if cv_skills else "default keywords (upload your CV in Settings)"
        run.summary = (f"{len(rows)} matches from {len(found)} roles, scored on {basis}"
                       + (f"; {skipped_lang} skipped for needing another language" if skipped_lang else "")
                       + (f"; best match {top}." if rows else "."))


if __name__ == "__main__":
    main()
