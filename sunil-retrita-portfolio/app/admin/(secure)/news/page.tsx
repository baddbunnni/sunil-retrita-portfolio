import { getAdmin } from "@/lib/supabase/server";
import { ago } from "@/lib/admin/agents";
import { safeUrl } from "@/lib/admin/url";
import type { News } from "@/lib/admin/types";

export default async function NewsPage() {
  const { supabase } = await getAdmin();
  const { data } = await supabase.from("news_items").select("*").order("published_at", { ascending: false, nullsFirst: false }).limit(60);
  const items = (data ?? []) as News[];
  const must = items.filter((n) => n.tags.includes("must-read")).slice(0, 3);
  const rest = items.filter((n) => !must.includes(n));
  const now = Date.now();
  const card = (n: News) => (
    <article key={n.id} className="a-story a-panel">
      <div className="src">
        {n.tags.includes("must-read") && <span className="a-tag hot">Must-read</span>}
        {n.tags.filter((t) => t !== "must-read").slice(0, 2).map((t) => <span key={t} className="a-tag">{t}</span>)}
        <span>{n.source}</span><span>{ago(n.published_at, now)}</span>
      </div>
      <h4><a href={safeUrl(n.url)} target="_blank" rel="noopener noreferrer">{n.title}</a></h4>
      {n.summary && <p>{n.summary}</p>}
    </article>
  );
  return (
    <>
      <h1 className="a-title">AI news</h1>
      <p className="a-sub">The news scout reads AI feeds every 4 hours and keeps the stories that match your interests: agents, FinTech, forecasting, UK policy and open models.</p>
      {items.length ? <div className="a-cards">{must.map(card)}{rest.map(card)}</div> : <div className="a-panel a-empty">No stories yet. They appear after the news scout&apos;s first run.</div>}
    </>
  );
}
