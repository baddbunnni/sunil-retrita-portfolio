"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Tailored = { job_url: string; status: "requested" | "done" | "error"; file_name: string | null; notes: string | null; error: string | null };

// "Tailor my CV" for one job: asks the CV tailor agent, then offers the Word file to download.
export function TailorButton({ url, title, company, initial }: { url: string; title: string; company: string | null; initial?: Tailored }) {
  const [t, setT] = useState<Tailored | undefined>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function request() {
    setBusy(true);
    setMsg("");
    const supabase = createClient();
    if (t) {
      if (t.file_name) await supabase.storage.from("tailored").remove([t.file_name]);
      await supabase.from("tailored_cvs").delete().eq("job_url", url);
    }
    const { error } = await supabase.from("tailored_cvs").insert({ job_url: url, title: title.slice(0, 300), company: company?.slice(0, 200) ?? null, status: "requested" });
    if (error) {
      setBusy(false);
      return setMsg(/tailored_cvs/.test(error.message) ? "Run migration 007 in Supabase first." : `Couldn't ask: ${error.message}`);
    }
    setT({ job_url: url, status: "requested", file_name: null, notes: null, error: null });
    // Start the tailor now if the Refresh token is set up; otherwise it runs within 2 hours.
    const r = await fetch("/admin/api/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent: "tailor" }) }).catch(() => null);
    setBusy(false);
    setMsg(r?.ok ? "On it. Usually ready in 2 to 3 minutes: reload to check." : "Queued. It'll be ready within 2 hours.");
  }

  async function download() {
    if (!t?.file_name) return;
    const { data } = await createClient().storage.from("tailored").createSignedUrl(t.file_name, 60, { download: `CV - ${title.slice(0, 60)}.docx` });
    if (data?.signedUrl) window.location.href = data.signedUrl;
    else setMsg("Couldn't get the file. Try again.");
  }

  return (
    <div className="a-tailor">
      {t?.status === "done" ? (
        <>
          <button type="button" className="a-btn primary" onClick={download}>Download tailored CV</button>
          <button type="button" className="a-mark" onClick={request} disabled={busy}>Redo</button>
          {t.notes && <span className="muted">{t.notes}</span>}
        </>
      ) : t?.status === "requested" ? (
        <>
          <span className="a-mark on applied" role="status">{t.error ? "Queued: Gemini was busy" : "Tailoring your CV…"}</span>
          {t.error && <span className="muted">It tries again automatically within 2 hours.</span>}
        </>
      ) : (
        <>
          <button type="button" className="a-mark" onClick={request} disabled={busy}>{busy ? "Asking…" : t?.status === "error" ? "Try tailoring again" : "✎ Tailor my CV"}</button>
          {t?.status === "error" && t.error && <span className="a-err">{t.error}</span>}
        </>
      )}
      {msg && <span className="muted" role="status">{msg}</span>}
    </div>
  );
}
