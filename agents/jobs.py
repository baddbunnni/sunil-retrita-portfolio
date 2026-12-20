"""Job scout: pulls roles from free job APIs and scores them against Sunil's skills.

Sources (all free, all official APIs or feeds meant for reuse):
  * Remotive, Jobicy, Himalayas and Remote OK public APIs (remote roles open to the UK)
  * Arbeitnow public API (Europe, some UK)
  * Company job boards with open APIs (Greenhouse, Lever, Ashby), listed in config.JOB_COMPANIES
  * Reed API (UK, around Birmingham) if REED_API_KEY is set. Free key: reed.co.uk/developers/jobseeker
  * Adzuna API (UK-wide, incl. Birmingham) if ADZUNA_APP_ID and ADZUNA_APP_KEY are set.
    A free key comes from developer.adzuna.com.
Every listing links to the original job post, which is how these APIs ask to be credited.
"""
from __future__ import annotations

import html
import os
import re
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import quote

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


def region(location: str) -> str:
    loc = location.lower()
    if "birmingham" in loc or "west midlands" in loc or "solihull" in loc or "coventry" in loc or "wolverhampton" in loc:
        return "Birmingham"
    if "remote" in loc:
        return "Remote"
    if "london" in loc:
        return "London"
    return "UK"


def level(title: str) -> str | None:
    t = f" {title.lower()} "
    if re.search(r"\b(graduate|grad|entry[- ]level|trainee|apprentice|intern|internship|placement)\b", t):
        return "Graduate"
    if re.search(r"\b(junior|jr|associate)\b", t):
        return "Junior"
    if re.search(r"\b(senior|sr|staff|principal|lead|head|director|vp|manager)\b", t):
        return "Senior"
    return None


def score(title: str, text: str, location: str, cv_skills: list[str], dislikes: dict | None = None) -> tuple[int, list[str]]:
    blob = f" {title} {title} {text} ".lower()
    t = f" {title.lower()} "
    has = lambda kw, where=blob: re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", where)  # noqa: E731
    reasons = []
    if cv_skills:
        hits = [s for s in cv_skills if has(s)]
        pts = 15 + min(40, 4 * len(hits))
        if hits:
            reasons.append("Matches your CV: " + ", ".join(config.skill_label(h) for h in hits[:4]))
    else:
        pts, why = 25, []
        for kw, p in config.JOB_SKILLS.items():
            if kw in blob:
                pts += p
                why.append(kw.strip().title())
        pts = min(pts, 70)
        if why:
            reasons.append("Matches " + ", ".join(why[:3]))
    # The title has to be the right kind of job, not just mention a skill in the small print.
    if any(has(w, t) for w in config.JOB_TITLE_WORDS):
        pts += 10
    else:
        pts -= 25
    # Seniority: one firm penalty for senior, lead and manager titles, plus extra for the very top.
    if level(title) == "Senior":
        pts -= 35
        reasons.append("Senior role")
    for kw, p in config.JOB_PENALTIES.items():
        if kw in t:
            pts += p
    bonus = max((p for kw, p in config.JOB_LEVEL_BONUS.items() if has(kw, t)), default=0)
    if bonus:
        pts += bonus
        reasons.append("Right level for you")
    years = [int(n) for n in re.findall(r"(\d{1,2})\s*\+?\s*(?:years|yrs)[^.]{0,40}experience", text.lower()) if int(n) < 30]
    if years and min(years) > config.JOB_YEARS_LIMIT:
        pts -= 15
        reasons.append(f"Asks for {min(years)}+ years")
    loc = location.lower()
    place = max((p for kw, p in config.JOB_PLACES.items() if kw in loc), default=0)
    pts += place
    if place >= 10:
        reasons.append(f"Location: {location}")
    if dislikes:
        bad = [w for w in dislikes.get("words", ()) if has(w, t)]
        if bad:
            pts -= min(20, 10 * len(bad))
            reasons.append(f"You often hide {bad[0]} roles")
    return max(0, min(99, pts)), reasons


