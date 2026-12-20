"""CV tailor: rewrites parts of your CV for a chosen job, keeping your Word layout.

How it works
  * You press "Tailor my CV" on a job (Jobs page). That adds a request; this agent picks it up.
    It also tailors a couple of brand-new top matches a day without being asked.
  * It reads your CV (the .docx you uploaded in Settings) and asks Gemini to rewrite three parts for
    the job: the personal statement, the key skills lines (bold skill, plain description) and the
    bullet points of your current role. Everything else, and all fonts and layout, stay as they are.
  * Gemini may only use facts already in your CV. Any rewritten line that adds a number your CV
    doesn't have is thrown away and the original line kept.
  * Your name, address, phone and email are never sent: only the CV from the first section heading on,
    with any email, phone, postcode or link removed.
  * The finished Word file goes to a private bucket that only your signed-in session can download.

Uses the Gemini API free tier: GEMINI_API_KEY from aistudio.google.com as a GitHub secret. A handful of
calls a day, well inside the free limits, so it costs nothing. Note that on the free tier Google may use
what you send to improve its products.
"""
from __future__ import annotations

import copy
import io
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone

import requests
from docx import Document
from docx.text.paragraph import Paragraph

import config
from common import DB, agent_run, clean, now_iso

API = "https://generativelanguage.googleapis.com/v1beta"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


# ---------------------------------------------------------------- reading the CV

def is_heading(p: Paragraph) -> bool:
    return p.style.name.lower().startswith("heading") and 0 < len(p.text.strip()) < 40


def is_bullet(p: Paragraph) -> bool:
    ppr = p._p.pPr
    return ppr is not None and ppr.numPr is not None and bool(p.text.strip())


