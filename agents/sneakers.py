"""Sneaker drops agent: builds the release calendar and sends alerts for Sunil's brands and sizes.

Sources:
  * Nike SNKRS GB launch calendar page (draw/FCFS, UK sizes, pictures)
  * Release-date calendars from Sneaker News, Nice Kicks and Sneaker Files (all brands, pictures)
  * Zellerfeld's homepage (raffles and drop countdowns)
  * Release-date posts from the Sneaker News and Hypebeast feeds
"""
from __future__ import annotations

import html
import json
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import feedparser
import requests

import config
from common import DB, agent_run, clean, http_get, notify

LONDON = ZoneInfo("Europe/London")
MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
DATE_RE = re.compile(r"release date[s]?\s*[:\-]?\s*(?:\w+day,?\s*)?([A-Z][a-z]{2,8})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?", re.I)
# Raffle-only releases often have no "Release Date:" line, just when the draw closes:
# "EQL raffle ends on December 20th", "open from Monday, December 7th through Sunday, December 20th".
DRAW_END_RE = re.compile(r"(?:raffle|draw|entries)[^.]{0,60}?\b(?:ends?|closes?|through|until)\s+(?:on\s+)?(?:\w+day,?\s*)?"
                         r"([A-Z][a-z]{2,8})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?", re.I)
PRICE_RE = re.compile(r"(?:price|retail)\s*[:\-]?\s*([$£€]\s?\d{2,4}(?:\.\d{2})?)", re.I)
NIKE_METHOD = {"DAN": "draw", "LEO": "fcfs", "FLOW": "fcfs", "FIFO": "fcfs", "LINE": "fcfs"}


def today() -> date:
    return datetime.now(LONDON).date()


def brand_of(name: str) -> tuple[str, bool, bool]:
    n = f" {name.lower()} "
    brand = next((b for b, kws in config.BRANDS if any(k in n for k in kws)), "Other")
    collab = " x " in f" {n} " and any(p in n for p in config.COLLAB_PARTNERS)
    fav = brand in config.FAVOURITE_BRANDS or collab
    return brand, collab, fav


def words(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2}


def _nike_state(page: str) -> dict:
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S)
    if not m:
        raise ValueError("no page data found")
    st = json.loads(m.group(1))["props"]["pageProps"]["initialState"]
    return json.loads(st) if isinstance(st, str) else st


def from_nike(run) -> list[dict]:
    """Nike SNKRS GB upcoming launches, read from the launch calendar page itself."""
    try:
        st = _nike_state(http_get(config.NIKE_LAUNCH_URL).text)
        prod = st["product"]
        products = prod["products"]["data"]["items"]
        views = {v.get("productId"): v for v in (prod.get("launchViews", {}).get("data", {}).get("items") or {}).values()}
        threads = {}
        for t in (prod.get("threads", {}).get("data", {}).get("items") or {}).values():
            for pid in [t.get("productId"), *(t.get("productIds") or [])]:
                if pid:
                    threads.setdefault(pid, t)
    except Exception as e:  # noqa: BLE001
        run.warn(f"Nike SNKRS: {e}")
        return []
    out = []
    for pid, p in products.items():
        if p.get("productType") != "FOOTWEAR":
            continue
        lv = views.get(pid) or {}
        when = lv.get("startEntryDate") or p.get("commerceStartDate")
        if not when:
            continue
        dt = datetime.fromisoformat(when.replace("Z", "+00:00")).astimezone(LONDON)
        t = threads.get(pid) or {}
        seo = (t.get("seo") or {})
        name = re.sub(r"\s*(\([A-Z0-9-]+\))?\s*Release Date\s*$", "", seo.get("title") or "", flags=re.I).strip()
        if not name:
            name = p.get("title") or ""
            q = re.search(r"'([^']+)'", t.get("title") or "")
            if q:
                name = f"{name} '{q.group(1)}'"
        sizes = {}
        for sku in p.get("skus") or []:
            for spec in sku.get("country_specifications") or []:
                uk = str(spec.get("localized_size", "")).split(" ")[0]
                for eu, want in config.NIKE_UK_SIZES.items():
                    if uk == want:
                        sizes[eu] = sizes.get(eu, False) or bool(sku.get("available", True))
        for s in config.SIZES_EU:
            sizes.setdefault(s, False)
        brand, collab, fav = brand_of(f"Nike {name}")
        price = p.get("currentPrice")
        method = NIKE_METHOD.get(str(lv.get("method", "")).upper(), "fcfs")
        slug = seo.get("slug")
        url = f"https://www.nike.com/gb/launch/t/{slug}" if slug else config.NIKE_LAUNCH_URL
        out.append({
            "source_key": f"nike:{p.get('styleColor') or slug or pid}",
            "name": clean(name, 140), "brand": brand, "collab": collab, "favourite": fav,
            "release_date": dt.date().isoformat(), "release_time": dt.strftime("%H:%M"),
            "price": f"£{price:g}" if isinstance(price, (int, float)) else None,
            "method": method, "sizes": sizes,
            "retailers": [{"name": "Nike SNKRS", "url": url, "method": "Draw" if method == "draw" else "First come, first served"}],
            "image_url": p.get("imageSrc") if str(p.get("imageSrc", "")).startswith("https://") else None,
            "source": "Nike SNKRS", "url": url, "style": p.get("styleColor"),
        })
    return out


