import { getAdmin } from "@/lib/supabase/server";
import { safeUrl } from "@/lib/admin/url";
import type { EventItem } from "@/lib/admin/types";

const fmt = (iso: string | null, opts: Intl.DateTimeFormatOptions) => (iso ? new Date(iso).toLocaleString("en-GB", { ...opts, timeZone: "Europe/London" }) : "");

function when(e: EventItem, now: number) {
  if (e.kind === "hackathon" && e.starts_at && Date.parse(e.starts_at) < now && e.ends_at) return `Open now · closes ${fmt(e.ends_at, { day: "numeric", month: "short" })}`;
  if (e.kind === "hackathon" && e.ends_at) return `${fmt(e.starts_at, { day: "numeric", month: "short" })} to ${fmt(e.ends_at, { day: "numeric", month: "short" })}`;
  return fmt(e.starts_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default async function EventsPage() {
  const { supabase } = await getAdmin();
  const { data } = await supabase.from("event_items").select("*").order("starts_at", { ascending: true, nullsFirst: false }).limit(150);
  const all = (data ?? []) as EventItem[];
  const now = Date.now();
  const local = all.filter((e) => !e.online);
  const hacks = all.filter((e) => e.online && e.kind === "hackathon").sort((a, b) => b.score - a.score);
  const meets = all.filter((e) => e.online && e.kind === "meetup");

  const card = (e: EventItem) => {
    const d = e.starts_at && !(e.kind === "hackathon" && Date.parse(e.starts_at) < now) ? e.starts_at : e.ends_at;
    return (
      <article key={e.id} className="a-job a-panel">
        <div className="a-date">
          <b>{fmt(d, { day: "numeric" }) || "–"}</b>
          <span>{fmt(d, { month: "short" })}</span>
        </div>
        <div>
          <h4>{e.title}</h4>
          <div className="muted" style={{ fontSize: ".9rem" }}>{[when(e, now), e.online ? "Online" : e.location, e.organiser].filter(Boolean).join(" · ")}</div>
          <div className="tags">
            <span className={`a-tag${e.score >= 70 ? " hot" : e.score >= 55 ? " new" : ""}`}>{e.score}% fit</span>
            {e.prize && <span className="a-tag">{e.prize} prizes</span>}
            {e.tags.slice(0, 3).map((t) => <span key={t} className="a-tag">{t}</span>)}
            {e.source && <span className="a-tag">{e.source}</span>}
          </div>
        </div>
        {safeUrl(e.url) && <a className="a-btn" href={safeUrl(e.url)} target="_blank" rel="noopener noreferrer">Open</a>}
      </article>
    );
  };
  const section = (title: string, list: EventItem[], empty: string) => (
    <section style={{ marginTop: 26 }}>
      <h3 style={{ margin: "0 0 12px" }}>{title} <span className="muted mono" style={{ fontSize: ".85rem" }}>{list.length}</span></h3>
      {list.length ? <div className="a-jobs">{list.slice(0, 30).map(card)}</div> : <div className="a-panel a-empty">{empty}</div>}
    </section>
  );

  return (
    <>
      <h1 className="a-title">Events</h1>
      <p className="a-sub">Hackathons and tech meetups in Birmingham or online. The event scout checks Devpost, MLH and a list of Meetup groups every morning and scores each event on how well it fits applied AI, data, Python and FinTech.</p>
      {all.length ? (
        <>
          {section("In Birmingham", local, "Nothing in person around Birmingham right now.")}
          {section("Online hackathons", hacks, "No online hackathons open right now.")}
          {section("Online meetups", meets, "No on-topic online meetups right now.")}
        </>
      ) : <div className="a-panel a-empty">No events yet. The event scout runs every morning at 05:50.</div>}
    </>
  );
}
