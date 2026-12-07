"use client";

import { useRef } from "react";

/** A clean summary card: where the journey started, where it is heading, and the essentials. Tilts gently under the cursor. */
export function Ticket() {
  const ref = useRef<HTMLDivElement>(null);

  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", `${((px - 0.5) * 6).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${((0.5 - py) * 5).toFixed(2)}deg`);
    el.style.setProperty("--sx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--sy", `${(py * 100).toFixed(1)}%`);
  };
  const leave = () => { ref.current?.style.setProperty("--rx", "0deg"); ref.current?.style.setProperty("--ry", "0deg"); };

  return (
    <div ref={ref} className="ticket" onPointerMove={move} onPointerLeave={leave}>
      <span className="tk-sheen" aria-hidden="true" />
      <div className="tk-route">
        <div className="tk-stop">
          <small>From</small>
          <b>Business &amp; finance</b>
          <em>BA 2018 · MBA 2020 · CIMA 2022</em>
        </div>
        <span className="tk-arrow" aria-hidden="true"><svg viewBox="0 0 60 12"><path d="M0 6 H54 M48 1 L55 6 L48 11" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></span>
        <div className="tk-stop">
          <small>To</small>
          <b>Applied AI</b>
          <em>MSc AI, BCU · expected 2027</em>
        </div>
      </div>
      <dl className="tk-fields">
        <div><dt>Now</dt><dd>Business Solutions Technician, since Jan 2025</dd></div>
        <div><dt>Leading</dt><dd>President, BCU Postgraduate Society</dd></div>
        <div><dt>Focus</dt><dd>Applied AI · Machine learning and data · FinTech</dd></div>
      </dl>
    </div>
  );
}