SN_BOX = re.compile(r'<div class="releases-box(.*?)(?=<div class="releases-box|\Z)', re.S)


def _sn_field(box: str, label: str) -> str:
    m = re.search(rf"<span>{label}:\s*</span>\s*([^<]+)", box)
    return html.unescape(m.group(1)).strip() if m else ""


def parse_sneakernews(page: str) -> list[dict]:
    """Release cards from Sneaker News' release-date calendar."""
    out = []
    for m in SN_BOX.finditer(page):
        box = m.group(1)
        title = re.search(r'class="prod-name"[^>]*href="(https://sneakernews\.com/[^"]+)"[^>]*>(.*?)</a>', box, re.S)
        when = re.search(r'<span class="release-date">\s*([A-Z][a-z]+) (\d{1,2}), (\d{4})', box)
        if not title or not when:
            continue  # no exact date yet
        mo = MONTHS.get(when.group(1)[:3].lower())
        if not mo:
            continue
        try:
            d = date(int(when.group(3)), mo, int(when.group(2)))
        except ValueError:
            continue
        img = re.search(r'<div class="image-box">.*?<img[^>]+src="(https://[^"]+)"', box, re.S)
        price = re.search(r'Retail Price:\s*([$£€]\s?[\d,.]+)', box)
        stores = []
        for s in re.finditer(r'<a[^>]+class="release-store"[^>]+href="(https://[^"]+)"[^>]*>(.*?)</a>\s*(?:<span[^>]*>(.*?)</span>)?', box, re.S):
            stores.append({"name": clean(s.group(2), 40), "url": s.group(1), "method": clean(s.group(3) or "", 40) or None})
        name = clean(html.unescape(title.group(2)), 140)
        low = box.lower()
        out.append({
            "source_key": f"sncal:{title.group(1).rstrip('/').rsplit('/', 1)[-1]}", "name": name,
            "release_date": d.isoformat(), "release_time": None,
            "price": price.group(1).replace(" ", "") if price else None,
            "method": "raffle" if ("raffle" in low or "draw" in low) else "unknown",
            "sizes": None, "retailers": stores[:6], "image_url": img.group(1) if img else None,
            "source": "Sneaker News", "url": title.group(1), "style": _sn_field(box, "Style Code") or None,
        })
    return out


def from_sneakernews(run) -> list[dict]:
    out: list[dict] = []
    if not config.SNEAKERNEWS_CALENDAR_ON:
        return out
    for page in range(1, config.SNEAKERNEWS_PAGES + 1):
        try:
            rows = parse_sneakernews(http_get(config.SNEAKERNEWS_CALENDAR.format(page=page)).text)
        except Exception as e:  # noqa: BLE001
            run.warn(f"Sneaker News calendar: {e}")
            break
        if not rows:
            break
        out += rows
        time.sleep(1)
    for r in out:
        r["brand"], r["collab"], r["favourite"] = brand_of(r["name"])
    return out


