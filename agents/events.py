"""Event scout: hackathons and tech meetups in Birmingham, or online.

Sources (all free, no keys):
  - Devpost's public hackathon listing (JSON)
  - MLH's season schedule page (schema.org Event markup)
  - The home pages of a short list of Meetup groups (config.MEETUP_GROUPS), which carry
    schema.org Event data. Meetup's search and RSS URLs are off-limits in its robots.txt,
    so the agent only reads group pages.
Keeps events that are online, or in person around Birmingham, and scores them on how well
they fit applied AI, data, Python and FinTech.
"""
from __future__ import annotations

import html
import json
import re
import time
from datetime import datetime, timedelta, timezone

import config
from common import DB, agent_run, clean, http_get, notify

MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def z(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def iso(dt: datetime | None) -> str | None:
    return dt.astimezone(timezone.utc).isoformat() if dt else None


def parse_iso(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def devpost_dates(s: str) -> tuple[datetime | None, datetime | None]:
    """'Oct 27 - Dec 22, 2026', 'Dec 01 - 31, 2026', 'Dec 14, 2026 - Jan 17, 2027' -> (start, end)."""
    s = (s or "").strip()
    m = re.match(r"^([A-Za-z]{3})\w*\s+(\d{1,2})(?:,\s*(\d{4}))?\s*-\s*(?:([A-Za-z]{3})\w*\s+)?(\d{1,2}),\s*(\d{4})$", s)
    if not m:
        return None, None
    m1, d1, y1, m2, d2, y2 = m.groups()
    mo1 = MONTHS.get(m1.lower())
    mo2 = MONTHS.get((m2 or m1).lower())
    if not mo1 or not mo2:
        return None, None
    y2i = int(y2)
    y1i = int(y1) if y1 else (y2i - 1 if mo1 > mo2 else y2i)
    try:
        start = datetime(y1i, mo1, int(d1), tzinfo=timezone.utc)
        end = datetime(y2i, mo2, int(d2), 23, 59, tzinfo=timezone.utc)
    except ValueError:
        return None, None
    return start, end


def nearby(place: str | None) -> bool:
    p = (place or "").lower()
    return any(n in p for n in config.EVENT_NEARBY)


def score(ev: dict, now: datetime) -> tuple[int, list[str]]:
    text = f" {ev['title']} {' '.join(ev.get('tags') or [])} {ev.get('organiser') or ''} ".lower()
    pts, hits = 30, []
    kw = 0
    for k, p in config.EVENT_KEYWORDS.items():
        if re.search(rf"(?<![a-z]){re.escape(k.strip())}(?![a-z])", text):
            kw += p
            hits.append(k.strip())
    pts += min(kw, 45)
    if ev["kind"] == "hackathon":
        pts += 5
    if not ev["online"] and nearby(ev.get("location")):
        pts += 15
    start = parse_iso(ev.get("starts_at"))
    if start and now <= start <= now + timedelta(days=14):
        pts += 5
    return max(0, min(100, pts)), hits


def from_devpost(run, now: datetime) -> list[dict]:
    out = []
    for page in range(1, config.DEVPOST_PAGES + 1):
        try:
            data = http_get(config.DEVPOST_API, params=[("status[]", "upcoming"), ("status[]", "open"), ("page", page)]).json()
        except Exception as e:  # noqa: BLE001
            run.warn(f"Devpost page {page}: {e}")
            break
        items = data.get("hackathons") or []
        for h in items:
            if h.get("invite_only"):
                continue
            url = h.get("url") or ""
            if not url.startswith("https://"):
                continue
            place = ((h.get("displayed_location") or {}).get("location") or "").strip()
            online = place.lower() in ("online", "") or "online" in place.lower()
            if not online and not nearby(place):
                continue
            start, end = devpost_dates(h.get("submission_period_dates") or "")
            if end and end < now:
                continue
            thumb = h.get("thumbnail_url") or ""
            if thumb.startswith("//"):
                thumb = "https:" + thumb
            prize = clean(re.sub(r"<[^>]+>", "", h.get("prize_amount") or ""), 40)
            out.append({
                "url": url, "title": clean(h.get("title"), 160), "kind": "hackathon", "source": "Devpost",
                "organiser": clean(h.get("organization_name"), 80) or None,
                "starts_at": iso(start), "ends_at": iso(end), "online": online,
                "location": "Online" if online else place,
                "prize": prize if prize and prize not in ("$0", "0") else None,
                "tags": [clean(t.get("name"), 40) for t in (h.get("themes") or []) if t.get("name")][:5],
                "image_url": thumb if thumb.startswith("https://") else None,
            })
        if len(items) < 9:
            break
        time.sleep(1.5)
    return out


def _meta(chunk: str, prop: str) -> str:
    m = re.search(rf'itemprop="{prop}"\s+content="([^"]*)"', chunk)
    return html.unescape(m.group(1)) if m else ""


def from_mlh(run, now: datetime) -> list[dict]:
    season = now.year + 1 if now.month >= 8 else now.year
    try:
        page = http_get(config.MLH_SEASON_URL.format(season=season)).text
    except Exception as e:  # noqa: BLE001
        run.warn(f"MLH: {e}")
        return []
    starts = [m.start() for m in re.finditer(r'itemtype="https://schema\.org/Event"', page)]
    out = []
    for i, pos in enumerate(starts):
        chunk = page[pos: starts[i + 1] if i + 1 < len(starts) else pos + 20000]
        url = _meta(chunk, "url")
        title_m = re.search(r"<h4[^>]*>(.*?)</h4>", chunk, re.S)
        if not url.startswith("https://") or not title_m:
            continue
        mode = _meta(chunk, "eventAttendanceMode")
        online = "Online" in mode or "Mixed" in mode
        city, region, country = _meta(chunk, "addressLocality"), _meta(chunk, "addressRegion"), _meta(chunk, "addressCountry")
        place = ", ".join(x for x in (city, region, country) if x)
        if not online and not (country.upper() in ("GB", "UK", "UNITED KINGDOM") and nearby(f"{city} {region}")):
            continue
        start, end = parse_iso(_meta(chunk, "startDate")), parse_iso(_meta(chunk, "endDate"))
        if (end or start) and (end or start) < now:
            continue
        img = _meta(chunk, "image")
        out.append({
            "url": url, "title": clean(title_m.group(1), 160), "kind": "hackathon", "source": "MLH",
            "organiser": "Major League Hacking", "starts_at": iso(start), "ends_at": iso(end), "online": online,
            "location": "Online" if online and "Online" in mode else place or None, "prize": None,
            "tags": ["student hackathon"], "image_url": img if img.startswith("https://") else None,
        })
    return out


def _ld_events(page: str) -> list[dict]:
    found = []
    for m in re.finditer(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", page, re.S):
        try:
            data = json.loads(m.group(1))
        except ValueError:
            continue
        for e in data if isinstance(data, list) else [data]:
            if isinstance(e, dict) and e.get("@type") == "Event":
                found.append(e)
    return found


def from_meetup(run, now: datetime) -> list[dict]:
    out = []
    for slug in config.MEETUP_GROUPS:
        try:
            page = http_get(f"https://www.meetup.com/{slug}/").text
        except Exception as e:  # noqa: BLE001
            run.warn(f"Meetup {slug}: {e}")
            continue
        for e in _ld_events(page):
            url = (e.get("url") or "").split("?")[0]
            if not url.startswith("https://www.meetup.com/"):
                continue
            mode = e.get("eventAttendanceMode") or ""
            online = "Online" in mode or "Mixed" in mode
            loc = e.get("location") or {}
            addr = loc.get("address") if isinstance(loc, dict) else None
            city = addr.get("addressLocality", "") if isinstance(addr, dict) else ""
            if not online and not nearby(city):
                continue
            start, end = parse_iso(e.get("startDate")), parse_iso(e.get("endDate"))
            if not start or start < now - timedelta(hours=3):
                continue
            img = e.get("image") if isinstance(e.get("image"), str) else ""
            org = e.get("organizer") if isinstance(e.get("organizer"), dict) else {}
            out.append({
                "url": url, "title": clean(e.get("name"), 160), "kind": "meetup", "source": "Meetup",
                "organiser": clean(org.get("name"), 80) or None, "starts_at": iso(start), "ends_at": iso(end),
                "online": online, "location": "Online" if online and "Online" in mode else (city or None), "prize": None,
                "tags": [], "image_url": img if img.startswith("https://") else None,
            })
        time.sleep(1.5)
    return out


def main() -> None:
    db = DB()
    with agent_run(db, "events") as run:
        now = datetime.now(timezone.utc)
        horizon = now + timedelta(days=config.EVENT_DAYS_AHEAD)
        found: dict[str, dict] = {}
        for ev in from_devpost(run, now) + from_mlh(run, now) + from_meetup(run, now):
            start = parse_iso(ev["starts_at"])
            if start and start > horizon:
                continue
            ev["score"], hits = score(ev, now)
            if ev["kind"] == "meetup" and ev["online"] and not hits:
                continue  # online meetups only when they're on topic
            found.setdefault(ev["url"], ev)

        known = {r["url"] for r in db.select("event_items", "select=url&limit=2000")}
        rows = list(found.values())
        if rows:
            db.upsert("event_items", rows, "url")
        cut = z(now - timedelta(days=2))
        db.delete("event_items", f"or=(ends_at.lt.{cut},and(ends_at.is.null,starts_at.lt.{cut}))")

        fresh = sorted((r for r in rows if r["url"] not in known and r["score"] >= config.EVENT_ALERT_SCORE), key=lambda r: -r["score"])
        for r in fresh[:3]:
            where = "Online" if r["online"] else (r.get("location") or "In person")
            notify(f"New {r['kind']}: {r['title']}", f"{where} · {r['score']}% fit", r["url"])

        local = sum(not r["online"] for r in rows)
        hacks = sum(r["kind"] == "hackathon" for r in rows)
        run.items = len(rows)
        run.summary = f"{len(rows)} upcoming events: {hacks} hackathons, {local} in Birmingham" + (f", {len(fresh)} new good fits." if fresh else ".")


if __name__ == "__main__":
    main()
