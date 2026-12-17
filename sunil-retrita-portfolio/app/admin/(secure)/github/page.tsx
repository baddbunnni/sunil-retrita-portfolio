import { getAdmin } from "@/lib/supabase/server";
import { safeUrl } from "@/lib/admin/url";
import type { GithubStats, GithubTip } from "@/lib/admin/types";

const KIND: Record<GithubTip["kind"], string> = { activity: "Activity", profile: "Profile", portfolio: "Portfolio", tidy: "Tidy-up" };

export default async function GithubPage() {
  const { supabase } = await getAdmin();
  const [{ data: s }, { data: t }] = await Promise.all([
    supabase.from("github_stats").select("*").order("week", { ascending: false }).limit(2),
    supabase.from("github_tips").select("*").order("week", { ascending: false }).order("rank").limit(12)
  ]);
  const stats = (s ?? []) as GithubStats[];
  const cur = stats[0];
  const prev = stats[1];
  const tips = ((t ?? []) as GithubTip[]).filter((x) => x.week === cur?.week);
  const delta = (k: keyof GithubStats) => (cur && prev ? Number(cur[k]) - Number(prev[k]) : null);
  const tile = (label: string, k: keyof GithubStats) => {
    const d = delta(k);
    return (
      <div className="a-panel a-stat" key={k}>
        <span className="muted">{label}</span>
        <b className="mono">{cur ? cur[k] : "–"}</b>
        {d !== null && d !== 0 && <span className={d > 0 ? "up" : "down"}>{d > 0 ? `+${d}` : d} on last week</span>}
      </div>
    );
  };
  return (
    <>
      <h1 className="a-title">GitHub coach</h1>
      <p className="a-sub">Every Monday the coach looks over your public GitHub and picks a few things worth doing this week. It only reads public data.</p>
      {cur ? (
        <>
          <div className="a-stats">
            {tile("Active days, last 7", "active_days_7d")}
            {tile("Commits, last 7 days", "commits_7d")}
            {tile("Public repos", "repos")}
            {tile("Stars", "stars")}
          </div>
          <h3 style={{ margin: "26px 0 12px" }}>This week</h3>
          {tips.length ? (
            <ol className="a-prio a-panel" style={{ padding: 18 }}>
              {tips.map((x) => (
                <li key={x.id}>
                  <span className="n">{x.rank}</span>
                  <div>
                    <b>{safeUrl(x.link ?? "") ? <a href={safeUrl(x.link ?? "")} target="_blank" rel="noopener noreferrer">{x.tip}</a> : x.tip}</b>
                    {x.detail && <span>{x.detail}</span>}
                  </div>
                  <span className="src">{KIND[x.kind]}</span>
                </li>
              ))}
            </ol>
          ) : <div className="a-panel a-empty">Nothing to fix this week. Nice work.</div>}
        </>
      ) : <div className="a-panel a-empty">No report yet. The coach runs on Mondays at 08:15, or use Refresh in the office.</div>}
    </>
  );
}