def parse_nicekicks(page: str) -> list[dict]:
    """Release cards from Nice Kicks' release-date calendar (each card carries its data as JSON)."""
    out = []
    for card in re.finditer(r'<article class="ccard"([^>]*)>(.*?)</article>', page, re.S):
        attrs, body = card.group(1), card.group(2)
        m = re.search(r'data-nk-buy="([^"]+)"', body)
        if not m:
            continue
        try:
            j = json.loads(html.unescape(m.group(1)))
        except ValueError:
            continue
        url, ts = j.get("url") or "", j.get("ts")
        if not url.startswith("https://www.nicekicks.com/") or not ts:
            continue
        dt = datetime.fromtimestamp(int(ts), LONDON)
        name = clean(j.get("n"), 120)
        if j.get("cw") and j["cw"].split("/")[0].lower() not in name.lower():
            name = f"{name} '{clean(j['cw'], 40)}'"
        brand_attr = re.search(r'data-brand="([^"]*)"', attrs)
        imgs = [g for g in (j.get("g") or []) if str(g).startswith("https://")]
        stores = [{"name": clean(r.get("name"), 40), "url": r.get("url"), "method": clean(r.get("st"), 30).title() or None}
                  for r in (j.get("r") or []) if str(r.get("url", "")).startswith("https://")]
        out.append({
            "source_key": f"nk:{url.rstrip('/').rsplit('/', 1)[-1]}", "name": name,
            "release_date": dt.date().isoformat(), "release_time": None,
            "price": clean(j.get("rp"), 20) or None, "method": "raffle" if any("raffle" in str(r.get("st", "")).lower() for r in (j.get("r") or [])) else "unknown",
            "sizes": None, "retailers": stores[:6], "image_url": imgs[0] if imgs else None,
            "source": "Nice Kicks", "url": url, "style": clean(j.get("sc"), 30) or None,
            "brand_hint": (brand_attr.group(1) if brand_attr else "").replace("-", " "),
        })
    return out


def from_nicekicks(run) -> list[dict]:
    out: list[dict] = []
    for page in range(1, config.NICEKICKS_PAGES + 1):
        url = config.NICEKICKS_CALENDAR + (f"page/{page}/" if page > 1 else "")
        try:
            rows = parse_nicekicks(http_get(url).text)
        except Exception as e:  # noqa: BLE001
            if page == 1:
                run.warn(f"Nice Kicks calendar: {e}")
            break
        if not rows:
            break
        out += rows
        time.sleep(1)
    for r in out:
        r["brand"], r["collab"], r["favourite"] = brand_of(f"{r.pop('brand_hint')} {r['name']}")
    return out


SF_CARD = re.compile(r'<article class="kt-blocks-post-grid-item(.*?)</article>', re.S)


def parse_sneakerfiles(page: str) -> list[dict]:
    """Release cards from Sneaker Files' release-date page."""
    out = []
    for card in SF_CARD.finditer(page):
        c = card.group(1)
        title = re.search(r'<h3 class="entry-title"><a href="(https://www\.sneakerfiles\.com/[^"]+)"[^>]*>(.*?)</a>', c, re.S)
        when = re.search(r"Release Date:\s*([A-Z][a-z]+)\.? (\d{1,2}),? (\d{4})", c)
        if not title or not when:
            continue
        mo = MONTHS.get(when.group(1)[:3].lower())
        try:
            d = date(int(when.group(3)), mo, int(when.group(2))) if mo else None
        except ValueError:
            d = None
        if not d:
            continue
        img = re.search(r'(?:data-src|src)="(https://[^"]+\.(?:jpe?g|png|webp))"', c)
        price = re.search(r"Price:\s*([$£€][\d,.]+)", c)
        style = re.search(r"Style Code:\s*([A-Z0-9-]+)", c)
        name = clean(html.unescape(title.group(2)), 140)
        brand, collab, fav = brand_of(name)
        out.append({
            "source_key": f"sf:{title.group(1).rstrip('/').rsplit('/', 1)[-1]}", "name": name, "brand": brand, "collab": collab,
            "favourite": fav, "release_date": d.isoformat(), "release_time": None,
            "price": price.group(1) if price else None, "method": "unknown", "sizes": None, "retailers": [],
            "image_url": img.group(1) if img else None, "source": "Sneaker Files", "url": title.group(1),
            "style": style.group(1) if style else None,
        })
    return out


