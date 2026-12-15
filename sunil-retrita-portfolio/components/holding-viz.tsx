"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/* ---------- GBP/USD: the real test-period data, with the naive forecast on top ---------- */
type Row = { d: string; v: number };

export function GbpViz() {
  const box = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/demo/gbp_usd_interest_rates.csv")
      .then((r) => (r.ok ? r.text() : Promise.reject()))
      .then((txt) => {
        const out: Row[] = [];
        for (const line of txt.trim().split("\n").slice(1)) {
          const [d, v] = line.split(",");
          if (d >= "2022-10-01" && v) out.push({ d, v: parseFloat(v) });
        }
        if (alive) setRows(out);
      })
      .catch(() => alive && setFailed(true));
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => { alive = false; ro.disconnect(); };
  }, []);

  const { w, h } = size;
  const ready = !failed && rows && rows.length > 2 && w > 0;
  if (!ready || !rows) return <div ref={box} className="gbp" aria-busy={!failed}>{failed && <p className="viz-note">Chart data unavailable.</p>}</div>;

  const pad = { l: 14, r: 14, t: 40, b: 26 };
  const vals = rows.map((r) => r.v);
  const lo = Math.min(...vals) - 0.01, hi = Math.max(...vals) + 0.01;
  const X = (i: number) => pad.l + (i / (rows.length - 1)) * (w - pad.l - pad.r);
  const Y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  const actual = rows.map((r, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(r.v).toFixed(1)}`).join("");
  const naive = rows.slice(1).map((_, k) => { const i = k + 1; return `${k ? "L" : "M"}${X(i).toFixed(1)},${Y(rows[i - 1].v).toFixed(1)}`; }).join("");
  let mae = 0;
  for (let i = 1; i < rows.length; i++) mae += Math.abs(rows[i].v - rows[i - 1].v);
  mae /= rows.length - 1;

  const i = hover;
  const onMove = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const t = (e.clientX - r.left - pad.l) / (w - pad.l - pad.r);
    setHover(Math.max(1, Math.min(rows.length - 1, Math.round(t * (rows.length - 1)))));
  };

  return (
    <div ref={box} className="gbp" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={h} aria-label="GBP/USD daily rate, October 2022 to December 2025, with the naive tomorrow-equals-today forecast overlaid">
        <path d={actual} fill="none" stroke="#f4f7fc" strokeWidth={1.4} />
        <path d={naive} fill="none" stroke="#6387ff" strokeWidth={1.1} strokeOpacity={0.85} />
        <text x={pad.l} y={h - 8} className="cc-axis">{rows[0].d.slice(0, 7)}</text>
        <text x={w - pad.r} y={h - 8} textAnchor="end" className="cc-axis">{rows[rows.length - 1].d.slice(0, 7)}</text>
        {i !== null && (
          <g>
            <line x1={X(i)} x2={X(i)} y1={pad.t - 6} y2={h - pad.b} stroke="rgba(203,213,225,.35)" strokeDasharray="3 3" />
            <circle cx={X(i)} cy={Y(rows[i].v)} r={3.5} fill="#f4f7fc" />
            <circle cx={X(i)} cy={Y(rows[i - 1].v)} r={3.5} fill="#6387ff" />
          </g>
        )}
      </svg>
      <div className="gbp-read mono">
        {i === null ? (
          <><span><i style={{ background: "#f4f7fc" }} />Actual</span><span><i style={{ background: "#6387ff" }} />Naive forecast</span><span>MAE {mae.toFixed(4)}</span></>
        ) : (
          <><span>{rows[i].d}</span><span>Actual {rows[i].v.toFixed(4)}</span><span style={{ color: "#91a7ff" }}>Naive {rows[i - 1].v.toFixed(4)}</span><span>Error {Math.abs(rows[i].v - rows[i - 1].v).toFixed(4)}</span></>
        )}
      </div>
    </div>
  );
}

/* ---------- Churn: real cancellation rates by account age ---------- */
const churn = [["1–12", 31.2], ["13–24", 28.3], ["25–36", 24.7], ["37–60", 19.7], ["61–90", 13.8], ["91+", 9.0]] as const;

export function ChurnViz() {
  const max = 35;
  return (
    <div className="churn">
      <span className="churn-bench mono" style={{ left: `calc(64px + (100% - 116px) * ${18.1 / max})` }}>18.1% avg</span>
      {churn.map(([band, rate], k) => (
        <div key={band} className="churn-row">
          <span className="mono">{band}m</span>
          <div className="churn-bar"><i style={{ width: `${(rate / max) * 100}%`, animationDelay: `${k * 90}ms`, background: k === 0 ? "#6387ff" : "rgba(203,213,225,.55)" }} /></div>
          <b className="mono">{rate.toFixed(1)}%</b>
        </div>
      ))}
    </div>
  );
}

/* ---------- Proof of Delivery: scan, sign, delivered ---------- */
const finder = (r: number, c: number) => { const f = (a: number, b: number) => a < 3 && b < 3 && !(a === 1 && b === 1); return f(r, c) || f(r, 8 - c) || f(8 - r, c); };
const qr = Array.from({ length: 81 }, (_, k) => { const r = Math.floor(k / 9), c = k % 9; if ((r < 3 && (c < 3 || c > 5)) || (r > 5 && c < 3)) return finder(r, c); return ((k * 2654435761) >>> 0) % 5 < 2; });

export function PodViz() {
  return (
    <div className="pod">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet" aria-label="Animated illustration: a QR code is scanned, a signature is drawn and the delivery is confirmed">
        <rect x="40" y="14" width="240" height="172" rx="16" fill="#111827" stroke="rgba(203,213,225,.25)" />
        <rect x="52" y="26" width="216" height="148" rx="6" fill="#0b1020" />
        <g transform="translate(66 52)">
          {qr.map((on, k) => on && <rect key={k} x={(k % 9) * 8} y={Math.floor(k / 9) * 8} width="7.4" height="7.4" fill="#f4f7fc" />)}
          <rect className="pod-scan" x="-6" y="0" width="84" height="2" fill="#6387ff" />
        </g>
        <text x="66" y="142" className="pod-t">Scan QR</text>
        <line x1="170" y1="128" x2="262" y2="128" stroke="rgba(203,213,225,.25)" />
        <path className="pod-sign" d="M174 120 c6 -22 12 -22 10 0 s8 -18 14 -6 s6 6 10 -8 s8 4 12 -2 s10 -6 16 2 s6 -6 12 -4" fill="none" stroke="#f4f7fc" strokeWidth="2" strokeLinecap="round" pathLength={1} />
        <text x="170" y="142" className="pod-t">Signature</text>
        <g className="pod-ok"><circle cx="232" cy="60" r="16" fill="rgba(121,224,181,.15)" stroke="#79e0b5" /><path d="M224 60 l6 6 l11 -12" stroke="#79e0b5" strokeWidth="2.5" fill="none" /></g>
        <text x="206" y="94" className="pod-t">Delivered</text>
      </svg>
    </div>
  );
}

/* ---------- Jarvis: a voice loop, closed on evidence ---------- */
export function JarvisViz() {
  return (
    <div className="jarvis">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet" aria-label="Illustration of smart glasses with a voice waveform, stamped closed on evidence">
        <path d="M70 70 h70 q10 0 10 10 v14 q0 18 -18 18 h-36 q-26 0 -26 -26 z M250 70 h-70 q-10 0 -10 10 v14 q0 18 18 18 h36 q26 0 26 -26 z M150 78 q10 -8 20 0 M50 72 h20 M250 72 h20" fill="none" stroke="rgba(203,213,225,.7)" strokeWidth="3" strokeLinejoin="round" />
        <g transform="translate(78 150)">
          {Array.from({ length: 24 }, (_, k) => <rect key={k} className="jv-bar" x={k * 7} y={-14} width="4" height="28" rx="2" fill="#8be2ff" style={{ animationDelay: `${(k * 73) % 900}ms` }} />)}
        </g>
      </svg>
      <span className="stamp">Closed on evidence</span>
    </div>
  );
}

/* ---------- Toke: a ride across Las Palmas (illustration) ---------- */
export function TokeViz() {
  const road = "M30 160 C 90 160, 90 70, 150 80 S 220 150, 290 50";
  return (
    <div className="toke">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet" aria-label="Illustration of a taxi travelling between a pickup and a drop-off">
        <path d="M0 185 Q80 172 160 182 T320 176 V200 H0Z" fill="rgba(139,226,255,.12)" />
        <path d={road} fill="none" stroke="rgba(203,213,225,.14)" strokeWidth="12" strokeLinecap="round" />
        <path d={road} fill="none" stroke="rgba(203,213,225,.5)" strokeWidth="1.5" strokeDasharray="6 7" />
        <circle cx="30" cy="160" r="7" fill="#79e0b5" /><circle cx="290" cy="50" r="7" fill="#6387ff" />
        <text x="30" y="184" textAnchor="middle" className="pod-t">Pickup</text>
        <text x="290" y="32" textAnchor="middle" className="pod-t">Drop-off</text>
        <g>
          <rect x="-11" y="-7" width="22" height="14" rx="4" fill="#f2c14e" />
          <rect x="-4" y="-11" width="8" height="5" rx="1.5" fill="#f4f7fc" />
          <animateMotion dur="5s" repeatCount="indefinite" rotate="auto" path={road} />
        </g>
      </svg>
      <Image src="/toke-logo.png" alt="Toke logo" width={44} height={44} className="toke-logo" />
    </div>
  );
}

/* ---------- BCU Postgraduate Society: the real site, scrolls on hover ---------- */
export function BcuViz() {
  return (
    <div className="bcu">
      <div className="bcu-bar"><i /><i /><i /><span className="mono">bcupgsociety.vercel.app</span></div>
      <div className="bcu-shot"><Image src="/bcu-pg-home.jpg" alt="BCU Postgraduate Society website home page" fill sizes="(max-width: 900px) 100vw, 600px" className="bcu-img" /></div>
    </div>
  );
}

/* ---------- FutureBite: the podium ---------- */
export function PodiumViz() {
  const steps = [{ p: "2nd", h: 70 }, { p: "1st", h: 96 }, { p: "3rd", h: 50, me: true }];
  return (
    <div className="podium" aria-label="Podium with Team 9 in third place">
      {steps.map((s) => (
        <div key={s.p} className={`step${s.me ? " me" : ""}`}>
          {s.me && <span className="mono team">Team 9</span>}
          <div style={{ height: `${s.h}%` }}><span className="serif">{s.p}</span></div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Care Home Monitor: the floor map with each resident's traffic light ---------- */
export function CareViz() {
  // Floor coordinates from the hackathon brief: (0, 0) top-left to (600, 330) bottom-right.
  const rooms = [{ id: "A", x: 0 }, { id: "B", x: 200 }, { id: "C", x: 400 }];
  const residents = [
    { name: "Alice", x: 120, y: 260, tone: "green" },
    { name: "Daniel", x: 300, y: 58, tone: "amber" },
    { name: "Priya", x: 470, y: 158, tone: "red" }
  ];
  return (
    <div className="care" aria-label="Care home floor map with three residents shown as green, amber and red">
      <svg viewBox="-10 -10 620 350" preserveAspectRatio="xMidYMid meet">
        <rect x="0" y="0" width="600" height="330" rx="6" className="care-floor" />
        {rooms.map((r) => (
          <g key={r.id}>
            <rect x={r.x} y="0" width="200" height="120" className="care-room" />
            <text x={r.x + 12} y="26" className="care-label">Room {r.id}</text>
            <line x1={r.x + 82} y1="120" x2={r.x + 118} y2="120" className="care-door" />
          </g>
        ))}
        <text x="12" y="164" className="care-label">Corridor</text>
        <line x1="0" y1="195" x2="600" y2="195" className="care-wall" />
        <line x1="276" y1="195" x2="324" y2="195" className="care-door" />
        <text x="12" y="318" className="care-label">Lounge</text>
        {residents.map((r) => (
          <g key={r.name} className={`care-dot ${r.tone}`}>
            {r.tone === "red" && <circle cx={r.x} cy={r.y} r="14" className="care-ping" />}
            <circle cx={r.x} cy={r.y} r="11" />
            <text x={r.x + 18} y={r.y + 6} className="care-name">{r.name}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
