import { getAdmin } from "@/lib/supabase/server";
import { SneakerCalendar } from "@/components/admin/sneaker-calendar";
import { londonDate } from "@/lib/admin/agents";
import type { Drop } from "@/lib/admin/types";
import { toMap, type MarkRow } from "@/lib/admin/status";

export default async function Sneakers() {
  const { supabase } = await getAdmin();
  const from = londonDate(new Date(Date.now() - 45 * 864e5));
  const to = londonDate(new Date(Date.now() + 120 * 864e5));
  const [{ data }, { data: marks }] = await Promise.all([supabase.from("sneaker_drops").select("id,source_key,name,brand,collab,favourite,release_date,release_time,price,method,retailers,sizes,image_url,source,url").gte("release_date", from).lte("release_date", to).order("release_date"),
    supabase.from("item_status").select("kind,item_key,status").eq("kind", "drop").limit(2000)]);
  return (
    <>
      <h1 className="a-title">Sneaker calendar</h1>
      <p className="a-sub">Drops from Nike, Jordan, Zellerfeld, Off-White and BAPE, plus any collab with them. Green means EU 42 or 42.5 is listed; a dashed outline means a raffle or draw. ★ marks drops you saved or entered; hidden drops leave the calendar.</p>
      {!(data ?? []).some((d) => d.brand === "Zellerfeld" && d.release_date >= londonDate()) && (
        <p className="muted" style={{ fontSize: ".88rem" }}>
          No Zellerfeld drops right now. Zellerfeld sometimes blocks automated checks, so it&apos;s worth a look at{" "}
          <a href="https://www.zellerfeld.com/" target="_blank" rel="noopener noreferrer">zellerfeld.com</a> before a release.
        </p>
      )}
      <SneakerCalendar drops={(data ?? []) as Drop[]} today={londonDate()} marks={toMap(marks as MarkRow[] | null)} />
    </>
  );
}
