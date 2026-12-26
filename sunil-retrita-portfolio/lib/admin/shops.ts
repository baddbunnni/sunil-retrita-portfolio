// Shops worth trusting for authentic BAPE, Palm Angels and Off-White, and places to avoid.
// Add a shop only after checking it's the brand itself or an established retailer holding its own stock.
export const TRUSTED: Record<string, string> = {
  "bape.com": "BAPE's own shop",
  "off---white.com": "Off-White's official site",
  "palmangels.com": "Palm Angels' official site",
  "flannels.com": "Flannels, part of Frasers Group",
  "sportsdirect.com": "Sports Direct, part of Frasers Group",
  "endclothing.com": "END., established UK retailer",
  "selfridges.com": "Selfridges, UK department store",
  "harrods.com": "Harrods, UK department store",
  "ssense.com": "SSENSE, established Canadian retailer",
  "alexandermcqueen.com": "Alexander McQueen's official site",
  "balenciaga.com": "Balenciaga's official site",
  "brownsfashion.com": "Browns, London designer retailer",
  "thedoublef.com": "TheDoubleF, Italian designer retailer",
  "nugnes1920.com": "Nugnes 1920, Italian designer boutique",
  "antonioli.eu": "Antonioli, Milan designer boutique since 1987",
  "kith.com": "Kith, established US retailer",
  "feature.com": "Feature, established US boutique"
};

// The trusted shops whose items can be searched live through Shopify's catalog.
// duty: import charges may be added to the price for UK delivery, or it isn't known that they aren't.
export const LIVE_SHOPS: { domain: string; name: string; duty: boolean }[] = [
  { domain: "uk.bape.com", name: "BAPE UK", duty: false },
  { domain: "brownsfashion.com", name: "Browns", duty: false },
  { domain: "thedoublef.com", name: "TheDoubleF", duty: false }, // says UK prices include duty and tax
  { domain: "nugnes1920.com", name: "Nugnes 1920", duty: true },
  { domain: "antonioli.eu", name: "Antonioli", duty: true },
  { domain: "kith.com", name: "Kith", duty: true },
  { domain: "feature.com", name: "Feature", duty: true }
];
const RESALE = ["ebay.co.uk", "ebay.com", "vinted.co.uk", "vinted.com", "depop.com", "grailed.com", "stockx.com", "goat.com", "vestiairecollective.com", "gumtree.com", "aliexpress.com", "temu.com", "dhgate.com"];

export type Verdict = { kind: "trusted" | "resale" | "unknown" | "invalid"; text: string };

const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** Judges the address only: the real hostname must be a known shop or a true subdomain of one, never a lookalike. */
export function checkShop(input: string): Verdict {
  const raw = input.trim();
  let host = "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (u.protocol === "https:" && !u.username && !u.password) host = u.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    // falls through to invalid
  }
  if (!host.includes(".")) return { kind: "invalid", text: "That isn't a secure (https) web address. Paste the full link to the item." };
  const good = Object.keys(TRUSTED).find((d) => under(host, d));
  if (good) return { kind: "trusted", text: `${host} is on your trusted list: ${TRUSTED[good]}.` };
  if (RESALE.some((d) => under(host, d))) return { kind: "resale", text: `${host} is a resale site or marketplace, so authenticity depends on the seller. Avoid it.` };
  return { kind: "unknown", text: `${host} isn't on your trusted list. That doesn't prove it's fake, but don't buy until you've checked it. Look for tiny differences in the shop's name.` };
}