def redact(text: str) -> str:
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[email]", text)
    text = re.sub(r"https?://\S+|www\.\S+|linkedin\.com/\S+|github\.com/\S+", "[link]", text)
    text = re.sub(r"(?<!\d)(?:\+44\s?|0)\d(?:[\s-]?\d){8,10}(?!\d)", "[phone]", text)
    text = re.sub(r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b", "[postcode]", text)
    return text


class CvDoc:
    """Finds the parts of a .docx CV that the tailor rewrites."""

    def __init__(self, data: bytes):
        self.doc = Document(io.BytesIO(data))
        paras = self.doc.paragraphs
        self.sections: list[tuple[str, list[Paragraph]]] = []
        for p in paras:
            if is_heading(p):
                self.sections.append((p.text.strip().lower(), []))
            elif self.sections:
                self.sections[-1][1].append(p)
        self.statement = self._first(r"statement|profile|summary|about")
        self.statement = [p for p in self.statement if len(p.text.strip()) > 40][:3]
        self.skills = [p for p in self._first(r"skill") if p.runs and p.runs[0].bold and len(p.text.strip()) > 10][:10]
        self.bullets = [p for p in self._first(r"current|experience|employment") if is_bullet(p)][:10]

    def _first(self, pattern: str) -> list[Paragraph]:
        for name, ps in self.sections:
            if re.search(pattern, name):
                return ps
        return []

    @property
    def usable(self) -> bool:
        return bool(self.statement or self.skills or self.bullets)

    def text(self) -> str:
        """The CV from the first heading on: no name or contact block."""
        out = []
        for name, ps in self.sections:
            out.append(f"\n## {name.title()}")
            out += [p.text.strip() for p in ps if p.text.strip()]
        return redact("\n".join(out)).strip()

    def parts(self) -> dict:
        def split(p: Paragraph) -> dict:
            label = "".join(r.text for r in p.runs if r.bold).strip()
            rest = p.text.strip()[len(label):].strip().lstrip("–-—: ").strip() if p.text.strip().startswith(label) else p.text.strip()
            return {"label": label, "text": rest}
        return {
            "statement": " ".join(p.text.strip() for p in self.statement),
            "skills": [split(p) for p in self.skills],
            "bullets": [p.text.strip() for p in self.bullets],
        }


def set_text(p: Paragraph, text: str) -> None:
    """New text in the paragraph's first run, so it keeps that run's font."""
    if not p.runs:
        p.add_run(text)
        return
    p.runs[0].text = text
    for r in p.runs[1:]:
        r.text = ""


def set_skill(p: Paragraph, label: str, text: str) -> None:
    bold = p.runs[0]
    plain = next((r for r in p.runs[1:] if not r.bold), None)
    if plain is None:
        plain = p.add_run()
        plain._r.get_or_add_rPr()
        if bold._r.rPr is not None:
            plain._r.remove(plain._r.rPr)
            plain._r.insert(0, copy.deepcopy(bold._r.rPr))
        plain.bold = False
    for r in p.runs:
        if r is not bold and r is not plain:
            r.text = ""
    bold.text = label.strip() + " "
    plain.text = "– " + text.strip()


def remove(p: Paragraph) -> None:
    p._p.getparent().remove(p._p)


# ---------------------------------------------------------------- guard against made-up facts

def numbers(s: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)?%?", s))


WORD = re.compile(r"[a-z][a-z+#-]{3,}")
# Words that make a CV sound inflated, or claim more than it shows.
PUFFERY = {"proven", "rigorous", "rigorously", "guarantee", "guaranteeing", "leveraging", "leverage", "spearheaded",
           "spearheading", "world-class", "cutting-edge", "synergy", "synergies", "expert", "expertise", "seasoned"}


def borrowed(title: str, cv_text: str) -> set[str]:
    """Words from the job title that the CV never uses, such as an industry or a seniority he hasn't got."""
    cv = set(WORD.findall(cv_text.lower()))
    return {w for w in WORD.findall(title.lower()) if w not in cv and w.rstrip("s") not in cv}


def honest(new: str, cv_text: str, avoid: set[str] = frozenset()) -> bool:
    """A rewritten line may not bring in figures that aren't in the CV, borrow claims from the job title, or puff."""
    words = set(WORD.findall(new.lower()))
    cv = set(WORD.findall(cv_text.lower()))
    return numbers(new) <= numbers(cv_text) and not (words & avoid) and not ((words & PUFFERY) - cv)


# ---------------------------------------------------------------- Gemini

class GeminiBusy(RuntimeError):
    """Every model we tried was overloaded or rate-limited: leave the job queued for the next run."""


def pick_models(key: str) -> list[str]:
    """Free Flash models to try, best first. The first is used unless it is busy."""
    if config.GEMINI_MODEL:
        return [config.GEMINI_MODEL, "gemini-flash-latest", "gemini-flash-lite-latest"]
    # The key goes in the x-goog-api-key header, never ?key= or a Bearer token: new AI Studio keys
    # (starting "AQ.") only work this way.
    r = requests.get(f"{API}/models", headers={"x-goog-api-key": key}, params={"pageSize": 200}, timeout=30)
    if r.status_code in (400, 401, 403):
        raise RuntimeError(f"Gemini rejected the key ({google_error(r)}). Check the GEMINI_API_KEY secret was pasted whole, with no quotes or spaces.")
    if r.status_code >= 400:
        return ["gemini-flash-latest", "gemini-flash-lite-latest"]
    names = [m["name"].split("/")[-1] for m in r.json().get("models", []) if "generateContent" in m.get("supportedGenerationMethods", [])]

    def version(n: str) -> tuple:
        v = re.search(r"gemini-(\d+)(?:\.(\d+))?", n)
        return (int(v[1]), int(v[2] or 0), "preview" not in n)
    flash = sorted((n for n in names if re.fullmatch(r"gemini-\d+(\.\d+)?-flash(-preview)?(-\d+-\d+)?", n)), key=version, reverse=True)
    lite = sorted((n for n in names if re.fullmatch(r"gemini-\d+(\.\d+)?-flash-lite(-preview)?(-\d+-\d+)?", n)), key=version, reverse=True)
    # Each model has its own capacity, so when one is overloaded another usually isn't.
    order = [n for n in ("gemini-flash-latest",) if n in names] + flash[:2] + [n for n in ("gemini-flash-lite-latest",) if n in names] + lite[:1]
    order = list(dict.fromkeys(order))
    if not order:
        raise RuntimeError("No Gemini Flash model is available to this key.")
    return order


def google_error(r: requests.Response) -> str:
    try:
        err = r.json().get("error", {})
        reason = next((d.get("reason") for d in err.get("details", []) if d.get("reason")), "")
        return f"{r.status_code} {err.get('status', '')} {reason}".strip()
    except ValueError:
        return str(r.status_code)


BUSY = (429, 500, 502, 503, 504)
WAITS = (10, 30)  # seconds before the 2nd and 3rd try on the same model


def gemini_json(key: str, models: list[str], prompt: str) -> tuple[dict, str]:
    """Ask the first model that isn't busy. Returns (reply, model used)."""
    last = ""
    for model in models:
        for attempt in range(len(WAITS) + 1):
            try:
                r = requests.post(f"{API}/models/{model}:generateContent", headers={"x-goog-api-key": key}, timeout=120, json={
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.3, "maxOutputTokens": 4096, "responseMimeType": "application/json"},
                })
            except requests.RequestException as e:
                last = f"{model}: {type(e).__name__}"
                if attempt < len(WAITS):
                    time.sleep(WAITS[attempt])
                continue
            if r.status_code in BUSY:
                last = f"{model}: {google_error(r)}"
                if attempt < len(WAITS):
                    wait = r.headers.get("Retry-After", "")
                    time.sleep(min(int(wait), 60) if wait.isdigit() else WAITS[attempt])
                continue
            if r.status_code == 404:  # model retired or not on this key: try the next one
                last = f"{model}: not available"
                break
            if r.status_code >= 400:
                raise RuntimeError(f"Gemini {google_error(r)}: {clean(r.text, 160)}")
            parts = (((r.json().get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
            text = "".join(p.get("text", "") for p in parts).strip().removeprefix("```json").removesuffix("```").strip()
            return json.loads(text), model
        print(f"Gemini busy, moving on: {last}")
    raise GeminiBusy(f"Gemini is busy right now ({last}). Still queued: it will try again on the next run.")


PROMPT = """You are an expert UK CV writer helping a candidate apply for the job below.
Rewrite ONLY the parts given in PARTS so they fit this job better.

Rules:
- Use only facts found in the CV. Never invent employers, tools, numbers, grades, results or responsibilities.
- Reword, reorder and choose emphasis; mirror the job's wording only where the CV genuinely supports it.
- Never claim the job's industry, domain or seniority (for example "banking", "lead", "pipelines") unless the CV
  itself says it. Skill labels must name skills the CV shows, not the job's requirements.
- Keep the candidate's plain, specific wording and details (product names, who he worked with). Change only what
  helps this job. UK spelling, no first person "I" in bullets, and no puffery such as "proven", "rigorous",
  "leveraging", "engineering" for ordinary work, or "guarantee".
- Skill descriptions keep the CV's own sentence style.
- Keep each item about as long as the original (within 15%) so the CV stays at two pages.
- statement: one paragraph. skills: exactly {n_skills} items, each a short bold label (2-6 words) and a one-sentence
  description of how the CV shows it; reorder so the most relevant come first. bullets: exactly {n_bullets} items,
  most relevant first, each starting with a verb.
- Do not mention the company name or that this was tailored.

Reply with JSON only:
{{"statement": "...", "skills": [{{"label": "...", "text": "..."}}], "bullets": ["..."], "notes": "one or two sentences on what you emphasised"}}

JOB
Title: {title}
Company: {company}
Description:
{description}

CV (contact details removed)
{cv}

PARTS
{parts}
"""


# ---------------------------------------------------------------- one job

def tailor_one(key: str, models: list[str], cv_bytes: bytes, job: dict) -> tuple[bytes, str, str]:
    doc = CvDoc(cv_bytes)
    if not doc.usable:
        raise RuntimeError("Couldn't find a statement, key skills or current-role bullets in your CV. Upload it as a .docx with Word headings.")
    parts = doc.parts()
    cv_text = doc.text()
    avoid = borrowed(job["title"], cv_text)
    out, model = gemini_json(key, models, PROMPT.format(
        n_skills=len(parts["skills"]), n_bullets=len(parts["bullets"]), title=job["title"], company=job.get("company") or "",
        description=(job.get("description") or "(no description saved: tailor to the job title)")[:6000],
        cv=cv_text[:15000], parts=json.dumps(parts, ensure_ascii=False)))

    kept = 0
    st = clean(out.get("statement"), 1200)
    if doc.statement and st and honest(st, cv_text, avoid):
        set_text(doc.statement[0], st)
        for p in doc.statement[1:]:
            remove(p)
    else:
        kept += 1
    for p, s in zip(doc.skills, out.get("skills") or []):
        label, text = clean(s.get("label"), 60), clean(s.get("text"), 400)
        if label and text and honest(label + " " + text, cv_text, avoid):
            set_skill(p, label, text)
        else:
            kept += 1
    for p, b in zip(doc.bullets, out.get("bullets") or []):
        b = clean(b, 400)
        if b and honest(b, cv_text, avoid):
            set_text(p, b)
        else:
            kept += 1
    buf = io.BytesIO()
    doc.doc.save(buf)
    notes = clean(out.get("notes"), 400)
    if kept:
        notes += f" ({kept} line{'s' if kept > 1 else ''} kept as in your CV.)"
    return buf.getvalue(), notes, model


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:50] or "job"


def main() -> None:
    db = DB()
    with agent_run(db, "tailor") as run:
        key = os.environ.get("GEMINI_API_KEY", "").strip().strip("'\"").strip()
        try:
            asked = db.select("tailored_cvs", "select=id,job_url,title,company&status=eq.requested&order=requested_at&limit=20")
        except RuntimeError:
            run.summary = "Skipped: run migration 007 in Supabase first."
            return
        if not key:
            run.summary = "Skipped: add the free GEMINI_API_KEY secret to turn on tailored CVs."
            return
        files = db.storage_list("cv")
        if not files or not files[0]["name"].lower().endswith(".docx"):
            msg = "Upload your CV as a Word (.docx) file in Settings so the tailor can keep its layout."
            for a in asked:
                db.update("tailored_cvs", f"id=eq.{a['id']}", {"status": "error", "error": msg, "updated_at": now_iso()})
            run.summary = "Skipped: " + msg
            return
        cv_bytes = db.storage_get("cv", files[0]["name"])

        # Your requests first, then a couple of brand-new strong matches.
        todo = list(asked)
        since = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
        made_today = db.select("tailored_cvs", f"select=id&requested_at=gte.{since}&limit=50")
        room = max(0, config.TAILOR_AUTO_PER_DAY - max(0, len(made_today) - len(asked)))
        if room:
            known = {r["job_url"] for r in db.select("tailored_cvs", "select=job_url&limit=5000")}
            fresh = (datetime.now(timezone.utc) - timedelta(days=config.JOB_MAX_AGE_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
            # Only recent, right-level roles: not ones posted months ago or tagged Senior.
            top = db.select("job_items", f"select=url,title,company,tags&score=gte.{config.TAILOR_AUTO_SCORE}&created_at=gte.{since}"
                                         f"&or=(posted_at.is.null,posted_at.gte.{fresh})&order=score.desc&limit=20")
            top = [j for j in top if "Senior" not in (j.get("tags") or [])]
            for j in [j for j in top if j["url"] not in known][:room]:
                row = db.insert("tailored_cvs", {"job_url": j["url"], "title": j["title"], "company": j.get("company"), "status": "requested"})
                todo.append(row)
        todo = todo[: config.TAILOR_MAX_PER_RUN]
        if not todo:
            run.summary = "No CVs to tailor right now."
            return

        try:
            models = pick_models(key)
        except Exception as e:  # noqa: BLE001 - show the reason on each waiting job, then fail the run
            for t in todo:
                db.update("tailored_cvs", f"id=eq.{t['id']}", {"status": "error", "error": clean(str(e), 300), "updated_at": now_iso()})
            raise
        print("Gemini models:", ", ".join(models), "· key type:", "AQ." if key.startswith("AQ.") else "AIza" if key.startswith("AIza") else "other")
        fresh_cut = (datetime.now(timezone.utc) - timedelta(days=config.JOB_MAX_AGE_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
        done = waiting = 0
        for i, t in enumerate(todo):
            job = (db.select("job_items", f"select=title,company,description,posted_at&url=eq.{requests.utils.quote(t['job_url'], safe='')}&limit=1") or [{}])[0]
            posted = job.get("posted_at")
            job = {"title": job.get("title") or t.get("title") or "", "company": job.get("company") or t.get("company"), "description": job.get("description")}
            try:
                data, notes, model = tailor_one(key, models, cv_bytes, job)
                if posted and posted < fresh_cut:
                    notes = f"Heads up: this role was posted over {config.JOB_MAX_AGE_DAYS} days ago and may have closed. " + notes
                name = f"{t['id']}-{slug(job['title'])}.docx"
                db.storage_put("tailored", name, data, DOCX)
                db.update("tailored_cvs", f"id=eq.{t['id']}", {"status": "done", "file_name": name, "notes": notes, "model": model, "error": None, "updated_at": now_iso()})
                done += 1
            except GeminiBusy as e:
                # Not the job's fault: keep it queued (the next run picks it up) and stop asking for now.
                rest = todo[i:]
                waiting = len(rest)
                for w in rest:
                    db.update("tailored_cvs", f"id=eq.{w['id']}", {"status": "requested", "error": clean(str(e), 300), "updated_at": now_iso()})
                run.warn(str(e))
                break
            except Exception as e:  # noqa: BLE001 - record and carry on with the next one
                run.warn(f"{job['title']}: {e}")
                db.update("tailored_cvs", f"id=eq.{t['id']}", {"status": "error", "error": clean(str(e), 300), "updated_at": now_iso()})
            time.sleep(6)  # stay well under the free per-minute limit
        run.items = done
        run.summary = f"Tailored your CV for {done} of {len(todo)} role{'s' if len(todo) != 1 else ''}."
        if waiting:
            run.summary += f" Gemini was busy, so {waiting} will be tried again next run."


if __name__ == "__main__":
    main()
