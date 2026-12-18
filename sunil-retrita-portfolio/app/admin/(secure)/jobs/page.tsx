import { getAdmin } from "@/lib/supabase/server";
import { ago } from "@/lib/admin/agents";
import { safeUrl } from "@/lib/admin/url";
import type { Job } from "@/lib/admin/types";

export default async function JobsPage() {
  const { supabase } = await getAdmin();
  const since = new Date(Date.now() - 21 * 864e5).toISOString();
  const { data } = await supabase.from("job_items").select("*").gte("created_at", since).gte("score", 40).order("score", { ascending: false }).limit(100);
  const jobs = (data ?? []) as Job[];
  const now = Date.now();
  return (
    <>
      <h1 className="a-title">Job scout</h1>
      <p className="a-sub">Roles matched against your skills: applied AI, data, Python and FinTech, in Birmingham, UK hybrid or remote. Scored on skills, level and location.</p>
      {jobs.length ? (
        <div className="a-jobs">
          {jobs.map((j) => (
            <article key={j.id} className="a-job a-panel">
              <div className="a-score" style={{ background: `conic-gradient(var(--up) ${j.score}%, rgba(148,163,184,.15) 0)` }}><span>{j.score}</span></div>
              <div>
                <h4>{j.title}</h4>
                <div className="muted" style={{ fontSize: ".9rem" }}>{[j.company, j.location].filter(Boolean).join(" · ")}</div>
                {j.reasons.length > 0 && <div className="why">{j.reasons.join(" · ")}</div>}
                <div className="tags">
                  {j.salary && <span className="a-tag">{j.salary}</span>}
                  <span className="a-tag">{ago(j.posted_at, now)}</span>
                  {j.source && <span className="a-tag">{j.source}</span>}
                </div>
              </div>
              {safeUrl(j.url) && <a className="a-btn" href={safeUrl(j.url)} target="_blank" rel="noopener noreferrer">View</a>}
            </article>
          ))}
        </div>
      ) : <div className="a-panel a-empty">No matches yet. The job scout runs every morning at 06:30.</div>}
    </>
  );
}
