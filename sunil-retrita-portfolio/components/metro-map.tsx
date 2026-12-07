"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { milestones, kinds, kindColour, lineName, type MilestoneKind } from "@/lib/milestones";

/**
 * Achievements as a transit map. Each kind of milestone is its own line,
 * stations are evenly spaced in date order, and every line runs into the "Now" interchange.
 * Wide screens run left to right; phones run top to bottom with labels beside each station.
 */
export function MetroMap() {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [active, setActive] = useState(milestones.length - 1);
  const [focus, setFocus] = useState<MilestoneKind | null>(null);
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    setMotion(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => ro.disconnect();
  }, []);

  const N = milestones.length;
  const vertical = w > 0 && w < 760;
  const laneOf = (k: MilestoneKind) => kinds.indexOf(k);
  const mid = (kinds.length - 1) / 2;

  // Geometry
  const H_TOP = 70, LANE = 40, ROW = 54, LANE_V = 24, PAD = 28;
  const step = vertical ? ROW : (w - PAD * 2) / (N + 0.6);
  const lane = vertical ? LANE_V : LANE;
  const height = vertical ? PAD + N * ROW + 70 : H_TOP * 2 + LANE * (kinds.length - 1) + 20;
  const P = (u: number, v: number): [number, number] =>
    vertical ? [PAD + v * lane, PAD + u * step] : [PAD + 14 + u * step, H_TOP + v * lane];
  const now = P(N, mid);

  const linePath = (k: MilestoneKind) => {
    const idx = milestones.map((m, i) => (m.kind === k ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return "";
    const v = laneOf(k);
    const du = (Math.abs(v - mid) * lane) / step;
    const [x0, y0] = P(idx[0], v);
    const [x1, y1] = P(Math.max(idx[idx.length - 1], N - du - 0.01), v);
    const [x2, y2] = P(N, mid);
    return `M${x0},${y0} L${x1},${y1} L${x2},${y2}`;
  };

  const go = (d: number) => setActive((a) => Math.max(0, Math.min(N - 1, a + d)));
  const onKey = (e: React.KeyboardEvent) => {
    if (["ArrowRight", "ArrowDown"].includes(e.key)) { e.preventDefault(); go(1); }
    if (["ArrowLeft", "ArrowUp"].includes(e.key)) { e.preventDefault(); go(-1); }
  };
  const a = milestones[active];

  return (
    <div className="metro" id="line">
      <div className="metro-head">
        <div>
          <p className="section-label">The line so far</p>
        </div>
        <div className="metro-legend" role="group" aria-label="Highlight a line">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={focus === k} onClick={() => setFocus(focus === k ? null : k)}>
              <i style={{ background: kindColour[k] }} />{lineName[k]}
            </button>
          ))}
        </div>
      </div>

      <div ref={box} className="metro-map" style={{ height }} tabIndex={0} role="group" aria-label="Achievements map. Use the arrow keys to move between stations." onKeyDown={onKey}>
        {w > 0 && (
          <svg width={w} height={height} aria-hidden="true">
            {kinds.map((k) => {
              const d = linePath(k);
              const dim = focus && focus !== k;
              return (
                <g key={k} style={{ opacity: dim ? 0.15 : 1, transition: "opacity .3s" }}>
                  <path d={d} fill="none" stroke={kindColour[k]} strokeWidth={vertical ? 6 : 8} strokeLinecap="round" strokeLinejoin="round" />
                  {motion && (
                    <g>
                      <rect x={-9} y={-4} width={18} height={8} rx={4} fill="#f4f7fc" stroke="#07090f" strokeWidth={1.5} />
                      <animateMotion dur={`${7 + laneOf(k) * 1.7}s`} repeatCount="indefinite" rotate="auto" path={d} />
                    </g>
                  )}
                </g>
              );
            })}
            {!vertical && milestones.map((m, i) => {
              const [x, y] = P(i, laneOf(m.kind));
              const top = i % 2 === 0;
              const yEnd = top ? H_TOP - 22 : H_TOP + LANE * (kinds.length - 1) + 22;
              return <line key={m.stop} x1={x} x2={x} y1={y} y2={yEnd} stroke="rgba(148,163,184,.3)" strokeDasharray="2 4" />;
            })}
            {milestones.map((m, i) => {
              const [x, y] = P(i, laneOf(m.kind));
              const on = i === active;
              const dim = focus && focus !== m.kind;
              return (
                <g key={m.stop} style={{ opacity: dim ? 0.25 : 1, cursor: "pointer" }} onPointerEnter={() => setActive(i)} onClick={() => setActive(i)}>
                  <circle cx={x} cy={y} r={18} fill="transparent" />
                  {on && <circle cx={x} cy={y} r={15} fill={kindColour[m.kind]} opacity={0.22} className="metro-pulse" />}
                  <circle cx={x} cy={y} r={on ? 9 : 7} fill="#f4f7fc" stroke={on ? kindColour[m.kind] : "#07090f"} strokeWidth={on ? 4 : 3} />
                </g>
              );
            })}
            <g>
              <rect x={now[0] - (vertical ? 46 : 14)} y={now[1] - (vertical ? 14 : 46)} width={vertical ? 92 : 28} height={vertical ? 28 : 92} rx={14} fill="#f4f7fc" stroke="#07090f" strokeWidth={4} />
            </g>
          </svg>
        )}
        {w > 0 && milestones.map((m, i) => {
          const [x, y] = P(i, laneOf(m.kind));
          const on = i === active;
          const lw = step * 2 - 14;
          const style: React.CSSProperties = vertical
            ? { left: PAD + lane * (kinds.length - 1) + 34, top: y, transform: "translateY(-50%)", textAlign: "left", justifyItems: "start" }
            : { left: Math.max(0, Math.min(w - lw, x - lw / 2)), width: lw, textAlign: "center", ...(i % 2 === 0 ? { top: H_TOP - 24, transform: "translateY(-100%)" } : { top: H_TOP + LANE * (kinds.length - 1) + 24 }) };
          return (
            <button key={m.stop} type="button" className={`metro-label${on ? " on" : ""}`} style={style} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} tabIndex={-1}>
              <b>{m.stop}</b><span className="mono">{m.when}</span>
            </button>
          );
        })}
        {w > 0 && (
          <span className="metro-now" style={vertical ? { left: now[0], top: now[1] + 22, transform: "translateX(-50%)" } : { left: now[0] + 24, top: now[1], transform: "translateY(-50%)" }}>
            Now
          </span>
        )}
      </div>

      <div className="metro-read" aria-live="polite">
        <span className="metro-chip" style={{ background: kindColour[a.kind] }} />
        <div className="metro-read-text">
          <span className="mono" style={{ color: kindColour[a.kind] }}>{lineName[a.kind]} · {a.when}</span>
          <strong>{a.title}</strong>
          <span>{a.org}</span>
        </div>
        <div className="metro-read-acts">
          {a.href && <Link href={a.href} className="h-link">Details ↗</Link>}
          <button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Previous station"><ArrowLeft size={16} /></button>
          <button type="button" onClick={() => go(1)} disabled={active === N - 1} aria-label="Next station"><ArrowRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}
