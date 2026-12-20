"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DONE_LABEL, type Mark, type MarkKind } from "@/lib/admin/status";

type Props = {
  kind: MarkKind;
  itemKey: string;
  title?: string | null;
  company?: string | null;
  status?: Mark | null;
  // Lists that filter on the client pass this; otherwise the page reloads its data.
  onChange?: (status: Mark | null) => void;
};

export function StatusButtons({ kind, itemKey, title, company, status = null, onChange }: Props) {
  const router = useRouter();
  const [cur, setCur] = useState<Mark | null>(status);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function set(next: Mark) {
    if (busy) return;
    const target = cur === next ? null : next;
    setBusy(true);
    setErr("");
    const db = createClient().from("item_status");
    const { error } = target
      ? await db.upsert({ kind, item_key: itemKey, status: target, title: title?.slice(0, 300) ?? null, company: company?.slice(0, 200) ?? null, updated_at: new Date().toISOString() }, { onConflict: "kind,item_key" })
      : await db.delete().eq("kind", kind).eq("item_key", itemKey);
    setBusy(false);
    if (error) return setErr("Couldn't save. Has migration 006 been run?");
    setCur(target);
    if (onChange) onChange(target);
    else router.refresh();
  }

  const btn = (m: Mark, label: string, icon: string) => (
    <button type="button" className={`a-mark ${m}${cur === m ? " on" : ""}`} aria-pressed={cur === m} onClick={() => set(m)} disabled={busy} title={cur === m ? `Undo ${label.toLowerCase()}` : label}>
      <span aria-hidden="true">{icon}</span> {cur === m && m === "hidden" ? "Hidden" : label}
    </button>
  );
  return (
    <div className="a-marks" role="group" aria-label="Mark this">
      {btn("saved", cur === "saved" ? "Saved" : "Save", "★")}
      {btn("applied", DONE_LABEL[kind], "✓")}
      {btn("hidden", "Hide", "✕")}
      {err && <span className="a-err" role="status">{err}</span>}
    </div>
  );
}
