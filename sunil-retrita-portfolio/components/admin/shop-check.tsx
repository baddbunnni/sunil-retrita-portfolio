"use client";

import { useState } from "react";
import { checkShop, type Verdict } from "@/lib/admin/shops";

const PILL: Record<Verdict["kind"], [string, string]> = {
  trusted: ["done", "Trusted shop"],
  resale: ["error", "Avoid"],
  unknown: ["stale", "Not checked"],
  invalid: ["error", "Not a link"]
};

export function ShopCheck() {
  const [link, setLink] = useState("");
  const v = link.trim() ? checkShop(link) : null;
  return (
    <section className="a-panel a-shopcheck">
      <h3>Is this shop safe?</h3>
      <label className="muted" htmlFor="shop-link">Found a deal somewhere? Paste the link before you buy. It checks the shop, not the item, and nothing is sent anywhere.</label>
      <input id="shop-link" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" autoComplete="off" spellCheck={false} />
      <p role="status">{v && <><span className={`a-pill ${PILL[v.kind][0]}`}>{PILL[v.kind][1]}</span> {v.text}</>}</p>
    </section>
  );
}
