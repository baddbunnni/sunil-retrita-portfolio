import Link from "next/link";
import { getAdmin } from "@/lib/supabase/server";
import { AGENTS, ago, londonDate } from "@/lib/admin/agents";
import type { Priority, Run } from "@/lib/admin/types";
import { Icon } from "@/components/admin/icon";

const ICON: Record<string, string> = { chief_of_staff: "shield", sneakers: "shoe", news: "news", trends: "trend", jobs: "job" };

export default async function MissionControl() {
  const { supabase } = await getAdmin();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: runs }, { data: prios }] = await Promise.all([
    supabase.from("agent_runs").select("*").gte("started_at", since).order("started_at", { ascending: false }).limit(400),
    supabase.from("priorities").select("*").eq("for_date", londonDate()).order("rank")
  ]);
  const all = (runs ?? []) as Run[];
  const priorities = (prios ?? []) as Priority[];
  const now = Date.now();

  const cards = AGENTS.map((a) => {
    const mine = all.filter((r) => r.agent === a.id);
    const last = mine[0];
    const lastDone = mine.find((r) => r.status !== "running");
    const finished = mine.filter((r) => r.status !== "running");
    const ok = finished.filter((r) => r.status === "done").length;
    const stale = !last || now - new Date(last.started_at).getTime() > a.staleHours * 36e5;
    const status = last?.status === "running" ? "running" : stale ? "stale" : last.status;
    return { ...a, last, lastDone, status, rate: finished.length ? Math.round((ok / finished.length) * 100) : null };
  });
  const finishedAll = all.filter((r) => r.status !== "running");
  const okAll = finishedAll.filter((r) => r.status === "done").length;
  const working = cards.filter((c) => c.status === "running").length;
  const problems = cards.filter((c) => c.status === "error" || c.status === "stale");
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date()));
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const label: Record<string, string> = { running: "Running", done: "Done", error: "Needs a look", stale: "Missed a run" };

  return (
    <>
      <h1 className="a-title">{hello}, Sunil</h1>
      <p className="a-sub">
        {AGENTS.length} agents on duty. {working ? `${working} working right now. ` : "None running this minute. "}
        {problems.length ? `${problems.map((p) => p.name).join(" and ")} need${problems.length === 1 ? "s" : ""} a look.` : "No problems."}
      </p>
      <div className="a-mc">
        <article className="a-cos a-panel">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h3>Today&apos;s priorities</h3>
            <span className={`a-pill ${cards[0].status}`} style={{ marginLeft: "auto" }}>Chief of Staff · {ago(cards[0].last?.started_at ?? null, now)}</span>
          </div>
          {priorities.length ? (
            <ol className="a-prio">
              {priorities.map((p) => (
                <li key={p.id}>
                  <span className="n">{p.rank}</span>
                  <div>
                    <b>{p.link ? <Link href={p.link}>{p.title}</Link> : p.title}</b>
                    {p.detail && <span>{p.detail}</span>}
                  </div>
                  <span className="src">{p.source}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">No priorities yet today. The Chief of Staff writes them at 07:00.</p>
          )}
        </article>
        <article className="a-health a-panel">
          <strong>Agent health, last 7 days</strong>
          <div>
            <div className="big">{finishedAll.length ? `${Math.round((okAll / finishedAll.length) * 100)}%` : "–"}</div>
            <div className="muted" style={{ fontSize: ".9rem" }}>of {finishedAll.length} runs finished cleanly</div>
          </div>
          <div className="a-bars">
            {cards.map((c) => (
              <div className="a-bar" key={c.id}>
                <span>{c.name}</span>
                <i><b style={{ width: `${c.rate ?? 0}%` }} /></i>
                <span className="mono">{c.rate === null ? "–" : `${c.rate}%`}</span>
              </div>
            ))}
          </div>
        </article>
      </div>

      <div className="a-agents">
        {cards.map((c) => (
          <Link key={c.id} href={c.href} className={`a-agent a-panel${c.status === "running" ? " running" : ""}`}>
            <div className="hd">
              <span className="ic"><Icon name={ICON[c.id]} /></span>
              <div>
                <h4>{c.name}</h4>
                <div className="meta">{c.every} · last run {ago(c.last?.started_at ?? null, now)}</div>
              </div>
            </div>
            <div className="find">
              {c.status === "running" ? "Working on it…" : c.last?.status === "error" ? c.last.error ?? "The last run failed." : c.lastDone?.summary ?? "Waiting for its first run."}
            </div>
            {c.status === "running" && <div className="a-scan"><b /></div>}
            <div className="ft">
              <span className={`a-pill ${c.status}`}>{label[c.status]}</span>
              <span className="meta">Open</span>
            </div>
          </Link>
        ))}
      </div>

      <section className="a-feed a-panel">
        <h3>Recent activity</h3>
        {all.length ? (
          <ol>
            {all.slice(0, 25).map((r) => (
              <li key={r.id} className={r.status}>
                <span suppressHydrationWarning>{new Date(r.started_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}</span>
                <span><b>{AGENTS.find((a) => a.id === r.agent)?.name ?? r.agent}</b></span>
                <span>{r.status === "running" ? "Started" : r.status === "error" ? `Failed: ${r.error ?? "unknown error"}` : r.summary ?? "Finished"}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">Nothing yet. Runs show here as soon as the first agent finishes.</p>
        )}
      </section>
    </>
  );
}
