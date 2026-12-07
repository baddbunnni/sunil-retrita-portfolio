"use client";

import { useRouter, usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projects } from "@/lib/projects";

type Item = { group: string; label: string; hint?: string; run: () => void };

export const EMAIL = "sunilretrita@gmail.com";
export const LINKEDIN = "https://www.linkedin.com/in/sunilretrita/";
export const CV_MAIL = `mailto:${EMAIL}?subject=CV%20Request&body=Hello%20Sunil%2C%0A%0AI%20would%20like%20to%20request%20a%20copy%20of%20your%20CV.%0A%0AKind%20regards%2C`;

/** ⌘K / Ctrl+K command palette: jump to any section or project, copy the email, open LinkedIn. */
export function CommandPalette() {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const go = useCallback((href: string) => {
    setOpen(false);
    if (href.startsWith("#")) {
      if (path === "/") document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
      else router.push("/" + href);
    } else router.push(href);
  }, [path, router]);

  const items: Item[] = useMemo(() => [
    ...[["#holdings", "Holdings", "Projects"], ["#track-record", "Track record", "Experience and education"], ["#recognition", "Recognition", "Awards"], ["#references", "References", "Testimonials"], ["#toolkit", "Toolkit", "Skills"], ["#contact", "Contact", "Get in touch"]]
      .map(([href, label, hint]) => ({ group: "Sections", label, hint, run: () => go(href) })),
    ...projects.map((p) => ({ group: "Projects", label: p.title, hint: p.status, run: () => go(`/projects/${p.slug}`) })),
    { group: "Actions", label: "Copy email address", hint: EMAIL, run: () => { navigator.clipboard?.writeText(EMAIL).then(() => setNote("Email copied"), () => setNote(EMAIL)); } },
    { group: "Actions", label: "Open LinkedIn", hint: "linkedin.com/in/sunilretrita", run: () => { setOpen(false); window.open(LINKEDIN, "_blank", "noopener"); } },
    { group: "Actions", label: "Request my CV", hint: "Opens an email", run: () => { setOpen(false); window.location.href = CV_MAIL; } },
    { group: "Actions", label: "Run the GBP/USD demo", hint: "Python in your browser", run: () => go("/demo/gbp-usd") }
  ], [go]);

  const shown = items.filter((i) => (i.label + " " + (i.hint ?? "") + " " + i.group).toLowerCase().includes(q.toLowerCase()));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("open-palette", onOpen); };
  }, []);

  useEffect(() => { if (open) { setQ(""); setSel(0); setNote(""); setTimeout(() => input.current?.focus(), 0); } }, [open]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(shown.length - 1, s + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    if (e.key === "Enter" && shown[sel]) { e.preventDefault(); shown[sel].run(); }
  };

  let lastGroup = "";
  return (
    <div className="pal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Jump to">
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={onKey} placeholder="Jump to a project, section or action…" aria-label="Search" />
        <ul role="listbox">
          {shown.length === 0 && <li className="pal-empty">Nothing matches “{q}”.</li>}
          {shown.map((it, i) => {
            const head = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <li key={it.group + it.label}>
                {head && <span className="pal-group mono">{head}</span>}
                <button type="button" role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onClick={it.run}>
                  <span>{it.label}</span>{it.hint && <small>{it.hint}</small>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="pal-foot mono"><span>{note || "↑ ↓ to move · Enter to open · Esc to close"}</span></div>
      </div>
    </div>
  );
}
