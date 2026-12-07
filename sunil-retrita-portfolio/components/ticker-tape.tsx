"use client";

import { useEffect, useRef } from "react";

export type Tick = { sym: string; text: string; tone: "up" | "down" | "flat" };

/** A ticker tape of real project facts. It speeds up with scroll velocity and reverses when you scroll up. */
export function TickerTape({ items }: { items: Tick[] }) {
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = track.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let x = 0, speed = 40, dir = -1, lastY = window.scrollY, last = performance.now(), raf = 0, vel = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sy = window.scrollY;
      const v = (sy - lastY) / Math.max(dt, 0.001);
      lastY = sy;
      vel += (v - vel) * 0.2;
      if (Math.abs(vel) > 30) dir = vel > 0 ? -1 : 1;
      const target = 40 + Math.min(900, Math.abs(vel) * 0.45);
      speed += (target - speed) * (1 - Math.exp(-dt * 4));
      x += dir * speed * dt;
      const half = el.scrollWidth / 2;
      if (half > 0) { if (x <= -half) x += half; if (x > 0) x -= half; }
      el.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const row = (key: string) => items.map((t, i) => (
    <span key={`${key}-${i}`} className="tick" aria-hidden={key === "b" ? true : undefined}>
      <b>{t.sym}</b>
      <span className={t.tone}>{t.tone === "up" ? "▲" : t.tone === "down" ? "▼" : "◆"}</span>
      {t.text}
    </span>
  ));

  return (
    <div className="tape" role="marquee" aria-label="Project highlights">
      <div ref={track} className="tape-track">{row("a")}{row("b")}</div>
    </div>
  );
}
