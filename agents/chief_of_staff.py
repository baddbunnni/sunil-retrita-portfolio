"""Chief of Staff: checks the other agents are healthy and sets today's 3 priorities.

Rules, in order (no AI needed, so no cost):
  1. A draw/raffle or drop from your brands in the next 2 days
  2. The best new job match (score 70+) from the last 2 days
  3. A good-fit event in the next 3 days
  4. Today's top must-read AI story
  5. Any agent that failed or missed its schedule
Then it tidies old rows so the free database stays small, and sends a morning push.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from common import DB, agent_run, notify


def z(dt: datetime) -> str:
    """UTC timestamp safe to put in a URL (no '+')."""
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

LONDON = ZoneInfo("Europe/London")
AGENTS = {"sneakers": ("Sneaker drops", 7), "news": ("AI news scout", 9), "trends": ("AI trend scout", 24 * 8), "jobs": ("Job scout", 26),
          "events": ("Event scout", 26), "github": ("GitHub coach", 24 * 8),
          "travel": ("Travel agent", 14), "tailor": ("CV tailor", 5)}


def main() -> None:
    db = DB()
    with agent_run(db, "chief_of_staff") as run:
        now = datetime.now(timezone.utc)
        today = now.astimezone(LONDON).date()
        prios: list[dict] = []

        drops = db.select("sneaker_drops", f"select=name,release_date,release_time,method,sizes&favourite=is.true&release_date=gte.{today}&release_date=lte.{today + timedelta(days=2)}&order=release_date&limit=3")
        if drops:
            d = drops[0]
            sizes = d.get("sizes") or {}
            sz = "Your size is listed." if any(sizes.get(s) for s in ("42", "42.5")) else ("Your size isn't listed." if sizes else "Size not known yet.")
            verb = "Enter the draw for" if d["method"] in ("draw", "raffle") else "Get ready for"
            when = "today" if d["release_date"] == today.isoformat() else "tomorrow" if d["release_date"] == (today + timedelta(days=1)).isoformat() else d["release_date"]
            prios.append({"title": f"{verb} {d['name']}", "detail": f"Releases {when}{' at ' + d['release_time'] if d.get('release_time') else ''}. {sz}", "source": "Sneakers", "link": "/admin/sneakers"})

        jobs = db.select("job_items", f"select=title,company,score&score=gte.70&created_at=gte.{z(now - timedelta(days=2))}&order=score.desc&limit=1")
        if jobs:
            j = jobs[0]
            prios.append({"title": f"Look at the {j['title']} role", "detail": f"{j.get('company') or 'New role'} · {j['score']}% match.", "source": "Job scout", "link": "/admin/jobs"})

        soon = db.select("event_items", f"select=title,starts_at,online,location&score=gte.55&starts_at=gte.{z(now)}&starts_at=lte.{z(now + timedelta(days=3))}&order=score.desc&limit=1")
        if soon:
            e = soon[0]
            when = datetime.fromisoformat(e["starts_at"].replace("Z", "+00:00")).astimezone(LONDON).strftime("%a %d %b, %H:%M")
            prios.append({"title": f"Go to {e['title']}", "detail": f"{when} · {'online' if e['online'] else e.get('location') or 'in person'}.", "source": "Events", "link": "/admin/events"})

        news = db.select("news_items", f"select=title,source&tags=cs.{{must-read}}&published_at=gte.{z(now - timedelta(days=1))}&order=score.desc&limit=1")
        if news:
            prios.append({"title": "Read: " + news[0]["title"], "detail": f"From {news[0].get('source') or 'the news scout'}.", "source": "AI news", "link": "/admin/news"})

        problems = []
        for agent, (name, hours) in AGENTS.items():
            last = db.select("agent_runs", f"select=status,started_at&agent=eq.{agent}&order=started_at.desc&limit=1")
            if not last:
                continue
            started = datetime.fromisoformat(last[0]["started_at"].replace("Z", "+00:00"))
            if last[0]["status"] == "error" or now - started > timedelta(hours=hours):
                problems.append(name)
        if problems:
            prios.append({"title": f"Check the {' and '.join(problems)}", "detail": "It failed or missed its last scheduled run. GitHub Actions has the log.", "source": "Health", "link": "/admin"})

        prios = prios[:3]
        db.delete("priorities", f"for_date=eq.{today}")
        if prios:
            db.upsert("priorities", [{**p, "for_date": today.isoformat(), "rank": i + 1} for i, p in enumerate(prios)], "for_date,rank")

        # Housekeeping for the free plan.
        db.delete("news_items", f"created_at=lt.{z(now - timedelta(days=60))}")
        db.delete("job_items", f"created_at=lt.{z(now - timedelta(days=60))}")
        db.delete("agent_runs", f"started_at=lt.{z(now - timedelta(days=30))}")
        db.delete("priorities", f"for_date=lt.{today - timedelta(days=14)}")
        db.delete("sneaker_drops", f"release_date=lt.{today - timedelta(days=60)}")

        if prios:
            notify("Today's priorities", "\n".join(f"{i + 1}. {p['title']}" for i, p in enumerate(prios)))
        healthy = len(AGENTS) - len(problems)
        run.items = len(prios)
        run.summary = f"{healthy} of {len(AGENTS)} agents healthy. Set {len(prios)} priorit{'y' if len(prios) == 1 else 'ies'} for today."


if __name__ == "__main__":
    main()
