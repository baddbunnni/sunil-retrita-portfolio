"use client";

import { useMemo, useState } from "react";
import { ago } from "@/lib/admin/agents";
import { safeUrl } from "@/lib/admin/url";
import { StatusButtons } from "@/components/admin/status-buttons";
import type { Mark } from "@/lib/admin/status";
import type { Job } from "@/lib/admin/types";
import { TailorButton, type Tailored } from "@/components/admin/tailor-button";

type View = "new" | "saved" | "applied" | "hidden";
const REGIONS = ["Birmingham", "Remote", "London", "UK"];

export function JobsBoard({ jobs, initial, tailored = {} }: { jobs: Job[]; initial: Record<string, Mark>; tailored?: Record<string, Tailored> }) {
  const [marks, setMarks] = useState(initial);
  const [view, setView] = useState<View>("new");
  const [where, setWhere] = useState("");
  const [source, setSource] = useState("");
  const [early, setEarly] = useState(false);
  const now = Date.now();

  const sources = useMemo(() => [...new Set(jobs.map((j) => (j.source ?? "").replace(/ careers$/, " (company)")))].filter(Boolean).sort(), [jobs]);
  const count = (v: View) => jobs.filter((j) => (v === "new" ? !marks[j.url] : marks[j.url] === v)).length;
  const list = jobs.filter((j) => {
    const m = marks[j.url];
    if (view === "new" ? m : m !== view) return false;
    if (where && !(j.tags ?? []).includes(where)) return false;
    if (source && (j.source ?? "").replace(/ careers$/, " (company)") !== source) return false;
    if (early && !(j.tags ?? []).some((t) => t === "Graduate" || t === "Junior")) return false;
    return true;
  });

  const seg = (v: View, label: string) => (
    <button type="button" aria-pressed={view === v} onClick={() => setView(v)}>{label} <span className="mono">{count(v)}</span></button>
  );
  return (
    <>
      <div className="a-filters">
        <div className="a-seg" role="group" aria-label="Show">
          {seg("new", "To review")}
          {seg("saved", "Saved")}
          {seg("applied", "Applied")}
          {seg("hidden", "Hidden")}
        </div>
        <select value={where} onChange={(e) => setWhere(e.target.value)} aria-label="Location">
          <option value="">Anywhere</option>
          {REGIONS.map((r) => <option key={r} value={r}>{r === "UK" ? "Elsewhere in the UK" : r}</option>)}
        </select>
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source">
          <option value="">All sources</option>
          {sources.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label><input type="checkbox" checked={early} onChange={(e) => setEarly(e.target.checked)} /> Graduate and junior only</label>
      </div>
      {list.length ? (
        <div className="a-jobs">
          {list.slice(0, 100).map((j) => (
            <article key={j.id} className="a-job a-panel">
              <div className="a-score" style={{ background: `conic-gradient(var(--up) ${j.score}%, rgba(148,163,184,.15) 0)` }}><span>{j.score}</span></div>
              <div>
                <h4>{j.title}</h4>
                <div className="muted" style={{ fontSize: ".9rem" }}>{[j.company, j.location].filter(Boolean).join(" · ")}</div>
                {j.reasons.length > 0 && <div className="why">{j.reasons.join(" · ")}</div>}
                <div className="tags">
                  {(j.tags ?? []).filter((t) => t === "Graduate" || t === "Junior").map((t) => <span key={t} className="a-tag new">{t}</span>)}
                  {j.salary && <span className="a-tag">{j.salary}</span>}
                  <span className="a-tag">{ago(j.posted_at, now)}</span>
                  {j.source && <span className="a-tag">{j.source}</span>}
                </div>
                <StatusButtons kind="job" itemKey={j.url} title={j.title} company={j.company} status={marks[j.url] ?? null}
                  onChange={(s) => setMarks((m) => { const n = { ...m }; if (s) n[j.url] = s; else delete n[j.url]; return n; })} />
                {marks[j.url] !== "hidden" && <TailorButton url={j.url} title={j.title} company={j.company} initial={tailored[j.url]} />}
              </div>
              {safeUrl(j.url) && <a className="a-btn" href={safeUrl(j.url)} target="_blank" rel="noopener noreferrer">View</a>}
            </article>
          ))}
        </div>
      ) : (
        <div className="a-panel a-empty">
          {jobs.length ? "Nothing here with these filters." : "No matches yet. The job scout runs every morning at 06:30."}
        </div>
      )}
    </>
  );
}
