import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/supabase/server";
import { BRANDS, findItems, type Brand } from "@/lib/admin/deals";
import { DealsBoard } from "@/components/admin/deals-board";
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
  },
  {
    brand: "Alexander McQueen",
    links: [["Flannels sale", "https://www.flannels.com/outlet-brands/alexander-mcqueen"]]
  },
  {
    brand: "Heron Preston",
    links: [["Flannels clearance", "https://www.flannels.com/men/mens-clearance-brands/heron-preston"]]
  },
  {
    brand: "Balenciaga",
    links: [["Flannels sale", "https://www.flannels.com/outlet-brands/balenciaga"]]
  }
];

async function Live({ brand }: { brand: Brand | null }) {
  const found = await findItems(brand);
  if (!found) return <div className="a-panel a-empty">The live search didn&apos;t answer just now. Reload in a minute, or use the sale pages above.</div>;
  return (
    <>
      {found.partial && <p className="a-err" role="status">Part of the search failed, so some items are missing. Reload to try again.</p>}
      <DealsBoard items={found.items} />
    </>
  );
}

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ brand?: string | string[] }> }) {
  const { user } = await getAdmin();
  if (!user) redirect("/admin/login");
  const pick = (await searchParams).brand;
  const brand = BRANDS.find((b) => b.id === pick) ?? null;
  return (
    <>
      <h1 className="a-title">Clothing deals</h1>
      <p className="a-sub">Your brands, from their own shops and established designer retailers only. No eBay and no resale sites.</p>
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
      <h3 id="live" style={{ margin: "26px 0 6px" }}>Live from trusted shops</h3>
      <p className="muted" style={{ fontSize: ".88rem", marginTop: 0 }}>
        Searched when you open this page, at Browns, TheDoubleF, Nugnes 1920, Antonioli, Kith and Feature, plus BAPE UK for BAPE. Sneakers are searched in EU 42 and 42.5. Pick a brand to see more of it.
      </p>
      <nav className="a-brands" aria-label="Brand">
        <Link className="a-btn" href="/admin/deals#live" prefetch={false} aria-current={brand ? undefined : "page"}>All brands</Link>
        {BRANDS.map((b) => (
          <Link key={b.id} className="a-btn" href={`/admin/deals?brand=${b.id}#live`} prefetch={false} aria-current={brand?.id === b.id ? "page" : undefined}>{b.name}</Link>
        ))}
      </nav>
      <Suspense key={brand?.id ?? "all"} fallback={<div className="a-panel a-empty" role="status">Searching the shops…</div>}>
        <Live brand={brand} />
      </Suspense>
    </>
  );
}