def from_sneakerfiles(run) -> list[dict]:
    try:
        return parse_sneakerfiles(http_get(config.SNEAKERFILES_CALENDAR).text)
    except Exception as e:  # noqa: BLE001
        run.warn(f"Sneaker Files: {e}")
        return []


def parse_date(month: str, day: str, year: str | None, posted: date) -> date | None:
    m = MONTHS.get(month[:3].lower())
    if not m:
        return None
    y = int(year) if year else posted.year
    try:
        d = date(y, m, int(day))
    except ValueError:
        return None
    if not year and d < posted - timedelta(days=60):
        d = date(y + 1, m, int(day))
    return d


IMG_RE = re.compile(r"<img[^>]+?(?:data-src|src)=[\"'](https://[^\"']+)[\"']", re.I)
OG_RE = re.compile(r"<meta[^>]+property=[\"']og:image[\"'][^>]+content=[\"'](https://[^\"']+)[\"']|<meta[^>]+content=[\"'](https://[^\"']+)[\"'][^>]+property=[\"']og:image[\"']", re.I)


def first_img(html_text: str) -> str | None:
    """First real picture in a post (skips tracking pixels and avatars)."""
    for m in IMG_RE.finditer(html_text or ""):
        u = html.unescape(m.group(1))
        if not re.search(r"gravatar|pixel|1x1|emoji|logo|avatar|\.gif", u, re.I):
            return u
    return None


def og_image(url: str) -> str | None:
    try:
        text = http_get(url).text[:300000]
    except Exception:  # noqa: BLE001
        return None
    m = OG_RE.search(text)
    return html.unescape(m.group(1) or m.group(2)) if m else None


def zellerfeld_due() -> bool:
    """Zellerfeld rate-limits busy cloud addresses, so it's checked twice a day, not every 3 hours.
    A manual run (Refresh in the office) always checks."""
    if os.environ.get("GITHUB_EVENT_NAME", "schedule") != "schedule":
        return True
    return datetime.now(timezone.utc).hour in config.ZELLERFELD_HOURS_UTC


def from_zellerfeld(run) -> list[dict] | None:
    """Zellerfeld's own site: products with an open raffle or an upcoming drop countdown.
    Returns None when it wasn't checked, so earlier Zellerfeld drops are kept as they are."""
    if not zellerfeld_due():
        return None
    page = None
    for attempt in range(2):
        try:
            page = http_get(config.ZELLERFELD_URL).text.replace('\\"', '"')
            break
        except requests.HTTPError as e:
            wait = e.response.headers.get("Retry-After", "") if e.response is not None else ""
            if attempt == 0 and e.response is not None and e.response.status_code == 429 and wait.isdigit() and int(wait) <= 90:
                time.sleep(int(wait) + 1)  # do what the site asks, once
                continue
            run.warn(f"Zellerfeld: {e.response.status_code if e.response is not None else e} (asked to slow down; tries again at the next check)")
            return None
        except Exception as e:  # noqa: BLE001
            run.warn(f"Zellerfeld: {e}")
            return None
    if page is None:
        return None
    now = datetime.now(LONDON)
    starts = [m.start() for m in re.finditer(r'\{"id":"gid://shopify/Product/\d+","handle":', page)]
    seen, names, out = set(), set(), []
    for i, st in enumerate(starts):
        chunk = page[st: starts[i + 1] if i + 1 < len(starts) else st + 20000][:20000]
        handle = re.search(r'"handle":"([^"]+)"', chunk)
        title = re.search(r'"title":"([^"]+)"', chunk)
        if not handle or not title or handle.group(1) in seen:
            continue
        seen.add(handle.group(1))
        tags_m = re.search(r'"tags":\[([^\]]*)\]', chunk)
        tags = tags_m.group(1) if tags_m else ""
        if "do_not_sell" in tags:
            continue
        cd = re.search(r'"dropCountdown":"([^"]+)"', chunk)
        drop_at = datetime.fromisoformat(cd.group(1).replace("Z", "+00:00")).astimezone(LONDON) if cd else None
        raffle = "raffle-open" in tags
        upcoming = drop_at is not None and drop_at > now
        if not raffle and not upcoming:
            continue
        colour = re.search(r'"colorSwatches":\[\{"name":"([^"]+)"', chunk)
        creator = re.search(r'"creator":\{"name":"([^"]+)"', chunk)
        img = re.search(r'"featuredImage":\{"url":"(https://[^"]+)"', chunk)
        maker = creator.group(1).title() if creator else ""
        name = title.group(1).title()
        if maker and maker.lower() != "zellerfeld":
            name = f"{maker} x Zellerfeld {name}"
        if colour:
            name += f" '{colour.group(1)}'"
        if name in names:
            continue
        names.add(name)
        labels = set(re.findall(r'"label":"(USM [\d.]+)"', chunk))
        sizes = {eu: (us in labels) for eu, us in config.ZELLERFELD_US_SIZES.items()} if labels else None
        # Everything sold here is a Zellerfeld shoe, one of your brands.
        brand, collab, fav = "Zellerfeld", bool(maker) and maker.lower() != "zellerfeld", True
        url = f"https://www.zellerfeld.com/products/{handle.group(1)}"
        when = now if raffle and not upcoming else drop_at
        out.append({
            "source_key": f"zellerfeld:{handle.group(1)}", "name": clean(name, 140), "brand": brand, "collab": collab,
            "favourite": fav, "release_date": when.date().isoformat(),
            "release_time": None if raffle and not upcoming else when.strftime("%H:%M"),
            "price": None, "method": "raffle" if raffle else "fcfs", "sizes": sizes,
            "retailers": [{"name": "Zellerfeld", "url": url, "method": "Raffle open now" if raffle else "Drop"}],
            "image_url": img.group(1) if img else None, "source": "Zellerfeld", "url": url,
        })
    return out


