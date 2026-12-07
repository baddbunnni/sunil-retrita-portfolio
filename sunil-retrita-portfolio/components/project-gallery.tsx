"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, ExternalLink, Play } from "lucide-react";
import type { Project } from "@/lib/projects";

const pillFor = (status: string) =>
  /stopped/i.test(status) ? "closed" : /concept|development/i.test(status) ? "concept" : /third|place/i.test(status) ? "prize" : /live/i.test(status) ? "live" : "research";

/**
 * The projects page as a gallery room: one project per wall. Drag, swipe, use the arrows or the
 * keyboard, and the room turns through the corner onto the next wall.
 */
export function ProjectGallery({ projects }: { projects: Project[] }) {
  const n = projects.length;
  const theta = 360 / n;
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [rot, setRot] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; r: number; moved: boolean } | null>(null);
  const wheel = useRef(0);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const fromHash = projects.findIndex((p) => `#${p.slug}` === window.location.hash);
    if (fromHash > 0) setRot(fromHash);
    return () => ro.disconnect();
  }, [projects]);

  const index = ((Math.round(rot) % n) + n) % n;
  const go = useCallback((d: number) => setRot((r) => Math.round(r) + d), []);
  const jump = (i: number) => setRot((r) => { const cur = Math.round(r); let d = i - (((cur % n) + n) % n); if (d > n / 2) d -= n; if (d < -n / 2) d += n; return cur + d; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && ["INPUT", "TEXTAREA"].includes(t.tagName)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  useEffect(() => {
    const slug = projects[index]?.slug;
    if (slug) history.replaceState(null, "", `#${slug}`);
  }, [index, projects]);

  const { w, h } = size;
  const narrow = w < 760;
  const wallW = narrow ? w * 0.86 : Math.min(1040, w * 0.82);
  const wallH = h * (narrow ? 0.9 : 0.86);
  const apothem = wallW / (2 * Math.tan(Math.PI / n));

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    drag.current = { x: e.clientX, r: rot, moved: false };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 4) d.moved = true;
    setRot(d.r - dx / (wallW * 0.9));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    setRot((r) => { const delta = r - d.r; return Math.abs(delta) > 0.12 ? (delta > 0 ? Math.ceil(r) : Math.floor(r)) : Math.round(r); });
  };
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    wheel.current += e.deltaX;
    if (Math.abs(wheel.current) > 60) { go(wheel.current > 0 ? 1 : -1); wheel.current = 0; }
  };

  const prev = projects[(index - 1 + n) % n], next = projects[(index + 1) % n];

  return (
    <div className="gal">
      <div
        ref={stage}
        className={`gal-stage${dragging ? " dragging" : ""}`}
        style={{ perspective: `${apothem}px` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
        role="region"
        aria-roledescription="carousel"
        aria-label="Project gallery. Drag, swipe or use the arrow keys to turn to the next wall."
      >
        {w > 0 && (
          <div className="gal-room" style={{ transform: `translateZ(${apothem * 0.985}px)` }}>
            {projects.map((p, k) => {
              let rel = (k - rot) % n;
              if (rel > n / 2) rel -= n;
              if (rel < -n / 2) rel += n;
              const deg = Math.abs(rel * theta);
              const hidden = deg > 100;
              const front = Math.abs(rel) < 0.5;
              return (
                <section
                  key={p.slug}
                  className={`wall${narrow ? " narrow" : ""}${front ? " front" : ""}${hidden ? "" : " shown"}`}
                  aria-hidden={!front}
                  aria-label={front ? `${p.title}, ${k + 1} of ${n}` : undefined}
                  style={{ width: wallW, height: wallH, marginLeft: -wallW / 2, marginTop: -wallH / 2, transform: `rotateY(${((rot - k) * theta).toFixed(3)}deg) translateZ(${-apothem}px)` }}
                >
                  <div className="wall-light" />
                  <figure className="frame">
                    <div className="mat">{p.image && <Image src={p.image} alt={p.imageAlt ?? p.title} fill sizes="(max-width: 760px) 86vw, 560px" className="art" draggable={false} />}</div>
                    <span className="frame-spot" aria-hidden="true" />
                  </figure>
                  <div className="plaque">
                    <span className="mono plaque-no">{p.category}</span>
                    <h2>{p.title}</h2>
                    <span className={`pill ${pillFor(p.status)}`}>{p.status}</span>
                    <p>{p.summary}</p>
                    <ul className="plaque-stack">{p.stack.slice(0, 3).map((s) => <li key={s}>{s}</li>)}</ul>
                    <div className="plaque-acts">
                      <Link href={`/projects/${p.slug}`} className="btn-primary" tabIndex={front ? 0 : -1}>Open case study <ArrowUpRight size={15} /></Link>
                      {p.demoUrl && <Link href={p.demoUrl} className="btn-secondary" tabIndex={front ? 0 : -1}>Live demo <Play size={14} /></Link>}
                      {!p.demoUrl && p.externalUrl && <a href={p.externalUrl} target="_blank" rel="noreferrer" className="btn-secondary" tabIndex={front ? 0 : -1}>{p.externalLabel?.split(" (")[0] ?? "Visit"} <ExternalLink size={14} /></a>}
                    </div>
                  </div>
                  <div className="wall-skirt" />
                  <div className="wall-shade" style={{ opacity: Math.min(0.75, deg / 110) }} />
                </section>
              );
            })}
          </div>
        )}
      </div>

      <div className="gal-nav">
        <button type="button" onClick={() => go(-1)} aria-label={`Previous: ${prev.title}`}><ArrowLeft size={18} /><span>{prev.title.split(" — ")[0]}</span></button>
        <ol className="gal-dots" aria-label="Walls">
          {projects.map((p, i) => (
            <li key={p.slug}><button type="button" aria-current={i === index} aria-label={`Go to ${p.title}`} onClick={() => jump(i)} /></li>
          ))}
        </ol>
        <button type="button" onClick={() => go(1)} aria-label={`Next: ${next.title}`}><span>{next.title.split(" — ")[0]}</span><ArrowRight size={18} /></button>
      </div>
    </div>
  );
}
