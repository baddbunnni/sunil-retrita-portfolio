"use server";

import { getAdmin } from "@/lib/supabase/server";
import { BRANDS, findItems, type Found } from "@/lib/admin/deals";

/** The next batch of finds. Server actions are public endpoints, so this checks the session itself. */
export async function moreDeals(brandId: string | null, batch: number): Promise<Found | null> {
  const { user } = await getAdmin();
  if (!user) return null;
  const brand = BRANDS.find((b) => b.id === brandId) ?? null;
  if ((brandId !== null && !brand) || !Number.isInteger(batch) || batch < 1 || batch > 20) return null;
  return findItems(brand, batch);
}
