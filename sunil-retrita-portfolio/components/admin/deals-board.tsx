"use client";

import { useState } from "react";
import type { Item } from "@/lib/admin/deals";

const gbp = (n: number) => `£${Number.isInteger(n) ? n.toLocaleString("en-GB") : n.toFixed(2)}`;
const KINDS = [["all", "Everything"], ["clothes", "Clothing"], ["shoes", "Sneakers and shoes"]] as const;

export function DealsBoard({ items }: { items: Item[] }) {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("all");
  const [min, setMin] = useState(items.some((d) => d.off > 0) ? 1 : 0);
  const shown = items.filter((d) => d.off >= min && (kind === "all" || d.shoes === (kind === "shoes")));

  if (!items.length) return <div className="a-panel a-empty">None of these shops has this brand in stock right now. Try the sale pages above.</div>;
  return (
    <>
      <div className="a-filters">
        <div className="a-seg" role="group" aria-label="Type">
          {KINDS.map(([id, name]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>)}
        </div>
        <select aria-label="Discount" value={min} onChange={(e) => setMin(Number(e.target.value))}>
          <option value={0}>Include full price</option>
          <option value={1}>Reduced only</option>
          <option value={30}>30% off or more</option>
          <option value={50}>50% off or more</option>
        </select>
        <span className="muted" role="status" style={{ fontSize: ".85rem" }}>{shown.length} item{shown.length === 1 ? "" : "s"}, biggest discount first</span>
      </div>
      {shown.length ? (
        <div className="a-deals">
          {shown.map((d) => (
            <article key={d.id} className="a-panel a-deal">
              <div className="pic">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>No picture</span>}
                {d.off > 0 && <span className="a-tag">{d.off}% off</span>}
              </div>
              <div className="muted">{d.brand}</div>
              <h4>{d.title}</h4>
              <div className="cost"><b>{gbp(d.price)}</b>{d.was && <s aria-label={`was ${gbp(d.was)}`}>{gbp(d.was)}</s>}</div>
              <div className="muted">{d.size ? `In stock in ${d.size}; check other sizes` : "Check sizes on the shop's page"}</div>
              {d.duty && <div className="muted">Ships from abroad: UK import charges may be extra</div>}
              <a className="a-btn" href={d.url} target="_blank" rel="noopener noreferrer">View at {d.shop}</a>
            </article>
          ))}
        </div>
      ) : (
        <div className="a-panel a-empty">Nothing matches those filters. Choose &quot;Include full price&quot; to see the rest.</div>
      )}
    </>
  );
}