def from_feeds(run) -> list[dict]:
    out = []
    for source, url in config.SNEAKER_FEEDS:
        entries = []
        for page in range(1, config.SNEAKER_FEED_PAGES.get(source, 1) + 1):
            try:
                feed = feedparser.parse(http_get(url if page == 1 else f"{url}?paged={page}").content)
            except Exception as e:  # noqa: BLE001
                if page == 1:
                    run.warn(f"{source}: {e}")
                break
            if not feed.entries:
                break
            entries += feed.entries
        for e in entries[:60]:
            link = e.get("link", "")
            if not link.startswith("https://"):
                continue
            body = " ".join(c.get("value", "") for c in e.get("content", [])) or e.get("summary", "")
            text = clean(body, 20000)
            m = DATE_RE.search(text)
            draw_only = False
            if not m:
                m = DRAW_END_RE.search(text)  # a draw with no release date: list it on the day entries close
                draw_only = bool(m)
            if not m:
                continue
            t = e.get("published_parsed")
            posted = date(t.tm_year, t.tm_mon, t.tm_mday) if t else today()
            d = parse_date(m.group(1), m.group(2), m.group(3), posted)
            if not d:
                continue
            title = clean(e.get("title"), 140)
            title = re.sub(r"\s*(release date|official images|where to buy|first look)[^|]*$", "", title, flags=re.I).strip(" :-|")
            brand, collab, fav = brand_of(title)
            pm = PRICE_RE.search(text)
            low = text.lower()
            method = "raffle" if (draw_only or "raffle" in low or "draw" in low) else "unknown"
            if draw_only:
                title += " (draw closes)"
            img = first_img(body)
            for media in (e.get("media_content") or []) + (e.get("media_thumbnail") or []):
                if img:
                    break
                if str(media.get("url", "")).startswith("https://"):
                    img = media["url"]
            out.append({
                "source_key": f"feed:{link}", "name": title, "brand": brand, "collab": collab, "favourite": fav,
                "release_date": d.isoformat(), "release_time": None, "price": pm.group(1).replace(" ", "") if pm else None,
                "method": method, "sizes": None, "retailers": [], "image_url": img, "source": source, "url": link,
            })
    return out