def learn_dislikes(db: DB) -> dict:
    """Title words that keep turning up in roles you hid, and never in ones you saved or applied for."""
    try:
        marks = db.select("item_status", "select=item_key,status,title&kind=eq.job&limit=2000")
    except RuntimeError:
        return {}
    keep = {m["item_key"] for m in marks if m["status"] in ("saved", "applied")}
    words = lambda s: set(re.findall(r"[a-z][a-z+#.]{2,}", (s or "").lower())) - config.JOB_GENERIC_WORDS  # noqa: E731
    hidden, liked = {}, set()
    for m in marks:
        if m["status"] == "hidden":
            for w in words(m.get("title")):
                hidden[w] = hidden.get(w, 0) + 1
        else:
            liked |= words(m.get("title"))
    return {"words": [w for w, n in hidden.items() if n >= 3 and w not in liked], "keep": keep}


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


UK_WORDS = ("united kingdom", "uk", "england", "scotland", "wales", "britain", "gb", "birmingham", "west midlands", "london",
            "manchester", "leeds", "bristol", "coventry", "nottingham", "edinburgh", "glasgow", "cambridge", "oxford")
REMOTE_OK_FOR_UK = ("uk", "united kingdom", "europe", "emea", "worldwide", "anywhere", "global", "gmt", "cet")


def _has(words: tuple[str, ...], text: str) -> bool:
    t = f" {text.lower()} "
    return any(re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", t) for w in words)


def open_to_uk(location: str, remote: bool = False) -> bool:
    """In the UK, or remote and open to people in the UK."""
    loc = location or ""
    if _has(UK_WORDS, loc):
        return True
    return (remote or "remote" in loc.lower()) and (not loc.strip() or loc.strip().lower() == "remote" or _has(REMOTE_OK_FOR_UK, loc))


def iso_date(v) -> str | None:
    if v in (None, ""):
        return None
    if isinstance(v, (int, float)):
        return datetime.fromtimestamp(v / 1000 if v > 1e11 else v, timezone.utc).isoformat()
    s = str(v)
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})$", s)  # Reed: dd/mm/yyyy
    if m:
        return f"{m[3]}-{m[2]}-{m[1]}T00:00:00+00:00"
    return s


def age_days(posted) -> float | None:
    """Days since a job was posted, or None when the date can't be read."""
    if not posted:
        return None
    s = str(posted).strip()
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00").replace(" ", "T", 1) if re.match(r"\d{4}-\d{2}-\d{2}", s) else "x")
    except ValueError:
        try:
            d = parsedate_to_datetime(s)
        except (TypeError, ValueError):
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - d).total_seconds() / 86400


def money(lo, hi, cur: str = "£") -> str | None:
    try:
        lo, hi = float(lo or 0), float(hi or 0)
    except (TypeError, ValueError):
        return None
    if lo and hi and lo != hi:
        return f"{cur}{round(lo / 1000)}–{round(hi / 1000)}k"
    return f"{cur}{round((lo or hi) / 1000)}k" if (lo or hi) >= 1000 else None


def jobicy(run) -> list[dict]:
    out = []
    for industry in ("data-science", "dev", "business"):
        try:
            data = http_get("https://jobicy.com/api/v2/remote-jobs", params={"count": 50, "geo": "uk", "industry": industry}).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Jobicy: {e}")
            return out
        for j in data.get("jobs", []):
            cur = {"GBP": "£", "EUR": "€", "USD": "$"}.get(j.get("salaryCurrency") or "", "")
            out.append({"url": j.get("url", ""), "title": j.get("jobTitle", ""), "company": j.get("companyName"),
                        "location": f"Remote ({j.get('jobGeo') or 'UK'})".replace("  ", " "),
                        "salary": money(j.get("annualSalaryMin"), j.get("annualSalaryMax"), cur) if cur else None,
                        "posted_at": j.get("pubDate"), "text": j.get("jobDescription", ""), "source": "Jobicy"})
    return out


