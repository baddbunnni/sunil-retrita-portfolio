import "server-only";

// What's in stock at BAPE UK, searched live when the Clothing deals page is opened.
//
// Source: Shopify's Global Catalog, the public search Shopify offers to shopping assistants
// (https://shopify.dev/docs/agents/catalog/global-catalog). Its rules allow showing results to
// the shopper but not scheduled collection or a stored product database, so nothing is saved.
// The wider catalog is full of unknown shops selling "Off-White" and "Palm Angels", so this only
// ever asks for, and only ever accepts, uk.bape.com. In Dec 2026 END., Flannels, Harrods and
// SSENSE returned nothing useful from it.

const ENDPOINT = "https://catalog.shopify.com/api/ucp/mcp";
const PROFILE = "https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json";
const SHOP = "uk.bape.com";
const QUERIES = ["hoodie", "t-shirt", "jacket", "sweatshirt", "trousers shorts"]; // 10 results each without an account

export type Item = { id: string; title: string; url: string; image: string | null; price: number; was: number | null; off: number; sizes: string[] };

type Money = { amount?: number; currency?: string };
type Variant = { url?: string; price?: Money; list_price?: Money; availability?: { available?: boolean }; options?: { name?: string; label?: string }[] };
export type Product = { id?: string; title?: string; media?: { type?: string; url?: string }[]; variants?: Variant[] };

const NOT_CLOTHING = /\b(sneakers?|trainers?|shoes?|boots?|slides?|sandals?|\w*bag|backpack|daypack|tote|pouch|wallet|belt|key ?(?:ring|chain)|necklace|bracelet|ring|sunglasses|case|mug|rug|cushion|towel|toy|figure|plush|umbrella|watch)\b/i;

const pounds = (m?: Money) => (m?.currency === "GBP" && typeof m.amount === "number" && m.amount > 0 ? m.amount / 100 : null);
const isShop = (u?: string) => {
  try {
    const x = new URL(u ?? "");
    return x.protocol === "https:" && x.hostname === SHOP;
  } catch {
    return false;
  }
};
// "Medium (M)" and "M" are the same size.
const size = (label?: string) => label?.match(/\(([^)]+)\)\s*$/)?.[1] ?? label;

export function toItem(p: Product): Item | null {
  const title = (p.title ?? "").trim();
  if (!title || NOT_CLOTHING.test(title)) return null;
  let best: { price: number; was: number | null; url: string } | null = null;
  const sizes: string[] = [];
  for (const v of p.variants ?? []) {
    const price = pounds(v.price);
    if (v.availability?.available === false || price === null || !isShop(v.url)) continue;
    const list = pounds(v.list_price);
    const s = size(v.options?.find((o) => /^size$/i.test(o.name ?? ""))?.label);
    if (s && !sizes.includes(s)) sizes.push(s);
    if (!best || price < best.price) best = { price, was: list !== null && list > price ? list : null, url: v.url! };
  }
  if (!best) return null;
  const image = p.media?.find((m) => /^https:\/\/cdn\.shopify\.com\//.test(m.url ?? ""))?.url ?? null;
  return { id: p.id ?? best.url, title, image, sizes, ...best, off: best.was ? Math.round((1 - best.price / best.was) * 100) : 0 };
}

async function search(query: string): Promise<Item[]> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: {
        name: "search_catalog",
        arguments: {
          meta: { "ucp-agent": { profile: PROFILE } },
          catalog: {
            query,
            context: { address_country: "GB", currency: "GBP", language: "en" },
            filters: { available: true, condition: ["new"], ships_to: { country: "GB" }, shops: [SHOP] },
            pagination: { limit: 10 }
          }
        }
      }
    })
  });
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  const body = (await res.json()) as { error?: unknown; result?: { isError?: boolean; structuredContent?: { products?: Product[] } } };
  const products = body.result?.structuredContent?.products;
  if (body.error || body.result?.isError || !Array.isArray(products)) throw new Error("catalog returned an error");
  return products.map(toItem).filter((d): d is Item => d !== null);
}

/** Reduced items first. Null when every search failed, so the page never calls an outage "nothing in stock". */
export async function bapeStock(): Promise<{ items: Item[]; partial: boolean } | null> {
  const got = await Promise.allSettled(QUERIES.map(search));
  const ok = got.filter((r) => r.status === "fulfilled");
  for (const r of got) if (r.status === "rejected") console.error("bape search:", r.reason);
  if (!ok.length) return null;
  const items = [...new Map(ok.flatMap((r) => r.value).map((d) => [d.id, d])).values()];
  return { items: items.sort((a, b) => b.off - a.off || a.price - b.price), partial: ok.length < got.length };
}
