import "server-only";
import { LIVE_SHOPS } from "./shops";

// Live items for the Clothing deals page, searched when the page is opened.
//
// Source: Shopify's Global Catalog, the public search Shopify offers to shopping assistants
// (https://shopify.dev/docs/agents/catalog/global-catalog). Its rules allow showing results to
// the shopper but not scheduled collection or a stored product database, so nothing is saved
// beyond a few minutes in memory.
// The wider catalog is full of unknown shops selling "Off-White" and "Palm Angels", so this only
// ever asks for, and only ever accepts, the shops in LIVE_SHOPS.

const ENDPOINT = "https://catalog.shopify.com/api/ucp/mcp";
const PROFILE = "https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json";
const SHOE_SIZES = ["42", "42 EU", "42.5", "42.5 EU"];

export const BRANDS = [
  { id: "off-white", name: "Off-White" },
  { id: "palm-angels", name: "Palm Angels" },
  { id: "bape", name: "BAPE" },
  { id: "alexander-mcqueen", name: "Alexander McQueen" },
  { id: "heron-preston", name: "Heron Preston" },
  { id: "balenciaga", name: "Balenciaga" }
] as const;
export type Brand = (typeof BRANDS)[number];

export type Item = {
  id: string; brand: string; title: string; shop: string; duty: boolean; url: string; image: string | null;
  price: number; was: number | null; off: number; size: string | null; shoes: boolean;
};

type Money = { amount?: number; currency?: string };
type Variant = { url?: string; price?: Money; list_price?: Money; availability?: { available?: boolean }; options?: { name?: string; label?: string }[] };
export type Product = { id?: string; title?: string; media?: { url?: string }[]; variants?: Variant[] };

const SHOES = /\b(sneakers?|trainers?|shoes?|boots?|slides?|sliders?|sandals?|loafers?|runners?|out of office|be right back|soleless|triple s)\b/i;
const ACCESSORY = /\b(\w*bag|backpack|daypack|tote|pouch|wallet|card ?holder|belt|key ?(?:ring|chain)|necklace|bracelet|ring|earrings?|sunglasses|case|mug|rug|cushion|towel|toy|figure|plush|umbrella|watch|cap|hat|beanie|scarf|socks?)\b/i;
const NOT_MENS = /\b(kids?|boys?|girls?|baby|infants?|toddlers?|junior|wom[ae]n'?s?|ladies|dress|skirt|bra)\b/i;

const pounds = (m?: Money) => (m?.currency === "GBP" && typeof m.amount === "number" && m.amount > 0 ? m.amount / 100 : null);

/** The live shop a link belongs to: https and the exact hostname, never a lookalike. */
function shopOf(link?: string) {
  try {
    const u = new URL(link ?? "");
    const host = u.hostname.replace(/^www\./, "");
    const shop = u.protocol === "https:" ? LIVE_SHOPS.find((s) => s.domain === host) : undefined;
    return shop && { shop, handle: (u.pathname.split("/products/")[1] ?? "").toLowerCase() };
  } catch {
    return undefined;
  }
}

// Boutiques name the brand in the title or the link. "Off-white" is also a colour, so it only
// counts where the shop puts brands: its "c/o" titles, the start of the link, or before an OM/OW style code.
function isBrand(brand: Brand["id"], title: string, handle: string, domain: string) {
  if (brand === "bape") return domain === "uk.bape.com";
  if (brand === "off-white") {
    if (/^(?:l\/ab c\/o off-white|off-white c\/o)\b/i.test(title)) return true;
    if (domain === "thedoublef.com") return /-off-white-o[a-z]{1,3}\d/.test(handle);
    return ["nugnes1920.com", "antonioli.eu", "brownsfashion.com"].includes(domain) && /^(?:man-)?off-white-/.test(handle);
  }
  return handle.includes(brand) || title.toLowerCase().startsWith(brand.replace("-", " "));
}

export function toItem(p: Product, brand: Brand): Item | null {
  const title = (p.title ?? "").trim();
  let best: { v: Variant; price: number; at: NonNullable<ReturnType<typeof shopOf>> } | null = null;
  for (const v of p.variants ?? []) {
    const price = pounds(v.price);
    const at = shopOf(v.url);
    if (v.availability?.available === false || price === null || !at) continue;
    if (!best || price < best.price) best = { v, price, at };
  }
  if (!title || !best) return null;
  const { v, price, at: { shop, handle } } = best;
  if (!isBrand(brand.id, title, handle, shop.domain)) return null;
  // Women's style codes: TheDoubleF OW../PW.., Browns OLN...
  const womens = NOT_MENS.test(title) || NOT_MENS.test(handle.replaceAll("-", " ")) || /-(?:o|p)w[a-z]{2}\d/.test(handle) || /-oln[a-z]{2}\d/.test(handle);
  if (womens || ACCESSORY.test(title)) return null;
  const list = pounds(v.list_price);
  const was = list !== null && list > price ? list : null;
  const label = v.options?.find((o) => /size/i.test(o.name ?? ""))?.label;
  return {
    id: p.id ?? v.url!,
    brand: brand.name,
    title,
    shop: shop.name,
    duty: shop.duty,
    url: v.url!,
    image: p.media?.find((m) => /^https:\/\/cdn\.shopify\.com\//.test(m.url ?? ""))?.url ?? null,
    price,
    was,
    off: was ? Math.round((1 - price / was) * 100) : 0,
    size: label?.match(/\(([^)]+)\)\s*$/)?.[1] ?? label ?? null, // "Medium (M)" is M
    shoes: SHOES.test(title) || /\b(sneakers|shoes)\b/.test(handle.replaceAll("-", " "))
  };
}

// The catalog allows about 5 searches a second without an account, so searches start 300 ms apart
// across the whole server, and one that is still refused waits as told and tries once more.
let nextSlot = 0;
async function send(body: string) {
  const at = Math.max(Date.now(), nextSlot);
  nextSlot = at + 300;
  await new Promise((r) => setTimeout(r, at - Date.now()));
  return fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    body
  });
}

