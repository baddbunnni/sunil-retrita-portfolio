import { getAdmin } from "@/lib/supabase/server";
import type { Trend } from "@/lib/admin/types";

function line(v: number[]) {
  if (v.length < 2) return "";
  const mx = Math.max(...v), mn = Math.min(...v);
  return v.map((y, i) => `${((i / (v.length - 1)) * 290 + 5).toFixed(1)},${(40 - ((y - mn) / (mx - mn || 1)) * 34).toFixed(1)}`).join(" ");
}

export default async function TrendsPage() {
  const { supabase } = await getAdmin();
  const { data: latest } = await supabase.from("trend_items").select("week").order("week", { ascending: false }).limit(1);
  const week = latest?.[0]?.week as string | undefined;
  const { data } = week ? await supabase.from("trend_items").select("*").eq("week", week).order("score", { ascending: false }) : { data: [] };
  const items = (data ?? []) as Trend[];
  const top = Math.max(1, ...items.map((t) => Number(t.score)));
  return (
    <>
      <h1 className="a-title">AI trends</h1>
      <p className="a-sub">Each Monday the trend scout counts new GitHub projects and Hacker News stories for each topic, and compares them with the week before.{week ? ` Week of ${new Date(week).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : ""}</p>
      {items.length ? (
        <div className="a-cards">
          {items.map((t) => {
            const c = t.change_pct === null ? null : Math.round(Number(t.change_pct));
            const w = Math.round((Number(t.score) / top) * 100);
            return (
              <article key={t.id} className="a-trend a-panel">
                <div className="row"><h4>{t.topic}</h4>{c !== null && <span className={`chg${c < 0 ? " down" : ""}`}>{c > 0 ? "+" : ""}{c}%</span>}</div>
                <svg viewBox="0 0 300 46" preserveAspectRatio="none" role="img" aria-label={`${t.topic}, weekly mentions over ${t.series.length} weeks`}>
                  <polyline points={line(t.series)} fill="none" stroke="#6387ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="a-bar"><span className="muted">Activity</span><i><b style={{ width: `${w}%` }} /></i><span className="mono">{Math.round(Number(t.score))}</span></div>
                {t.notes && <p className="muted" style={{ margin: 0, fontSize: ".88rem" }}>{t.notes}</p>}
              </article>
            );
          })}
        </div>
      ) : <div className="a-panel a-empty">No trend report yet. The first one arrives on Monday morning, or when you run the agent by hand.</div>}
    </>
  );
}
