import { getAdmin } from "@/lib/supabase/server";
import { JobsBoard } from "@/components/admin/jobs-board";
import { toMap, type MarkRow } from "@/lib/admin/status";
import type { Job } from "@/lib/admin/types";
import type { Tailored } from "@/components/admin/tailor-button";

export default async function JobsPage() {
  const { supabase } = await getAdmin();
  const since = new Date(Date.now() - 21 * 864e5).toISOString();
  const [{ data }, { data: marks }, { data: cvs }] = await Promise.all([
    supabase.from("job_items").select("*").gte("created_at", since).gte("score", 55).order("score", { ascending: false }).limit(300),
    supabase.from("item_status").select("kind,item_key,status").eq("kind", "job").limit(2000),
    supabase.from("tailored_cvs").select("job_url,status,file_name,notes,error").limit(500)
  ]);
  const tailored = Object.fromEntries(((cvs ?? []) as Tailored[]).map((t) => [t.job_url, t]));
  const jobs = (data ?? []) as Job[];
  const status = toMap(marks as MarkRow[] | null);
  // Keep saved and applied roles on the page even after they drop out of the fresh list.
  const missing = Object.entries(status).filter(([k, s]) => s !== "hidden" && !jobs.some((j) => j.url === k)).map(([k]) => k).slice(0, 100);
  if (missing.length) {
    const { data: more } = await supabase.from("job_items").select("*").in("url", missing);
    jobs.push(...((more ?? []) as Job[]));
  }
  return (
    <>
      <h1 className="a-title">Job scout</h1>
      <p className="a-sub">Roles matched against your CV in Birmingham, UK hybrid or remote, from Reed, Adzuna, remote job boards and the careers pages of UK FinTech and AI companies. A role only scores well if its title is the right kind of work and the level fits you. Hide roles you don&apos;t want and the scout learns which titles to skip. &ldquo;Tailor my CV&rdquo; rewrites your statement, key skills and current-role bullets for that job, keeping your Word layout.</p>
      <JobsBoard jobs={jobs} initial={status} tailored={tailored} />
    </>
  );
}