def himalayas(run) -> list[dict]:
    out = []
    for q in config.JOB_SEARCHES[:4]:
        try:
            data = http_get("https://himalayas.app/jobs/api/search", params={"q": q, "country": "GB", "sort": "recent"}).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Himalayas: {e}")
            return out
        for j in data.get("jobs", []):
            places = j.get("locationRestrictions") or []
            where = "UK" if "United Kingdom" in places and len(places) < 4 else ("Europe" if "United Kingdom" in places else "Worldwide")
            out.append({"url": j.get("applicationLink") or j.get("guid") or "", "title": j.get("title", ""), "company": j.get("companyName"),
                        "location": f"Remote ({where})", "salary": money(j.get("minSalary"), j.get("maxSalary"), {"GBP": "£", "EUR": "€", "USD": "$"}.get(j.get("currency") or "", "")) if j.get("currency") else None,
                        "posted_at": iso_date(j.get("pubDate")), "text": j.get("description") or j.get("excerpt", ""), "source": "Himalayas"})
        time.sleep(1)
    return out


def remoteok(run) -> list[dict]:
    try:
        data = http_get("https://remoteok.com/api").json()
    except Exception as e:  # noqa: BLE001
        run.warn(f"Remote OK: {e}")
        return []
    out = []
    for j in data[1:] if isinstance(data, list) else []:  # the first item is the API's legal notice
        loc = j.get("location") or ""
        if loc and not _has(REMOTE_OK_FOR_UK + UK_WORDS, loc):
            continue
        out.append({"url": j.get("url", ""), "title": j.get("position", ""), "company": j.get("company"),
                    "location": f"Remote ({loc or 'Worldwide'})", "salary": money(j.get("salary_min"), j.get("salary_max"), "$"),
                    "posted_at": j.get("date"), "text": f"{j.get('description', '')} {' '.join(j.get('tags') or [])}", "source": "Remote OK"})
    return out


def reed(run) -> list[dict]:
    key = os.environ.get("REED_API_KEY", "").strip()
    if not key:
        return []
    out = []
    for q in config.JOB_REED_SEARCHES:
        try:
            data = http_get("https://www.reed.co.uk/api/1.0/search", auth=(key, ""), params={
                "keywords": q, "locationName": "Birmingham", "distanceFromLocation": config.JOB_REED_DISTANCE, "resultsToTake": 100}).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Reed: {str(e).split('?')[0]}")
            return out
        for j in data.get("results", []):
            out.append({"url": j.get("jobUrl", ""), "title": j.get("jobTitle", ""), "company": j.get("employerName"),
                        "location": j.get("locationName") or "Birmingham", "salary": money(j.get("minimumSalary"), j.get("maximumSalary")),
                        "posted_at": iso_date(j.get("date")), "text": j.get("jobDescription", ""), "source": "Reed"})
    return out


CHECKED: set[str] = set()  # company pages that answered this run, even with no UK roles


