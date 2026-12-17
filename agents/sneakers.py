"""Sneaker drops agent: builds the release calendar and sends alerts for Sunil's brands and sizes.

Sources:
  * Nike SNKRS upcoming launches for the UK (gives draw/FCFS and EU sizes)
  * Release-date posts from sneaker news feeds (Sneaker News, Nice Kicks, Hypebeast)
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import feedparser

import config
from common import DB, agent_run, clean, http_get, notify

LONDON = ZoneInfo("Europe/London")
MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
DATE_RE = re.compile(r"release date[s]?\s*[:\-]?\s*(?:\w+day,?\s*)?([A-Z][a-z]{2,8})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?", re.I)
PRICE_RE = re.compile(r"(?:price|retail)\s*[:\-]?\s*([$£€]\s?\d{2,4}(?:\.\d{2})?)", re.I)
NIKE_METHOD = {"DAN": "draw", "LEO": "fcfs", "FLOW": "fcfs"}


def today() -> date:
    return datetime.now(LONDON).date()


def brand_of(name: str) -> tuple[str, bool, bool]:
    n = name.lower()
    brand = next((b for b, kws in config.BRANDS if any(k in n for k in kws)), "Other")
    collab = " x " in f" {n} " and any(p in n for p in config.COLLAB_PARTNERS)
    fav = brand in config.FAVOURITE_BRANDS or collab
    return brand, collab, fav


def words(s: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2}


def from_nike(run) -> list[dict]:
    try:
        data = http_get(config.NIKE_UPCOMING, headers={"Accept": "application/json"}).json()
    except Exception as e:  # noqa: BLE001
        run.warn(f"Nike SNKRS: {e}")
        return []
    out = []
    for obj in data.get("objects", []):
        slug = (((obj.get("publishedContent") or {}).get("properties") or {}).get("seo") or {}).get("slug")
        for p in obj.get("productInfo", []) or []:
            mp, pc, lv = p.get("merchProduct") or {}, p.get("productContent") or {}, p.get("launchView") or {}
            when = lv.get("startEntryDate") or mp.get("commerceStartDate")
            if not when:
                continue
            dt = datetime.fromisoformat(when.replace("Z", "+00:00")).astimezone(LONDON)
            name = pc.get("fullTitle") or pc.get("title") or ""
            if pc.get("colorDescription") and pc["colorDescription"] not in name:
                name = f"{name} '{pc['colorDescription']}'"
            available = {s.get("skuId"): bool(s.get("available")) for s in p.get("availableSkus") or []}
            sizes = {}
            for sku in p.get("skus") or []:
                for spec in sku.get("countrySpecifications") or []:
                    size = str(spec.get("localizedSize", "")).replace(",", ".")
                    if size in config.SIZES_EU and "EU" in str(spec.get("localizedSizePrefix", "EU")).upper():
                        sizes[size] = available.get(sku.get("id"), True) if available else True
            for s in config.SIZES_EU:
                sizes.setdefault(s, False)
            brand, collab, fav = brand_of(f"{mp.get('brand', '')} {name}")
            price = (p.get("merchPrice") or {}).get("currentPrice")
            method = NIKE_METHOD.get(str(lv.get("method", "")).upper(), "unknown")
            url = f"https://www.nike.com/gb/launch/t/{slug}" if slug else None
            out.append({
                "source_key": f"nike:{mp.get('styleColor') or slug or name}",
                "name": clean(name, 140), "brand": brand, "collab": collab, "favourite": fav,
                "release_date": dt.date().isoformat(), "release_time": dt.strftime("%H:%M"),
                "price": f"£{price:g}" if isinstance(price, (int, float)) else None,
                "method": method, "sizes": sizes,
                "retailers": [{"name": "Nike SNKRS", "url": url, "method": "Draw" if method == "draw" else "First come, first served"}] if url else [],
                "image_url": ((p.get("imageUrls") or {}).get("productImageUrl")), "source": "Nike SNKRS", "url": url,
            })
    return out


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


def from_feeds(run) -> list[dict]:
    out = []
    for source, url in config.SNEAKER_FEEDS:
        try:
            feed = feedparser.parse(http_get(url).content)
        except Exception as e:  # noqa: BLE001
            run.warn(f"{source}: {e}")
            continue
        for e in feed.entries[:50]:
            link = e.get("link", "")
            if not link.startswith("https://"):
                continue
            body = " ".join(c.get("value", "") for c in e.get("content", [])) or e.get("summary", "")
            text = clean(body, 20000)
            m = DATE_RE.search(text)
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
            method = "raffle" if ("raffle" in low or "draw" in low) else "unknown"
            img = None
            for media in (e.get("media_content") or []) + (e.get("media_thumbnail") or []):
                if str(media.get("url", "")).startswith("https://"):
                    img = media["url"]
                    break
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
        feeds = from_feeds(run)
        # Skip a feed post when Nike already lists the same shoe on the same day.
        nike_words = [(n["release_date"], words(n["name"])) for n in nike]
        feeds = [f for f in feeds if not any(d == f["release_date"] and len(w & words(f["name"])) >= 3 for d, w in nike_words)]
        rows = {r["source_key"]: r for r in nike + feeds if lo.isoformat() <= r["release_date"] <= hi.isoformat()}
        first_run = not db.select("sneaker_drops", "select=id&limit=1")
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
