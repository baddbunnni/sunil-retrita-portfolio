export type Run = { id: number; agent: string; status: "running" | "done" | "error"; started_at: string; finished_at: string | null; summary: string | null; items_found: number; error: string | null };
export type Priority = { id: number; for_date: string; rank: number; title: string; detail: string | null; source: string | null; link: string | null };
export type Retailer = { name: string; url?: string; method?: string };
export type Drop = { id: number; name: string; brand: string; collab: boolean; favourite: boolean; release_date: string; release_time: string | null; price: string | null; method: string; retailers: Retailer[]; sizes: Record<string, boolean> | null; image_url: string | null; source: string | null; url: string | null };
export type News = { id: number; url: string; title: string; source: string | null; summary: string | null; published_at: string | null; tags: string[]; score: number };
export type Trend = { id: number; week: string; topic: string; score: number; change_pct: number | null; series: number[]; notes: string | null };
export type Job = { id: number; url: string; title: string; company: string | null; location: string | null; salary: string | null; posted_at: string | null; score: number; reasons: string[]; tags: string[]; source: string | null };