def company_boards(run) -> list[dict]:
    """Open job-board APIs that companies publish for their own careers pages."""
    out = []
    for board, companies in config.JOB_COMPANIES.items():
        for slug, name in companies.items():
            try:
                if board == "greenhouse":
                    jobs = http_get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs", params={"content": "true"}).json().get("jobs", [])
                    rows = [(j.get("absolute_url"), j.get("title"), (j.get("location") or {}).get("name", ""), False,
                             j.get("first_published") or j.get("updated_at"), html.unescape(j.get("content") or "")) for j in jobs]
                elif board == "lever":
                    jobs = http_get(f"https://api.lever.co/v0/postings/{slug}", params={"mode": "json"}).json()
                    rows = [(j.get("hostedUrl"), j.get("text"), " / ".join((j.get("categories") or {}).get("allLocations") or [(j.get("categories") or {}).get("location") or ""]),
                             j.get("workplaceType") == "remote", j.get("createdAt"), j.get("descriptionPlain") or "") for j in jobs]
                else:
                    jobs = http_get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}").json().get("jobs", [])
                    rows = [(j.get("jobUrl"), j.get("title"), " / ".join([j.get("location") or ""] + [x.get("location", "") for x in j.get("secondaryLocations") or []]),
                             bool(j.get("isRemote")), j.get("publishedAt"), j.get("descriptionPlain") or "") for j in jobs if j.get("isListed", True)]
            except Exception as e:  # noqa: BLE001
                run.warn(f"{name} careers: {e}")
                continue
            CHECKED.add(f"{name} careers")
            for url, title, loc, remote, posted, text in rows:
                if not url or not title or not open_to_uk(loc, remote):
                    continue
                out.append({"url": url, "title": title, "company": name, "location": (loc or "Remote")[:120], "salary": None,
                            "posted_at": iso_date(posted), "text": text, "source": f"{name} careers"})
            time.sleep(0.5)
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
        dislikes = learn_dislikes(db)
        try:  # the CV tailor reads job descriptions (column added by migration 007)
            db.select("job_items", "select=description&limit=1")
            keep_text = True
        except RuntimeError:
            keep_text = False
        # Direct company and UK sources first, so their links win when a job board repeats a role.
        sources = [company_boards, reed, adzuna, remotive, jobicy, himalayas, remoteok, arbeitnow]
        found, counts = [], {}
        for src in sources:
            got = src(run)
            found += got
            if got:
                counts[got[0]["source"].replace(" careers", "") if src is not company_boards else "Company pages"] = len(got)
        rows, skipped_lang, old, seen, dropped = {}, 0, 0, set(), []
        for j in found:
            if not (j["url"] or "").startswith("https://") or not j["title"]:
                continue
            same = (re.sub(r"[^a-z0-9]", "", j["title"].lower()), re.sub(r"[^a-z0-9]", "", (j.get("company") or "").lower()))
            if same in seen:
                continue
            seen.add(same)
            title = clean(j["title"], 160)
            text = clean(j.pop("text"), 6000)
            if needs_other_language(title, text):
                skipped_lang += 1
                continue
            age = age_days(j.get("posted_at"))
            if age is not None and age > config.JOB_MAX_AGE_DAYS:
                old += 1
                if j["url"] not in dislikes.get("keep", ()):
                    dropped.append(j["url"])
                continue
            s, reasons = score(title, text, j["location"] or "", cv_skills, dislikes)
            if s < config.JOB_MIN_SCORE:
                if j["url"] not in dislikes.get("keep", ()):
                    dropped.append(j["url"])
                continue
            tags = [region(j["location"] or "")] + ([lv] if (lv := level(title)) else [])
            rows[j["url"]] = {**j, "title": title, "score": s, "reasons": reasons, "tags": tags}
            if keep_text:
                rows[j["url"]]["description"] = text[:6000]
        if rows:
            db.upsert("job_items", list(rows.values()), "url")
        # Filled or expired roles leave the list too: ones a company's careers page no longer shows (those pages
        # list every open role; job boards only return the top results of a search), and anything posted more
        # than JOB_MAX_AGE_DAYS ago. Saved and applied roles stay.
        listed = {j["url"] for j in found}
        cutoff = datetime.fromtimestamp(time.time() - config.JOB_MAX_AGE_DAYS * 86400, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        for r in db.select("job_items", "select=url,source,posted_at&limit=5000"):
            gone = r.get("source") in CHECKED and r["url"] not in listed
            stale = bool(r.get("posted_at")) and r["posted_at"] < cutoff
            if (gone or stale) and r["url"] not in dislikes.get("keep", ()):
                dropped.append(r["url"])
        dropped = list(dict.fromkeys(dropped))
        # Roles that no longer make the cut (stricter scoring, or you hid similar ones) leave the list.
        for i in range(0, len(dropped), 40):
            quoted = ",".join('"' + u.replace('"', '') + '"' for u in dropped[i:i + 40])
            db.delete("job_items", f"url=in.({quote(quoted, safe='')})")
        top = max((r["score"] for r in rows.values()), default=0)
        run.items = len(rows)
        basis = "your CV" if cv_skills else "default keywords (upload your CV in Settings)"
        run.summary = (f"{len(rows)} matches from {len(found)} roles ({', '.join(f'{k} {v}' for k, v in counts.items())}), scored on {basis}"
                       + (f"; {skipped_lang} skipped for needing another language" if skipped_lang else "")
                       + (f"; {old} older than {config.JOB_MAX_AGE_DAYS} days skipped" if old else "")
                       + (f"; best match {top}." if rows else "."))


if __name__ == "__main__":
    main()
