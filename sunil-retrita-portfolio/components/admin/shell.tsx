"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { NAV } from "@/lib/admin/agents";
import { Icon } from "./icon";

const IDLE_LOCK_MS = 60 * 60 * 1000; // sign out after an hour without activity

async function lock() {
  await createClient().auth.signOut();
  window.location.assign("/admin/login");
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const hide = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const title = NAV.find((n) => n.href === path)?.label ?? "Admin";

  const show = () => { clearTimeout(hide.current); setOpen(true); };
  const later = () => { hide.current = setTimeout(() => setOpen(false), 180); };

  // Refresh the data every minute so running agents update without a reload.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 60000);
    return () => clearInterval(t);
  }, [router]);

  // Lock the session after an hour of no activity.
  useEffect(() => {
    let t = setTimeout(lock, IDLE_LOCK_MS);
    const reset = () => { clearTimeout(t); t = setTimeout(lock, IDLE_LOCK_MS); };
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => addEventListener(e, reset, { passive: true }));
    return () => { clearTimeout(t); evs.forEach((e) => removeEventListener(e, reset)); };
  }, []);

  useEffect(() => { setOpen(false); }, [path]);

  return (
    <>
      <div className="a-edge" aria-hidden="true" onMouseEnter={show} />
      <nav className={`a-side${open ? " open" : ""}`} aria-label="Admin menu" onMouseEnter={show} onMouseLeave={later} onFocus={show}>
        <div className="a-mark"><span className="a-logo">SR</span>Agents HQ</div>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={path === n.href ? "on" : ""}>
            <Icon name={n.icon} size={18} />{n.label}
          </Link>
        ))}
        <div className="foot">
          <span>Signed in with password and authenticator</span>
          <button className="a-btn" type="button" onClick={lock}>Lock</button>
          <Link href="/" style={{ padding: 0, minHeight: 0 }}>Back to the public site</Link>
        </div>
      </nav>
      <header className="a-top">
        <button className="a-menu" type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <h2>{title}</h2>
        <span className="sp" />
        <span className="mono muted" style={{ fontSize: 13 }} suppressHydrationWarning>
          {new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" })}
        </span>
      </header>
      <main className="a-main">{children}</main>
    </>
  );
}
