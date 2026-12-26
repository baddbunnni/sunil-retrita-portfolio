import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/supabase/server";
import { bapeStock } from "@/lib/admin/deals";
import { ShopCheck } from "@/components/admin/shop-check";

export const dynamic = "force-dynamic";

// These shops' prices aren't read by the dashboard: the links open their own sale pages.
const SALES: { brand: string; links: [string, string][] }[] = [
  {
    brand: "Off-White",
    links: [
      ["Flannels clearance", "https://www.flannels.com/men/mens-clearance-brands/off-white"],
      ["Official site sale", "https://www.off---white.com/en-gb/sale/for-men/"],
      ["SSENSE sale", "https://www.ssense.com/en-gb/men/sale/designers/off-white/clothing"]
    ]
  },
  {
    brand: "Palm Angels",
    links: [
      ["Flannels clearance", "https://www.flannels.com/men/mens-clearance-brands/palm-angels"],
      ["Official site sale", "https://www.palmangels.com/en-gb/sale-selection/sale-selection-men/"]
    ]
  },
  {
    brand: "BAPE",
    links: [
      ["Flannels, all BAPE", "https://www.flannels.com/a-bathing-ape"],
      ["BAPE UK", "https://uk.bape.com/collections/gender-men"]
    ]
  }
];

const gbp = (n: number) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`;

async function BapeStock() {
  const found = await bapeStock();
  if (!found) return <div className="a-panel a-empty">The live search didn&apos;t answer just now. Reload in a minute, or open BAPE UK above.</div>;
  const { items, partial } = found;
  const reduced = items.filter((d) => d.off > 0).length;
  if (!items.length) return <div className="a-panel a-empty">No clothing came back from BAPE UK{partial ? ", but part of the search failed. Reload to try again" : ""}.</div>;
  return (
    <>
      <p className="muted" role="status" style={{ fontSize: ".9rem", marginTop: 0 }}>
        {reduced ? `${reduced} of these ${items.length} items ${reduced === 1 ? "is" : "are"} reduced, shown first.` : `None of these ${items.length} items are reduced today, so these are full prices, cheapest first.`}
        {partial && " Part of the search failed, so some items are missing."}
      </p>
      <div className="a-deals">
        {items.map((d) => (
          <article key={d.id} className="a-panel a-deal">
            <div className="pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {d.image ? <img src={d.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>No picture</span>}
              {d.off > 0 && <span className="a-tag">{d.off}% off</span>}
            </div>
            <h4>{d.title}</h4>
            <div className="cost"><b>{gbp(d.price)}</b>{d.was && <s aria-label={`was ${gbp(d.was)}`}>{gbp(d.was)}</s>}</div>
            {d.sizes.length > 0 && <div className="muted">In stock in {d.sizes.join(", ")}; other sizes may be too</div>}
            <a className="a-btn" href={d.url} target="_blank" rel="noopener noreferrer">View at BAPE UK</a>
          </article>
        ))}
      </div>
    </>
  );
}

export default async function DealsPage() {
  const { user } = await getAdmin();
  if (!user) redirect("/admin/login");
  return (
    <>
      <h1 className="a-title">Clothing deals</h1>
      <p className="a-sub">Off-White, Palm Angels and BAPE from the brands themselves and established shops only. No eBay and no resale sites.</p>
      <div className="a-shops">
        {SALES.map((s) => (
          <section key={s.brand} className="a-panel">
            <h3>{s.brand}</h3>
            <div className="links">
              {s.links.map(([label, href]) => <a key={href} className="a-btn" href={href} target="_blank" rel="noopener noreferrer">{label}</a>)}
            </div>
          </section>
        ))}
        <section className="a-panel">
          <h3>Frasers Plus prices</h3>
          <p className="muted">Some Flannels items are cheaper still if you pay with Frasers Plus. It&apos;s a credit account (29.9% APR representative, variable). Pay in 3 is interest free, but missed payments can affect your credit score.</p>
          <div className="links"><a className="a-btn" href="https://www.flannels.com/frasers-plus-exclusive-prices" target="_blank" rel="noopener noreferrer">Flannels Plus prices</a></div>
        </section>
      </div>
      <ShopCheck />
      <h3 style={{ margin: "26px 0 6px" }}>In stock at BAPE UK right now</h3>
      <Suspense fallback={<div className="a-panel a-empty" role="status">Searching BAPE UK…</div>}>
        <BapeStock />
      </Suspense>
    </>
  );
}
