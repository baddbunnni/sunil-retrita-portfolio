"""CV tailor: rewrites your CV for the top job matches, using only facts from your CV.

Uses the Gemini API free tier (GEMINI_API_KEY from Google AI Studio, stored as a GitHub secret).
Only a few calls a day, so it stays inside the free limits and costs nothing.
"""
from __future__ import annotations

import os
import time
from datetime import datetime, timedelta, timezone

import requests

import config
from common import DB, agent_run
from cv import load_cv

PROMPT = """You are an expert UK CV writer. Tailor the candidate's CV to the job below.

Hard rules:
- Use ONLY facts that appear in the candidate's CV. Never invent jobs, employers, dates, grades, numbers, tools, certificates or results.
- You may reorder, regroup, shorten and reword, and choose which experience to emphasise for this job.
- Mirror the job's language where the CV genuinely supports it.
- UK spelling. Two pages at most. No photo, no date of birth, no references section.
- Do not mention this job ad, the company's name or that the CV was tailored.
- Output Markdown only, in this shape:
  # Full name
  one line of contact details exactly as in the CV
  ## Profile
  3-4 lines aimed at this role
  ## Key skills
  - bullet list (8-12 items)
  ## Experience
  ### Role, Organisation (dates)
  - achievement bullets
  ## Education
  ## Projects (only if the CV has them)
  ## Certifications (only if the CV has them)

JOB
Title: {title}
Company: {company}
Location: {location}
Description:
{description}

CANDIDATE CV
{cv}
"""


def gemini(prompt: str) -> tuple[str, str]:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    last = ""
    for model in config.GEMINI_MODELS:
        r = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": key, "Content-Type": "application/json"},
            json={"contents": [{"role": "user", "parts": [{"text": prompt}]}],
                  "generationConfig": {"temperature": 0.3, "maxOutputTokens": 4096}},
            timeout=120,
        )
        if r.status_code == 404:
            last = f"{model} not available"
            continue
        if r.status_code >= 400:
            raise RuntimeError(f"Gemini {model}: {r.status_code} {r.text[:200]}")
        parts = (((r.json().get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
        text = "".join(p.get("text", "") for p in parts).strip()
        if text.startswith("```"):
            text = text.strip("`").removeprefix("markdown").strip()
        if not text:
            raise RuntimeError(f"Gemini {model} returned no text")
        return text, model
    raise RuntimeError(last or "No Gemini model available")


def main() -> None:
    db = DB()
    with agent_run(db, "tailor") as run:
        if not os.environ.get("GEMINI_API_KEY"):
            run.summary = "Skipped: add a GEMINI_API_KEY secret to turn on tailored CVs."
            return
        cv_text, _ = load_cv(db)
        if not cv_text:
            run.summary = "Skipped: upload your CV in Settings first."
            return
        since = (datetime.now(timezone.utc) - timedelta(days=3)).strftime("%Y-%m-%dT%H:%M:%SZ")
        jobs = db.select("job_items", f"select=id,title,company,location,description,score&score=gte.{config.TAILOR_MIN_SCORE}&created_at=gte.{since}&order=score.desc&limit=20")
        done = {r["job_id"] for r in db.select("tailored_cvs", "select=job_id")}
        todo = [j for j in jobs if j["id"] not in done and j.get("description")][: config.TAILOR_PER_DAY]
        made = []
        for j in todo:
            md, model = gemini(PROMPT.format(title=j["title"], company=j.get("company") or "", location=j.get("location") or "",
                                             description=(j.get("description") or "")[:6000], cv=cv_text[:20000]))
            db.upsert("tailored_cvs", [{"job_id": j["id"], "markdown": md[:30000], "model": model}], "job_id")
            made.append(j["title"])
            time.sleep(5)  # stay well under the free per-minute limit
        run.items = len(made)
        run.summary = (f"Tailored your CV for {len(made)} role{'s' if len(made) != 1 else ''}: {', '.join(made)}." if made
                       else "No new top matches to tailor today.")


if __name__ == "__main__":
    main()
