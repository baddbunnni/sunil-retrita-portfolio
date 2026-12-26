"use client";

import { useState } from "react";
import { moreDeals } from "@/app/admin/(secure)/deals/actions";
import type { Found, Item } from "@/lib/admin/deals";

const gbp = (n: number) => `£${Number.isInteger(n) ? n.toLocaleString("en-GB") : n.toFixed(2)}`;
const KINDS = [["all", "Everything"], ["clothes", "Clothing"], ["shoes", "Sneakers and shoes"]] as const;
const SORTS = {
  off: ["Biggest discount", (a: Item, b: Item) => b.off - a.off || a.price - b.price],
  low: ["Price: low to high", (a: Item, b: Item) => a.price - b.price || b.off - a.off],
  high: ["Price: high to low", (a: Item, b: Item) => b.price - a.price || b.off - a.off]
} as const;
type Sort = keyof typeof SORTS;

// Remembered while the tab is open, so picking another brand keeps your order.
let lastSort: Sort = "off";

export function DealsBoard({ brand, first }: { brand: string | null; first: Found }) {
  const [items, setItems] = useState(first.items);
  const [partial, setPartial] = useState(first.partial);
  const [more, setMore] = useState(first.more);
  const [batch, setBatch] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("all");
  const [min, setMin] = useState(first.items.some((d) => d.off > 0) ? 1 : 0);
  const [sort, setSort] = useState<Sort>(lastSort);
  const fits = (d: Item) => d.off >= min && (kind === "all" || d.shoes === (kind === "shoes"));
  const shown = items.filter(fits).sort(SORTS[sort][1]);

  async function findMore() {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const got = await moreDeals(brand, batch);
      if (!got) return setMsg("The search didn't answer. Try again in a minute.");
      const have = new Set(items.map((d) => d.id));
      const fresh = got.items.filter((d) => !have.has(d.id));
      const match = fresh.filter(fits).length;
      setItems([...items, ...fresh]);
      setPartial(partial || got.partial);
      setMore(got.more);
      setBatch(batch + 1);
      setMsg(!fresh.length ? "Nothing new in that search." : `Found ${fresh.length} more, ${match === fresh.length ? "all" : match || "none"} matching your filters. They're sorted into the list above.`);
    } catch {
      setMsg("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {partial && <p className="a-err" role="status">Part of the search failed, so some items are missing. Reload to try again.</p>}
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
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort((lastSort = e.target.value as Sort))}>
          {Object.entries(SORTS).map(([id, [name]]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="muted" style={{ fontSize: ".85rem" }}>Showing {shown.length} of {items.length} found</span>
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
        <div className="a-panel a-empty">{items.length ? "Nothing matches those filters. Choose \"Include full price\" to see the rest." : "Nothing in stock from this first search."}</div>
      )}
      <div className="a-more-deals">
        {msg && <p className="muted" role="status">{msg}</p>}
        {more
          ? <button type="button" className="a-btn primary" onClick={findMore} disabled={busy}>{busy ? "Searching the shops…" : "Find more"}</button>
          : <p className="muted">That&apos;s everything these searches found.{brand ? "" : " Pick a brand to search it in more depth."}</p>}
      </div>
    </>
  );
}
