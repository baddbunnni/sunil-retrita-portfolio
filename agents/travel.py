"""Travel agent: cheap return flights from Birmingham (BHX) to anywhere in Europe.

Source: the Travelpayouts (Aviasales) Data API, free for partners. Sign up at
travelpayouts.com, copy the API token from your profile and add it as the GitHub secret
TRAVELPAYOUTS_TOKEN. Without it the agent skips quietly.

The prices are fares other travellers found in the last few days (a cache, not a live
search), so the dashboard always says to check the live price before booking. Prices are
in GBP for a return ticket, per person.

Your settings (Settings > Travel in the dashboard) live in the travel_prefs table:
price cap, dates, destinations, trip length and direct-only.
"""
from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone

import requests

import config
from common import DB, agent_run, notify, TIMEOUT, UA

BOOK_BASE = "https://www.aviasales.com"


def z(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_dt(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def load_prefs(db: DB) -> dict:
    d = dict(config.TRAVEL_DEFAULTS)
    d.update({"date_from": None, "date_to": None, "destinations": []})
    try:
        rows = db.select("travel_prefs", "select=*&id=eq.1")
    except RuntimeError as e:  # table missing: migration 005 not run yet
        print("using default settings:", e)
        rows = []
    if rows:
        d.update({k: v for k, v in rows[0].items() if v is not None})
    today = date.today()
    start = date.fromisoformat(str(d["date_from"])) if d.get("date_from") else today
    end = date.fromisoformat(str(d["date_to"])) if d.get("date_to") else today + timedelta(days=config.TRAVEL_DEFAULTS["days_ahead"])
    d["start"], d["end"] = max(start, today), end
    d["destinations"] = [c.strip().upper() for c in (d.get("destinations") or []) if c and c.strip()]
    d["favourites"] = [c.strip().upper() for c in (d.get("favourites") or []) if c and c.strip()]
    if d["min_nights"] > d["max_nights"]:
        d["min_nights"], d["max_nights"] = d["max_nights"], d["min_nights"]
    return d


def months(start: date, end: date) -> list[str]:
    out, y, m = [], start.year, start.month
    while (y, m) <= (end.year, end.month) and len(out) < 12:
        out.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def cities(token: str) -> dict[str, dict]:
    """IATA city code -> {name, country}. Airport codes map to their city too."""
    h = {"User-Agent": UA, "X-Access-Token": token}
    out: dict[str, dict] = {}
    for c in requests.get(config.TRAVEL_CITIES, headers=h, timeout=60).json():
        if c.get("code"):
            out[c["code"]] = {"name": c.get("name") or c["code"], "country": c.get("country_code") or ""}
    try:
        for a in requests.get(config.TRAVEL_AIRPORTS, headers=h, timeout=60).json():
            if a.get("code") and a.get("city_code") in out and a["code"] not in out:
                out[a["code"]] = out[a["city_code"]]
    except (requests.RequestException, ValueError) as e:
        print("airports list skipped:", e)
    return out


def airlines(token: str) -> dict[str, str]:
    try:
        r = requests.get(config.TRAVEL_AIRLINES, headers={"User-Agent": UA, "X-Access-Token": token}, timeout=60)
        return {a["code"]: a.get("name") or a["code"] for a in r.json() if a.get("code")}
    except (requests.RequestException, ValueError, TypeError) as e:
        print("airline names skipped:", e)
        return {}


def fetch(token: str, month: str, destination: str | None, direct: bool) -> list[dict]:
    params = {
        "origin": config.TRAVEL_ORIGIN, "departure_at": month, "one_way": "false", "currency": "gbp",
        "market": config.TRAVEL_MARKET, "sorting": "price", "limit": 1000, "page": 1, "direct": str(direct).lower(),
    }
    if destination:
        params["destination"] = destination
    r = requests.get(config.TRAVEL_API, params=params, headers={"User-Agent": UA, "X-Access-Token": token}, timeout=TIMEOUT)
    if r.status_code == 401:
        raise RuntimeError("Travelpayouts rejected the token (401). Check the TRAVELPAYOUTS_TOKEN secret.")
    r.raise_for_status()
    body = r.json()
    if not body.get("success", True):
        raise RuntimeError(f"Travelpayouts error: {str(body.get('error'))[:200]}")
    return body.get("data") or []


def book_link(link: str | None) -> str | None:
    if not link:
        return None
    if link.startswith("https://"):
        return link
    return BOOK_BASE + (link if link.startswith("/") else "/search/" + link)


def to_row(f: dict, places: dict[str, dict], names: dict[str, str], prefs: dict, now: str) -> dict | None:
    dest = f.get("destination") or ""
    place = places.get(dest) or places.get(f.get("destination_airport") or "")
    if not place or place["country"] not in config.EUROPE or dest == config.TRAVEL_ORIGIN:
        return None
    out, back = parse_dt(f.get("departure_at")), parse_dt(f.get("return_at"))
    price = f.get("price")
    if not out or not back or price is None or float(price) > prefs["max_price"]:
        return None
    if not prefs["start"] <= out.date() <= prefs["end"] or back.date() > prefs["end"] + timedelta(days=prefs["max_nights"]):
        return None
    nights = (back.date() - out.date()).days
    if not prefs["min_nights"] <= nights <= prefs["max_nights"]:
        return None
    transfers = max(int(f.get("transfers") or 0), int(f.get("return_transfers") or 0))
    if prefs["direct_only"] and transfers:
        return None
    code = f.get("airline") or ""
    return {
        "deal_key": f"{config.TRAVEL_ORIGIN}-{dest}-{out.date()}-{back.date()}",
        "origin": f.get("origin_airport") or config.TRAVEL_ORIGIN,
        "destination": dest,
        "city": place["name"],
        "country": place["country"],
        "depart_at": out.isoformat(),
        "return_at": back.isoformat(),
        "nights": nights,
        "price": round(float(price), 2),
        "airline": names.get(code, code) or None,
        "transfers": transfers,
        "link": book_link(f.get("link")),
        "seen_at": now,
    }


def track_prices(db: DB, rows: list[dict], favourites: list[str]) -> None:
    """Keeps the day's cheapest fare per destination, and alerts when a favourite hits a 2-week low."""
    today = date.today()
    best: dict[str, dict] = {}
    for r in rows:  # rows are sorted cheapest first
        best.setdefault(r["destination"], r)
    if not best:
        return
    try:
        earlier = db.select("travel_prices", f"select=destination,day,price&day=gte.{today - timedelta(days=14)}&limit=5000")
    except RuntimeError as e:  # table missing: migration 006 not run yet
        print("price history skipped:", e)
        return
    today_now = {p["destination"]: float(p["price"]) for p in earlier if p["day"] == today.isoformat()}
    low: dict[str, float] = {}
    for p in earlier:
        if p["day"] != today.isoformat():
            low[p["destination"]] = min(low.get(p["destination"], 1e9), float(p["price"]))
    out = []
    for dest, r in best.items():
        price = min(r["price"], today_now.get(dest, 1e9))
        out.append({"destination": dest, "day": today.isoformat(), "city": r["city"], "country": r["country"], "price": price})
        if dest in favourites and dest in low and r["price"] < low[dest] and r["price"] < today_now.get(dest, 1e9):
            notify(f"{r['city']} is cheaper: £{r['price']:.0f}", f"Down from £{low[dest]:.0f}, the lowest in the last 2 weeks. Return, per person.", r["link"], "high")
    db.upsert("travel_prices", out, "destination,day")
    db.delete("travel_prices", f"day=lt.{today - timedelta(days=120)}")


def main() -> None:
    db = DB()
    token = os.environ.get("TRAVELPAYOUTS_TOKEN", "").strip()
    with agent_run(db, "travel") as run:
        if not token:
            run.summary = "Skipped: add the free TRAVELPAYOUTS_TOKEN secret to search flights."
            return
        prefs = load_prefs(db)
        if prefs["end"] < prefs["start"]:
            run.summary = "Your travel dates are in the past. Update them in Settings."
            return
        places, names = cities(token), airlines(token)
        now = datetime.now(timezone.utc).isoformat()

        found: dict[str, dict] = {}
        for month in months(prefs["start"], prefs["end"]):
            for dest in prefs["destinations"] or [None]:
                try:
                    flights = fetch(token, month, dest, prefs["direct_only"])
                except requests.RequestException as e:
                    run.warn(f"{month} {dest or 'Europe'}: {e}")
                    continue
                for f in flights:
                    row = to_row(f, places, names, prefs, now)
                    if row and (row["deal_key"] not in found or row["price"] < found[row["deal_key"]]["price"]):
                        found[row["deal_key"]] = row

        known = {r["deal_key"] for r in db.select("travel_deals", "select=deal_key&limit=5000")}
        rows = sorted(found.values(), key=lambda r: r["price"])
        if rows:
            db.upsert("travel_deals", rows, "deal_key")
        # Drop fares that weren't seen this run (gone, dearer or outside your settings) and past trips.
        db.delete("travel_deals", f"or=(seen_at.lt.{now.replace('+00:00', 'Z')},depart_at.lt.{z(datetime.now(timezone.utc))})")

        track_prices(db, rows, prefs["favourites"])

        fresh = [r for r in rows if r["deal_key"] not in known and r["price"] <= config.TRAVEL_ALERT_PRICE]
        for r in fresh[:3]:
            when = datetime.fromisoformat(r["depart_at"]).strftime("%a %d %b")
            notify(f"£{r['price']:.0f} return to {r['city']}", f"{when}, {r['nights']} night{'s' if r['nights'] != 1 else ''} · per person", r["link"])

        cities_n = len({r["destination"] for r in rows})
        run.items = len(rows)
        cheapest = f" Cheapest: {rows[0]['city']} £{rows[0]['price']:.0f}." if rows else ""
        run.summary = f"{len(rows)} return flights under £{prefs['max_price']} to {cities_n} places.{cheapest}"


if __name__ == "__main__":
    main()
