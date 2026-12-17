import { getAdmin } from "@/lib/supabase/server";
import { SneakerCalendar } from "@/components/admin/sneaker-calendar";
import { londonDate } from "@/lib/admin/agents";
import type { Drop } from "@/lib/admin/types";

export default async function Sneakers() {
  const { supabase } = await getAdmin();
  const from = londonDate(new Date(Date.now() - 45 * 864e5));
  const to = londonDate(new Date(Date.now() + 120 * 864e5));
  const { data } = await supabase.from("sneaker_drops").select("id,name,brand,collab,favourite,release_date,release_time,price,method,retailers,sizes,image_url,source,url").gte("release_date", from).lte("release_date", to).order("release_date");
  return (
    <>
      <h1 className="a-title">Sneaker calendar</h1>
      <p className="a-sub">Drops from Nike, Jordan, Zellerfeld, Off-White and BAPE, plus any collab with them. Green means EU 42 or 42.5 is listed; a dashed outline means a raffle or draw.</p>
      <SneakerCalendar drops={(data ?? []) as Drop[]} today={londonDate()} />
    </>
  );
}
