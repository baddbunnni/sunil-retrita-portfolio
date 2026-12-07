"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";

export function CopyEmail({ email = "sunilretrita@gmail.com" }: { email?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(email); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* address stays visible to select */ }
  };
  return (
    <button type="button" className="copy-mail" onClick={copy} aria-label={`Copy ${email}`}>
      <span className="mono">{email}</span>
      {done ? <Check size={16} /> : <Copy size={16} />}
    </button>
  );
}
