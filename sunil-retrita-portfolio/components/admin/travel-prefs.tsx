"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TravelPrefs } from "@/lib/admin/types";

const DEFAULTS: TravelPrefs = { max_price: 100, date_from: null, date_to: null, destinations: [], favourites: [], min_nights: 0, max_nights: 4, direct_only: false, updated_at: null };

export function TravelPrefsCard({ initial }: { initial: TravelPrefs | null }) {
  const start = initial ?? DEFAULTS;
  const [price, setPrice] = useState(String(start.max_price));
  const [from, setFrom] = useState(start.date_from ?? "");
  const [to, setTo] = useState(start.date_to ?? "");
  const [dests, setDests] = useState(start.destinations.join(", "));
  const [favs, setFavs] = useState((start.favourites ?? []).join(", "));
  const [minN, setMinN] = useState(String(start.min_nights));
  const [maxN, setMaxN] = useState(String(start.max_nights));
  const [direct, setDirect] = useState(start.direct_only);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const max_price = Math.round(Number(price));
    const min_nights = Math.round(Number(minN));
    const max_nights = Math.round(Number(maxN));
    const codes = dests.toUpperCase().split(/[\s,]+/).filter(Boolean);
    if (!(max_price >= 10 && max_price <= 2000)) return setMsg("Price cap must be between £10 and £2,000.");
    if (!(min_nights >= 0 && max_nights <= 30 && min_nights <= max_nights)) return setMsg("Nights must be 0 to 30, with the minimum no more than the maximum.");
    if (from && to && from > to) return setMsg("The end date is before the start date.");
    if (codes.length > 10 || codes.some((c) => !/^[A-Z]{3}$/.test(c))) return setMsg("Destinations are up to 10 three-letter airport or city codes, like BCN, LIS, AMS.");
    const favourites = favs.toUpperCase().split(/[\s,]+/).filter(Boolean);
    if (favourites.length > 10 || favourites.some((c) => !/^[A-Z]{3}$/.test(c))) return setMsg("Favourites are up to 10 three-letter codes, like DUB, AMS.");
    setBusy(true);
    setMsg("");
    const { error } = await createClient().from("travel_prefs").update({
      max_price, min_nights, max_nights, direct_only: direct, destinations: codes, favourites,
      date_from: from || null, date_to: to || null, updated_at: new Date().toISOString()
    }).eq("id", 1);
    setBusy(false);
    setMsg(error ? `Couldn't save: ${error.message}` : "Saved. The travel agent uses these on its next run (or press Refresh in the office).");
  }

  const field = { width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid var(--line-strong)", background: "#0a0e17", color: "var(--text)", padding: "0 12px", fontSize: 15 } as const;
  return (
    <section className="a-panel" id="travel">
      <h3>Travel agent</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: ".9rem" }}>Return flights from Birmingham. Leave dates empty for the next 3 months, and destinations empty for anywhere in Europe.</p>
      <form onSubmit={save} className="a-form">
        <label>Max price, return per person (£)<input style={field} type="number" min={10} max={2000} step={1} value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
        <div className="a-form-row">
          <label>From<input style={field} type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input style={field} type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <label>Destinations (airport or city codes)<input style={field} type="text" placeholder="e.g. BCN, LIS, AMS" value={dests} onChange={(e) => setDests(e.target.value)} maxLength={60} autoComplete="off" /></label>
        <label>Favourites, for price-drop alerts<input style={field} type="text" placeholder="e.g. DUB, AMS, BCN" value={favs} onChange={(e) => setFavs(e.target.value)} maxLength={60} autoComplete="off" /></label>
        <div className="a-form-row">
          <label>Min nights<input style={field} type="number" min={0} max={30} value={minN} onChange={(e) => setMinN(e.target.value)} /></label>
          <label>Max nights<input style={field} type="number" min={0} max={30} value={maxN} onChange={(e) => setMaxN(e.target.value)} /></label>
        </div>
        <label className="a-check"><input type="checkbox" checked={direct} onChange={(e) => setDirect(e.target.checked)} /> Direct flights only</label>
        <button type="submit" className="a-btn primary" disabled={busy}>{busy ? "Saving…" : "Save travel settings"}</button>
      </form>
      {msg && <p className="muted" role="status" style={{ marginBottom: 0 }}>{msg}</p>}
    </section>
  );
}
