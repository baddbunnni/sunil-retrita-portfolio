"""Reads your CV from the private Supabase bucket and keeps a text copy in the profile table."""
from __future__ import annotations

import io
import re

import config
from common import DB, now_iso


def extract_text(name: str, data: bytes) -> str:
    low = name.lower()
    if low.endswith(".pdf"):
        from pypdf import PdfReader
        return "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)
    if low.endswith(".docx"):
        from docx import Document
        doc = Document(io.BytesIO(data))
        parts = [p.text for p in doc.paragraphs]
        for t in doc.tables:
            for row in t.rows:
                parts.append(" | ".join(c.text for c in row.cells))
        return "\n".join(parts)
    return data.decode("utf-8", errors="ignore")


def skills_in(text: str) -> list[str]:
    low = f" {text.lower()} "
    return [s for s in config.SKILL_VOCAB if re.search(rf"(?<![a-z0-9]){re.escape(s)}(?![a-z0-9])", low)]


def load_cv(db: DB) -> tuple[str, list[str]]:
    """Returns (cv_text, skills). Re-reads the file only when a newer one was uploaded."""
    prof = db.select("profile", "select=cv_name,cv_updated_at,cv_text,skills&id=eq.1")
    current = prof[0] if prof else {}
    try:
        files = db.storage_list("cv")
    except Exception as e:  # noqa: BLE001
        print("CV bucket not readable:", e)
        files = []
    if not files:
        return current.get("cv_text") or "", current.get("skills") or []
    newest = files[0]
    if current.get("cv_name") == newest["name"] and current.get("cv_updated_at") == newest.get("updated_at") and current.get("cv_text"):
        return current["cv_text"], current.get("skills") or []
    text = re.sub(r"[ \t]+", " ", extract_text(newest["name"], db.storage_get("cv", newest["name"]))).strip()
    skills = skills_in(text)
    db.upsert("profile", [{"id": 1, "cv_name": newest["name"], "cv_updated_at": newest.get("updated_at"),
                           "cv_text": text[:60000], "skills": skills, "updated_at": now_iso()}], "id")
    print(f"Read CV {newest['name']}: {len(text)} characters, {len(skills)} skills")
    return text, skills