def main() -> None:
    db = DB()
    with agent_run(db, "sneakers") as run:
        t = today()
        lo, hi = t - timedelta(days=30), t + timedelta(days=180)
        nike = from_nike(run)
        zf = from_zellerfeld(run) or []  # drops saved earlier stay in the table when it's skipped
        # Calendars in order of trust; the same shoe (style code) is kept once, from the first source.
        calendars = from_sneakernews(run) + from_nicekicks(run) + from_sneakerfiles(run)
        feeds = from_feeds(run)
        seen_codes = {n["style"].upper() for n in nike if n.get("style")}
        cal = []
        for c in calendars:
            code = (c.get("style") or "").upper()
            if code and code in seen_codes:
                continue
            if code:
                seen_codes.add(code)
            cal.append(c)
        # Same shoe, same day, from two calendars without a style code: keep the first.
        kept: list[dict] = []
        for c in cal:
            w = words(c["name"])
            if c.get("style") or not any(k["release_date"] == c["release_date"] and len(w & words(k["name"])) >= 3 for k in kept):
                kept.append(c)
        cal = kept
        cal_urls = {c["url"] for c in cal}
        feeds = [f for f in feeds if f["url"] not in cal_urls]
        # Skip a feed post when Nike or a calendar already has the same shoe on the same day.
        known_words = [(n["release_date"], words(n["name"])) for n in nike + cal]
        feeds = [f for f in feeds if not any(d == f["release_date"] and len(w & words(f["name"])) >= 3 for d, w in known_words)]
        rows = {r["source_key"]: r for r in nike + zf + cal + feeds if lo.isoformat() <= r["release_date"] <= hi.isoformat()}
        for r in rows.values():
            r.pop("style", None)
        first_run = not db.select("sneaker_drops", "select=id&limit=1")

        # Pictures: keep one found on an earlier run, else read the article's og:image
        # (a few per run, your brands first) so the calendar can show the shoe.
        known = {r["source_key"]: r["image_url"] for r in db.select("sneaker_drops", "select=source_key,image_url&image_url=not.is.null")}
        budget = 25
        for r in sorted(rows.values(), key=lambda r: (not r["favourite"], r["release_date"])):
            if r["image_url"]:
                continue
            r["image_url"] = known.get(r["source_key"])
            if not r["image_url"] and r.get("url") and budget > 0:
                budget -= 1
                r["image_url"] = og_image(r["url"])
        if rows:
            for r in rows.values():
                r["updated_at"] = datetime.now(LONDON).isoformat()
            db.upsert("sneaker_drops", list(rows.values()), "source_key")

        # Alerts: a new drop from your brands, and a reminder the day before.
        fresh = db.select("sneaker_drops", f"select=id,name,release_date,method,sizes,url&favourite=is.true&alerted_new=is.false&release_date=gte.{t.isoformat()}&order=release_date&limit=50")
        if fresh and not first_run:
            for d in fresh[:5]:
                size = d.get("sizes") or {}
                sz = "EU 42/42.5 listed" if any(size.get(s) for s in config.SIZES_EU) else ("size not listed" if size else "size not known yet")
                kind = "Draw" if d["method"] in ("draw", "raffle") else "Drop"
                notify(f"New {kind.lower()}: {d['name']}", f"{kind} on {d['release_date']} · {sz}", d.get("url"))
        if fresh:
            ids = ",".join(str(d["id"]) for d in fresh)
            db.update("sneaker_drops", f"id=in.({ids})", {"alerted_new": True})
        tomorrow = (t + timedelta(days=1)).isoformat()
        soon = db.select("sneaker_drops", f"select=id,name,release_time,method,url&favourite=is.true&alerted_soon=is.false&release_date=eq.{tomorrow}")
        for d in soon:
            notify(f"Tomorrow: {d['name']}", f"{'Draw' if d['method'] in ('draw', 'raffle') else 'Release'} {d.get('release_time') or ''}".strip(), d.get("url"), "high")
        if soon:
            db.update("sneaker_drops", f"id=in.({','.join(str(d['id']) for d in soon)})", {"alerted_soon": True})

        favs = sum(r["favourite"] for r in rows.values())
        draws = sum(r["favourite"] and r["method"] in ("draw", "raffle") for r in rows.values())
        run.items = len(rows)
        run.summary = f"{len(rows)} drops on the calendar, {favs} from your brands" + (f", {draws} draws or raffles." if draws else ".")


if __name__ == "__main__":
    main()