type Query = { brand: Brand; words: string; shoes?: boolean };

async function search({ brand, words, shoes }: Query): Promise<Item[]> {
  const shops = brand.id === "bape" ? ["uk.bape.com"] : LIVE_SHOPS.map((s) => s.domain).filter((d) => d !== "uk.bape.com");
  const request = JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: {
      name: "search_catalog",
      arguments: {
        meta: { "ucp-agent": { profile: PROFILE } },
        catalog: {
          query: brand.id === "bape" ? words : `${brand.name} men's ${words}`,
          context: { address_country: "GB", currency: "GBP", language: "en" },
          filters: {
            available: true, condition: ["new"], ships_to: { country: "GB" }, shops,
            ...(shoes ? { attributes: [{ name: "Size", values: SHOE_SIZES }] } : {})
          },
          pagination: { limit: 10 } // the most allowed without an account
        }
      }
    }
  });
  let res = await send(request);
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after")) || 1;
    if (wait <= 5) {
      await new Promise((r) => setTimeout(r, wait * 1000));
      res = await send(request);
    }
  }
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  const body = (await res.json()) as { error?: unknown; result?: { isError?: boolean; structuredContent?: { products?: Product[] } } };
  const products = body.result?.structuredContent?.products;
  if (body.error || body.result?.isError || !Array.isArray(products)) throw new Error("catalog returned an error");
  return products.map((p) => toItem(p, brand)).filter((d): d is Item => d !== null && (!shoes || d.shoes));
}

// Kept in memory for under 10 minutes, the longest the catalog lets prices be reused.
const recent = new Map<string, { at: number; items: Item[] }>();

const CLOTHES = ["hoodie", "t-shirt", "jacket", "sweatshirt", "trousers shorts"];

/**
 * One brand in depth, or a quick look across all of them. Biggest discount first.
 * Null when every search failed, so the page never calls an outage "nothing in stock".
 */
export async function findItems(brand: Brand | null): Promise<{ items: Item[]; partial: boolean } | null> {
  const queries: Query[] = brand
    ? [...CLOTHES.map((words) => ({ brand, words })), ...(brand.id === "bape" ? [] : [{ brand, words: "sale" }, { brand, words: "sneakers", shoes: true }, { brand, words: "sale trainers", shoes: true }])]
    : BRANDS.flatMap((b): Query[] => b.id === "bape" ? [{ brand: b, words: "hoodie" }] : [{ brand: b, words: "sale hoodie t-shirt" }, { brand: b, words: "sale jacket" }, { brand: b, words: "sneakers", shoes: true }]);
  const key = brand?.id ?? "all";
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < 9 * 60e3) return { items: hit.items, partial: false };
  const got = await Promise.allSettled(queries.map(search));
  const ok = got.filter((r) => r.status === "fulfilled");
  got.forEach((r, i) => {
    if (r.status === "rejected") console.error("deals search:", queries[i].brand.name, queries[i].words, String(r.reason));
  });
  if (!ok.length) return null;
  const items = [...new Map(ok.flatMap((r) => r.value).map((d) => [d.id, d])).values()].sort((a, b) => b.off - a.off || a.price - b.price);
  const partial = ok.length < got.length;
  if (!partial) recent.set(key, { at: Date.now(), items });
  return { items, partial };
}
