"""GitHub coach: a weekly look at your public GitHub with a few concrete nudges.

Uses the GitHub REST API with the workflow's own read-only token (free). Checks:
  - this week's public activity (pushes and active days)
  - your profile: bio and a profile README
  - each of your own repos: README, description, topics, licence, and whether it has gone quiet
  - recently active repos that your portfolio site doesn't feature yet
Writes up to 6 tips for the week and a small stats row, then sends one push.
"""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import requests

import config
from common import DB, agent_run, notify

API = "https://api.github.com"
LONDON = ZoneInfo("Europe/London")
_gh = requests.Session()
_gh.headers.update({"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "dashboard-github-coach"})
if os.environ.get("GITHUB_TOKEN"):
    _gh.headers["Authorization"] = f"Bearer {os.environ['GITHUB_TOKEN']}"


def gh(path: str, **kw) -> requests.Response:
    return _gh.get(f"{API}{path}", timeout=25, **kw)


def parse(ts: str | None) -> datetime | None:
    return datetime.fromisoformat(ts.replace("Z", "+00:00")) if ts else None


def build_tips(user: dict, repos: list[dict], readmes: dict[str, bool], events: list[dict], portfolio: str, now: datetime) -> tuple[list[dict], dict]:
    login = user["login"]
    week_ago = now - timedelta(days=7)
    pushes = [e for e in events if e.get("type") == "PushEvent" and (parse(e.get("created_at")) or now) >= week_ago]
    days = {parse(e["created_at"]).astimezone(LONDON).date() for e in pushes}
    commits = sum(int((e.get("payload") or {}).get("size") or 1) for e in pushes)
    stats = {"repos": len(repos), "commits_7d": commits, "active_days_7d": len(days),
             "stars": sum(r.get("stargazers_count", 0) for r in repos), "followers": user.get("followers", 0)}

    tips: list[dict] = []
    if not days:
        tips.append({"kind": "activity", "repo": None, "tip": "No public commits this week",
                     "detail": "Push one small, real improvement: a README fix, a test or a tidy-up all count. Recruiters look at the contribution graph.",
                     "link": f"https://github.com/{login}"})
    elif len(days) < 3:
        tips.append({"kind": "activity", "repo": None, "tip": f"Active on {len(days)} day{'s' if len(days) > 1 else ''} this week",
                     "detail": "Little and often reads better than one big push. Aim for three days next week.", "link": f"https://github.com/{login}"})

    if not any(r["name"].lower() == login.lower() for r in repos):
        tips.append({"kind": "profile", "repo": None, "tip": "Add a profile README",
                     "detail": f"Create a public repo called {login} with a README: who you are, what you build, and links to your best projects and site.",
                     "link": "https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-github-profile/customizing-your-profile/managing-your-profile-readme"})
    if not (user.get("bio") or "").strip():
        tips.append({"kind": "profile", "repo": None, "tip": "Add a one-line bio",
                     "detail": "Say what you do in one line, for example applied AI and data, and where you're based.", "link": "https://github.com/settings/profile"})

    portfolio_l = portfolio.lower()
    for r in repos:
        name, url = r["name"], r["html_url"]
        if name.lower() == login.lower():
            continue
        if not readmes.get(name, True):
            tips.append({"kind": "tidy", "repo": name, "tip": f"{name} has no README",
                         "detail": "Add what it does, a screenshot, how to run it and what you learned. It's the first thing anyone opens.", "link": url})
        if not (r.get("description") or "").strip():
            tips.append({"kind": "tidy", "repo": name, "tip": f"Give {name} a description",
                         "detail": "One line in the About box. It shows in search results and on your profile.", "link": url})
        if not r.get("topics"):
            tips.append({"kind": "tidy", "repo": name, "tip": f"Add topics to {name}",
                         "detail": "Three to five tags such as python, machine-learning or nextjs make it discoverable.", "link": url})
        pushed = parse(r.get("pushed_at"))
        recent = pushed and now - pushed < timedelta(days=60)
        if recent and r.get("description") and f"github.com/{login.lower()}/{name.lower()}" not in portfolio_l \
                and r["full_name"].lower() != config.PORTFOLIO_REPO.lower():
            tips.append({"kind": "portfolio", "repo": name, "tip": f"Feature {name} on your portfolio",
                         "detail": "You worked on it recently and your site doesn't link to it yet.", "link": url})
        if not r.get("license") and r.get("stargazers_count", 0) > 0:
            tips.append({"kind": "tidy", "repo": name, "tip": f"Add a licence to {name}",
                         "detail": "People have starred it; a licence (MIT is the usual choice) says they may reuse it.", "link": url})
        if pushed and now - pushed > timedelta(days=config.GITHUB_STALE_DAYS) and r.get("open_issues_count", 0) > 0:
            tips.append({"kind": "tidy", "repo": name, "tip": f"{name} has open issues and no recent work",
                         "detail": "Close what you won't do, or archive the repo so it reads as finished rather than abandoned.", "link": url})

    order = {"activity": 0, "profile": 1, "portfolio": 2, "tidy": 3}
    tips.sort(key=lambda t: order[t["kind"]])
    return tips[:6], stats


def main() -> None:
    db = DB()
    with agent_run(db, "github") as run:
        now = datetime.now(timezone.utc)
        login = config.GITHUB_USER
        u = gh(f"/users/{login}")
        u.raise_for_status()
        user = u.json()
        r = gh(f"/users/{login}/repos", params={"per_page": 100, "type": "owner", "sort": "pushed"})
        r.raise_for_status()
        repos = [x for x in r.json() if not x.get("fork") and not x.get("archived")][:30]

        readmes = {}
        for x in repos:
            res = gh(f"/repos/{x['full_name']}/readme")
            readmes[x["name"]] = res.status_code == 200

        ev = gh(f"/users/{login}/events/public", params={"per_page": 100})
        events = ev.json() if ev.ok else []
        if not ev.ok:
            run.warn(f"events: {ev.status_code}")

        pf = gh(f"/repos/{config.PORTFOLIO_REPO}/contents/{config.PORTFOLIO_PROJECTS_PATH}", headers={"Accept": "application/vnd.github.raw"})
        portfolio = pf.text if pf.ok else ""
        if not pf.ok:
            run.warn(f"portfolio file: {pf.status_code}")

        tips, stats = build_tips(user, repos, readmes, events, portfolio, now)
        week = (now.astimezone(LONDON).date() - timedelta(days=now.astimezone(LONDON).weekday())).isoformat()
        db.delete("github_tips", f"week=eq.{week}")
        if tips:
            db.upsert("github_tips", [{**t, "week": week, "rank": i + 1} for i, t in enumerate(tips)], "id")
        db.upsert("github_stats", [{**stats, "week": week}], "week")
        db.delete("github_tips", f"week=lt.{(now - timedelta(days=90)).date().isoformat()}")

        if tips:
            notify("GitHub coach", "\n".join(f"{i + 1}. {t['tip']}" for i, t in enumerate(tips[:3])), f"https://github.com/{login}")
        run.items = len(tips)
        run.summary = (f"{stats['active_days_7d']} active day{'s' if stats['active_days_7d'] != 1 else ''} and {stats['commits_7d']} commits this week across "
                       f"{stats['repos']} repos. {len(tips)} tip{'s' if len(tips) != 1 else ''} for the week.")


if __name__ == "__main__":
    main()
