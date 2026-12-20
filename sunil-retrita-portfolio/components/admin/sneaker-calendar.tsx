"use client";

import { useMemo, useState } from "react";
import type { Drop } from "@/lib/admin/types";
import { safeUrl } from "@/lib/admin/url";
import { StatusButtons } from "@/components/admin/status-buttons";
import type { Mark } from "@/lib/admin/status";

const BRANDS = ["Nike", "Jordan", "Zellerfeld", "Off-White", "BAPE", "Collabs", "Other"];
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hasSize = (d: Drop) => Boolean(d.sizes && (d.sizes["42"] || d.sizes["42.5"]));
const isRaffle = (d: Drop) => d.method === "draw" || d.method === "raffle";


export function SneakerCalendar({ drops: all, today, marks: initial = {} }: { drops: Drop[]; today: string; marks?: Record<string, Mark> }) {
  const t = parse(today);
  const [marks, setMarks] = useState(initial);
  const mk = (d: Drop) => (d.source_key ? marks[d.source_key] : undefined);
  const star = (d: Drop) => (mk(d) === "saved" || mk(d) === "applied" ? "★ " : "");
  const drops = all.filter((d) => mk(d) !== "hidden");
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1));
  const [filters, setFilters] = useState(new Set(BRANDS));
  // Pictures some sites refuse to show elsewhere: fall back to a placeholder instead of a broken image.
  const [expanded, setExpanded] = useState<string | null>(null);
  const [broken, setBroken] = useState<Set<number>>(new Set());
  const pic = (d: Drop) => (broken.has(d.id) ? undefined : safeUrl(d.image_url));
  const fail = (id: number) => setBroken((b) => new Set(b).add(id));
  const upcoming = drops.filter((d) => d.release_date >= today);
  const [sel, setSel] = useState<number | null>((upcoming.find((d) => d.favourite) ?? upcoming[0] ?? drops[0])?.id ?? null);

  const inFilter = (d: Drop) => {
    const b = BRANDS.includes(d.brand) ? d.brand : "Other";
    return filters.has(b) || (d.collab && filters.has("Collabs"));
  };

  const days = useMemo(() => {
    const start = new Date(month);
    start.setDate(1 - ((month.getDay() + 6) % 7));
    const out: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      if (i === 35 && d.getMonth() !== month.getMonth()) break;
      out.push(d);
    }
    return out;
  }, [month]);

  const toggle = (b: string) => setFilters((f) => { const n = new Set(f); if (n.has(b)) n.delete(b); else n.add(b); return n; });
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const pick = (d: Drop) => { setSel(d.id); const p = parse(d.release_date); setMonth(new Date(p.getFullYear(), p.getMonth(), 1)); };
  const chosen = drops.find((d) => d.id === sel);
  const soon = upcoming.filter((d) => (d.favourite || star(d)) && parse(d.release_date).getTime() - t.getTime() <= 14 * 864e5);

  return (
    <>
      <div className="a-sn">
        <div className="a-cal a-panel">
          <div className="a-cal-hd">
            <h3>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</h3>
            <button className="a-icon" type="button" aria-label="Previous month" onClick={() => shift(-1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg></button>
            <button className="a-btn" type="button" onClick={() => setMonth(new Date(t.getFullYear(), t.getMonth(), 1))}>Today</button>
            <button className="a-icon" type="button" aria-label="Next month" onClick={() => shift(1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg></button>
          </div>
          <div className="a-chips">
            {BRANDS.map((b) => (
              <button key={b} type="button" className={`a-chip${filters.has(b) ? " on" : ""}`} aria-pressed={filters.has(b)} onClick={() => toggle(b)}>{b}</button>
            ))}
          </div>
          <div className="a-dow">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d}>{d}</div>)}</div>
          <div className="a-days">
            {days.map((d) => {
              const k = key(d);
              // Your brands first, then the rest; at most 3 cards a day so the grid stays readable.
              const all = drops.filter((x) => x.release_date === k && inFilter(x)).sort((a, b) => Number(b.favourite) - Number(a.favourite));
              const open = expanded === k;
              const list = open ? all : all.slice(0, 3);
              return (
                <div key={k} className={`a-day${d.getMonth() !== month.getMonth() ? " out" : ""}${k === today ? " today" : ""}`}>
                  <span className="dn">{d.getDate()}</span>
                  {list.map((x) => (
                    <button key={x.id} type="button" aria-label={x.name} onClick={() => setSel(x.id)}
                      className={`a-drop${x.favourite ? " fav" : ""}${x.favourite && hasSize(x) ? " sz" : ""}${isRaffle(x) ? " raffle" : ""}${x.id === sel ? " sel" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {pic(x) && <img className="dimg" src={pic(x)} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => fail(x.id)} />}
                      {star(x)}{x.name}<small>{x.brand}{x.price ? ` · ${x.price}` : ""}</small>
                    </button>
                  ))}
                  {all.length > 3 && (
                    <button type="button" className="a-more" onClick={() => setExpanded(open ? null : k)}>{open ? "Show less" : `+${all.length - 3} more`}</button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="a-legend">
            <span><i style={{ background: "rgba(121,224,181,.35)" }} />Your brands, your size listed</span>
            <span><i style={{ background: "rgba(99,135,255,.4)" }} />Your brands</span>
            <span><i style={{ background: "rgba(148,163,184,.25)" }} />Other drops</span>
            <span><i style={{ border: "1px dashed var(--gold)" }} />Raffle or draw</span>
          </div>
        </div>

        <aside className="a-detail a-panel" aria-live="polite">
          {chosen ? (
            <>
              <div className={`shoe${pic(chosen) ? "" : " none"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {pic(chosen) ? <img key={chosen.id} src={pic(chosen)} alt={chosen.name} referrerPolicy="no-referrer" onError={() => fail(chosen.id)} /> : <span className="muted">{chosen.image_url ? "The site blocked this picture. Open the link to see it." : "No picture yet"}</span>}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <span className="a-tag">{chosen.brand}</span>
                {chosen.collab && <span className="a-tag new">Collab</span>}
                {isRaffle(chosen) && <span className="a-tag hot">{chosen.method === "draw" ? "Draw" : "Raffle"}</span>}
              </div>
              <h3>{chosen.name}</h3>
              {chosen.source_key && (
                <StatusButtons key={chosen.source_key} kind="drop" itemKey={chosen.source_key} title={chosen.name} company={chosen.brand} status={mk(chosen) ?? null}
                  onChange={(s) => setMarks((m) => { const n = { ...m }; if (s) n[chosen.source_key!] = s; else delete n[chosen.source_key!]; return n; })} />
              )}
              <div className="when">
                {parse(chosen.release_date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
                {chosen.release_time ? ` · ${chosen.release_time}` : ""}{chosen.price ? ` · ${chosen.price}` : ""}
              </div>
              <div className="a-sizes">
                {["42", "42.5"].map((s) => {
                  const v = chosen.sizes?.[s];
                  return (
                    <div key={s} className={`a-size${v === true ? " y" : v === false ? " n" : ""}`}>
                      EU {s}<small>{v === true ? "listed" : v === false ? "not listed" : "not known yet"}</small>
                    </div>
                  );
                })}
              </div>
              <div className="a-rets">
                {chosen.retailers.map((r, i) => (
                  <div className="a-ret" key={i}>
                    <div><b>{r.name}</b>{r.method && <div className="t">{r.method}</div>}</div>
                    {safeUrl(r.url) && <a className={`a-btn${/raffle|draw/i.test(r.method ?? "") ? " primary" : ""}`} href={safeUrl(r.url)} target="_blank" rel="noopener noreferrer">{/raffle|draw/i.test(r.method ?? "") ? "Enter" : "Open"}</a>}
                  </div>
                ))}
                {safeUrl(chosen.url) && (
                  <div className="a-ret">
                    <div><b>Release details</b><div className="t">{chosen.source}</div></div>
                    <a className="a-btn" href={safeUrl(chosen.url)} target="_blank" rel="noopener noreferrer">Read</a>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="muted">{drops.length ? "Pick a drop on the calendar to see its details." : "No drops saved yet. The sneaker agent fills this in on its next run."}</p>
          )}
        </aside>
      </div>

      <section className="a-up-wrap a-panel">
        <h3>Next 14 days for you</h3>
        {soon.length ? (
          <div className="a-up-list">
            {soon.map((x) => {
              const d = parse(x.release_date);
              const sz = x.sizes ? (x.sizes["42"] && x.sizes["42.5"] ? "42 + 42.5" : x.sizes["42"] ? "42 only" : x.sizes["42.5"] ? "42.5 only" : "no size") : "size not known";
              return (
                <button key={x.id} type="button" className="a-up" onClick={() => pick(x)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {pic(x) && <img className="thumb" src={pic(x)} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => fail(x.id)} />}
                  <div className="d">{d.getDate()}<small>{d.toLocaleDateString("en-GB", { month: "short" })}</small></div>
                  <div><b>{star(x)}{x.name}</b><span>{isRaffle(x) ? "Raffle · " : ""}{sz}</span></div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="muted">Nothing from your brands in the next two weeks.</p>
        )}
      </section>
    </>
  );
}
