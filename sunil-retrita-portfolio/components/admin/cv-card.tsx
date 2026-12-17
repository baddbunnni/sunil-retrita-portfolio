"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type FileInfo = { name: string; updated_at?: string | null };
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain"
};

export function CvCard({ skills, readAt }: { skills: string[]; readAt: string | null }) {
  const [file, setFile] = useState<FileInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function refresh() {
    const { data } = await createClient().storage.from("cv").list("", { sortBy: { column: "updated_at", order: "desc" }, limit: 10 });
    setFile((data ?? []).find((f) => f.id) ?? null);
  }
  useEffect(() => { refresh(); }, []);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!TYPES[ext]) return setMsg("Use a PDF, Word (.docx) or .txt file.");
    if (f.size > 5 * 1024 * 1024) return setMsg("That file is over 5 MB.");
    setBusy(true);
    setMsg("");
    const supabase = createClient();
    const name = `cv-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("cv").upload(name, f, { contentType: TYPES[ext], upsert: false });
    if (error) {
      setBusy(false);
      return setMsg(`Upload failed: ${error.message}`);
    }
    // Keep only the newest CV.
    const { data } = await supabase.storage.from("cv").list("", { limit: 50 });
    const old = (data ?? []).filter((x) => x.id && x.name !== name).map((x) => x.name);
    if (old.length) await supabase.storage.from("cv").remove(old);
    await refresh();
    setBusy(false);
    setMsg("Saved. The job scout reads it on its next run.");
  }

  async function download() {
    if (!file) return;
    const { data } = await createClient().storage.from("cv").createSignedUrl(file.name, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <section className="a-panel">
      <h3>Your CV</h3>
      <p className="muted" style={{ marginTop: 0, fontSize: ".9rem" }}>Stored privately in your Supabase project, never in the public repo. The job scout matches roles against it.</p>
      <div className="line"><span>Current file</span><span className="mono">{file ? new Date(file.updated_at ?? "").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "None yet"}</span></div>
      <div className="line"><span>Skills found</span><span className="muted" style={{ textAlign: "right" }}>{skills.length ? skills.join(", ") : readAt ? "None found" : "Not read yet"}</span></div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <label className="a-btn primary" style={{ cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Uploading…" : file ? "Replace CV" : "Upload CV"}
          <input type="file" accept=".pdf,.docx,.txt" onChange={upload} disabled={busy} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
        </label>
        {file && <button type="button" className="a-btn" onClick={download}>Download</button>}
      </div>
      {msg && <p className="muted" role="status" style={{ marginBottom: 0 }}>{msg}</p>}
    </section>
  );
}
