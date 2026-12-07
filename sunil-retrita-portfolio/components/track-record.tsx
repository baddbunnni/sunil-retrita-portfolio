"use client";

import { useEffect, useRef, useState } from "react";

export type Entry = { when: string; kind: string; title: string; org: string; body: string; modules?: string[]; subjects?: { code: string; title: string }[] };

/** Career and education as one rail that fills as you scroll; each entry lights up as the rail reaches it. */
export function TrackRecord({ entries }: { entries: Entry[] }) {
  const wrap = useRef<HTMLOListElement>(null);
  const [p, setP] = useState(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const mark = window.innerHeight * 0.6;
      setP(Math.max(0, Math.min(1, (mark - r.top) / r.height)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); cancelAnimationFrame(raf); };
  }, []);

  return (
    <ol ref={wrap} className="rail">
      <span className="rail-fill" style={{ transform: `scaleY(${p})` }} aria-hidden="true" />
      {entries.map((e, i) => {
        const on = p >= (i + 0.25) / entries.length;
        return (
          <li key={e.title} className={`rail-item${on ? " on" : ""}`}>
            <span className="rail-dot" aria-hidden="true" />
            <div className="rail-when mono">{e.when}</div>
            <div className="rail-body">
              <span className="mono rail-kind">{e.kind}</span>
              <h3>{e.title}</h3>
              <p className="rail-org">{e.org}</p>
              <p className="rail-copy">{e.body}</p>
              {e.subjects && <ul className="rail-subjects">{e.subjects.map((s) => <li key={s.code}><b className="mono">{s.code}</b>{s.title}</li>)}</ul>}
              {e.modules && (
                <details className="rail-mods">
                  <summary>Modules ({e.modules.length})</summary>
                  <ul>{e.modules.map((m) => <li key={m}>{m}</li>)}</ul>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
