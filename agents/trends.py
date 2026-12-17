"""AI trend scout: once a week, measures how much is being built and discussed per topic.

  * GitHub: new repositories that mention the topic (this week vs last week)
  * Hacker News (Algolia API): stories about the topic, for the last 6 weeks
"""
from __future__ import annotations

import os
import time
from datetime import datetime, timedelta, timezone

import config
from common import DB, agent_run, http_get

WEEKS = 6


def hn_count(q: str, start: datetime, end: datetime) -> int:
    r = http_get("https://hn.algolia.com/api/v1/search", params={
        "query": q.replace('"', ""), "tags": "story", "hitsPerPage": 0,
        "numericFilters": f"created_at_i>{int(start.timestamp())},created_at_i<{int(end.timestamp())}"})
    return int(r.json().get("nbHits", 0))


def gh_count(q: str, start: datetime, end: datetime) -> int:
    headers = {"Accept": "application/vnd.github+json"}
    if os.environ.get("GITHUB_TOKEN"):
        headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"
    r = http_get("https://api.github.com/search/repositories", headers=headers, params={
        "q": f"{q} created:{start:%Y-%m-%d}..{end:%Y-%m-%d}", "per_page": 1})
    time.sleep(2.5)  # stay well inside GitHub's search rate limit
    return int(r.json().get("total_count", 0))


def main() -> None:
    db = DB()
    with agent_run(db, "trends") as run:
        now = datetime.now(timezone.utc)
        week_start = (now - timedelta(days=now.weekday())).date()
        rows = []
        for topic, q in config.TREND_TOPICS.items():
            try:
                series = []
                for w in range(WEEKS, 0, -1):
                    a, b = now - timedelta(weeks=w), now - timedelta(weeks=w - 1)
                    series.append(hn_count(q, a, b))
                gh_now = gh_count(q, now - timedelta(weeks=1), now)
                gh_prev = gh_count(q, now - timedelta(weeks=2), now - timedelta(weeks=1))
            except Exception as e:  # noqa: BLE001
                run.warn(f"{topic}: {e}")
                continue
            this, prev = series[-1] + gh_now, series[-2] + gh_prev
            change = round((this - prev) / prev * 100, 1) if prev else None
            rows.append({"week": week_start.isoformat(), "topic": topic, "score": this, "change_pct": change,
                         "series": series, "notes": f"{gh_now} new GitHub projects and {series[-1]} Hacker News stories this week."})
        if rows:
            db.upsert("trend_items", rows, "week,topic")
        rising = sorted((r for r in rows if r["change_pct"] is not None), key=lambda r: -r["change_pct"])
        run.items = len(rows)
        run.summary = f"Scored {len(rows)} topics" + (f"; fastest riser is {rising[0]['topic']} ({rising[0]['change_pct']:+.0f}%)." if rising else ".")


if __name__ == "__main__":
    main()
