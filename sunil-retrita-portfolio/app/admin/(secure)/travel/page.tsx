import Link from "next/link";
import { getAdmin } from "@/lib/supabase/server";
import { safeUrl } from "@/lib/admin/url";
import type { TravelDeal, TravelPrefs } from "@/lib/admin/types";

const fmt = (iso: string | null, opts: Intl.DateTimeFormatOptions) => (iso ? new Date(iso).toLocaleString("en-GB", { ...opts, timeZone: "Europe/London" }) : "");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/London" });
const flag = (cc: string | null) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "");

// Open the same route and dates on Google Flights or Skyscanner to see the live price (just links, no scraping).
const ymd = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(iso));
function googleUrl(d: TravelDeal) {
  const q = `Flights from BHX to ${d.destination} on ${ymd(d.depart_at)}${d.return_at ? ` through ${ymd(d.return_at)}` : ""} for 2 adults`;
  return `https://www.google.com/travel/flights?hl=en-GB&curr=GBP&q=${encodeURIComponent(q)}`;
}
function skyscannerUrl(d: TravelDeal) {
  const short = (iso: string) => ymd(iso).slice(2).replaceAll("-", "");
  const back = d.return_at ? `${short(d.return_at)}/` : "";
  return `https://www.skyscanner.net/transport/flights/bhx/${d.destination.toLowerCase()}/${short(d.depart_at)}/${back}?adultsv2=2&currency=GBP`;
}

function kind(d: TravelDeal) {
  if (!d.nights) return "Day trip";
  const out = day(d.depart_at);
  if (d.nights <= 3 && ["Thu", "Fri", "Sat"].includes(out)) return "Weekend";
  return "Short break";
}

export default async function TravelPage() {
  const { supabase } = await getAdmin();
  const [{ data }, { data: p }] = await Promise.all([
    supabase.from("travel_deals").select("*").order("price", { ascending: true }).limit(400),
    supabase.from("travel_prefs").select("*").eq("id", 1).maybeSingle()
  ]);
  const deals = (data ?? []) as TravelDeal[];
  const prefs = p as TravelPrefs | null;
  const cap = prefs?.max_price ?? 100;
  const places = new Set(deals.map((d) => d.destination)).size;

  const card = (d: TravelDeal) => {
    const link = safeUrl(d.link);
    const k = kind(d);
    return (
      <article key={d.id} className="a-job a-panel">
        <div className="a-date">
          <b>£{Math.round(d.price)}</b>
          <span>return pp</span>
        </div>
        <div>
          <h4>{flag(d.country)} {d.city ?? d.destination} <span className="muted mono" style={{ fontSize: ".8rem" }}>{d.destination}</span></h4>
          <div className="muted" style={{ fontSize: ".9rem" }}>
            {fmt(d.depart_at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            {d.return_at && <> → {fmt(d.return_at, { weekday: "short", day: "numeric", month: "short" })}</>}
            {d.airline && <> · {d.airline}</>}
          </div>
          <div className="tags">
            <span className={`a-tag${k === "Weekend" ? " hot" : k === "Day trip" ? " new" : ""}`}>{k}</span>
            <span className="a-tag">{d.nights ? `${d.nights} night${d.nights > 1 ? "s" : ""}` : "Same day"}</span>
            <span className="a-tag">{d.transfers ? `${d.transfers} stop${d.transfers > 1 ? "s" : ""}` : "Direct"}</span>
            <span className="a-tag">£{Math.round(d.price * 2)} for two</span>
          </div>
        </div>
        <div className="a-trip-links">
          <a className="a-btn primary" href={googleUrl(d)} target="_blank" rel="noopener noreferrer">Google Flights</a>
          <a className="a-btn" href={skyscannerUrl(d)} target="_blank" rel="noopener noreferrer">Skyscanner</a>
          {link && <a className="a-btn" href={link} target="_blank" rel="noopener noreferrer">Aviasales</a>}
        </div>
      </article>
    );
  };
  const section = (title: string, list: TravelDeal[], empty: string) => (
    <section style={{ marginTop: 26 }}>
      <h3 style={{ margin: "0 0 12px" }}>{title} <span className="muted mono" style={{ fontSize: ".85rem" }}>{list.length}</span></h3>
      {list.length ? <div className="a-jobs">{list.slice(0, 30).map(card)}</div> : <div className="a-panel a-empty">{empty}</div>}
    </section>
  );

  const where = prefs?.destinations?.length ? prefs.destinations.join(", ") : "anywhere in Europe";
  const dates = prefs?.date_from || prefs?.date_to
    ? `${prefs?.date_from ? fmt(prefs.date_from, { day: "numeric", month: "short" }) : "today"} to ${prefs?.date_to ? fmt(prefs.date_to, { day: "numeric", month: "short", year: "numeric" }) : "3 months ahead"}`
    : "the next 3 months";

  return (
    <>
      <h1 className="a-title">Travel deals</h1>
      <p className="a-sub">
        Return flights from Birmingham (BHX) under £{cap} per person, to {where}, for {dates}, {prefs?.min_nights ?? 0} to {prefs?.max_nights ?? 4} nights{prefs?.direct_only ? ", direct only" : ""}.{" "}
        <Link href="/admin/settings#travel">Change these</Link>.
      </p>
      <p className="muted" style={{ fontSize: ".88rem", marginTop: -6 }}>
        Prices are fares other travellers found in the last few days, so they can change. The Google Flights and Skyscanner buttons open that exact route and dates for two people, so you can check the live price and baggage rules before you book. Times are UK time.
      </p>
      {deals.length ? (
        <>
          <p className="mono muted" style={{ fontSize: ".85rem" }}>{deals.length} flights to {places} places · cheapest £{Math.round(deals[0].price)}</p>
          {section("Weekends away", deals.filter((d) => kind(d) === "Weekend"), "No weekend fares under your cap right now.")}
          {section("Day trips", deals.filter((d) => kind(d) === "Day trip"), "No same-day returns under your cap right now.")}
          {section("Short breaks", deals.filter((d) => kind(d) === "Short break"), "No other short breaks under your cap right now.")}
        </>
      ) : (
        <div className="a-panel a-empty">No flights yet. The travel agent runs at 07:10 and 19:10 once its free Travelpayouts token is added. If it has run, try a higher price cap or wider dates in Settings.</div>
      )}
    </>
  );
}
