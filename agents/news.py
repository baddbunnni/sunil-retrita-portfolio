"""AI news scout: reads AI news feeds and keeps the stories that match Sunil's interests."""
from __future__ import annotations

import calendar
from datetime import datetime, timedelta, timezone

import feedparser

import config
from common import DB, agent_run, clean, http_get

MAX_AGE = timedelta(days=4)


def score(title: str, summary: str) -> tuple[int, list[str]]:
    text = f" {title} {title} {summary} ".lower()  # title counts twice
    pts, tags = 0, []
    for kw, (tag, p) in config.NEWS_KEYWORDS.items():
        if kw in text:
            pts += p
            if tag not in tags:
                tags.append(tag)
    return pts, tags


def main() -> None:
    db = DB()
    with agent_run(db, "news") as run:
        cutoff = datetime.now(timezone.utc) - MAX_AGE
        rows, read = {}, 0
        for source, url in config.NEWS_FEEDS:
            try:
                feed = feedparser.parse(http_get(url).content)
            except Exception as e:  # noqa: BLE001
                run.warn(f"{source}: {e}")
                continue
            for e in feed.entries[:40]:
                read += 1
                link = e.get("link", "")
                if not link.startswith("https://"):
                    continue
                t = e.get("published_parsed") or e.get("updated_parsed")
                published = datetime.fromtimestamp(calendar.timegm(t), timezone.utc) if t else None
                if published and published < cutoff:
                    continue
                title = clean(e.get("title"), 200)
                summary = clean(e.get("summary") or e.get("description"), 280)
                pts, tags = score(title, summary)
                if pts >= config.NEWS_MUST_READ_SCORE:
                    tags.insert(0, "must-read")
                rows[link] = {"url": link, "title": title, "source": source, "summary": summary,
                              "published_at": published.isoformat() if published else None,
                              "tags": tags, "score": pts}
        keep = [r for r in rows.values() if r["score"] >= 2] or sorted(rows.values(), key=lambda r: -r["score"])[:10]
        if keep:
            db.upsert("news_items", keep, "url")
        must = sum("must-read" in r["tags"] for r in keep)
        run.items = len(keep)
        run.summary = f"Kept {len(keep)} of {read} stories read" + (f", {must} marked must-read." if must else ".")


if __name__ == "__main__":
    main()
