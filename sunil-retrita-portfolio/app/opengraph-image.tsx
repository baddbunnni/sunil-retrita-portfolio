import { ImageResponse } from "next/og";
import { milestones, kinds, kindColour } from "@/lib/milestones";

export const alt = "Sunil Mangtani Retrita: applied AI, data, finance and FinTech";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Link preview for LinkedIn, WhatsApp and X: the name over the achievements map.
export default function OpenGraphImage() {
  const W = 1080, N = milestones.length, step = (W - 60) / N, lane = 34, top = 30, mid = (kinds.length - 1) / 2;
  const P = (u: number, v: number) => [20 + u * step, top + v * lane];
  const paths = kinds.map((k) => {
    const v = kinds.indexOf(k);
    const idx = milestones.map((m, i) => (m.kind === k ? i : -1)).filter((i) => i >= 0);
    const du = (Math.abs(v - mid) * lane) / step;
    const a = P(idx[0], v), b = P(Math.max(idx[idx.length - 1], N - du), v), c = P(N, mid);
    return { k, d: `M${a[0]},${a[1]} L${b[0]},${b[1]} L${c[0]},${c[1]}` };
  });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#07090f", color: "#f4f7fc", padding: 60 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "#8da6ff" }}>
          <div style={{ display: "flex", border: "2px solid #6387ff", borderRadius: 8, padding: "4px 10px" }}>SMR</div>
          <div style={{ display: "flex", color: "#79e0b5" }}>{N} stations since 2018</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>Sunil Mangtani Retrita</div>
          <div style={{ fontSize: 32, color: "#9aa6ba", marginTop: 18 }}>Applied AI · Machine learning and data · FinTech</div>
        </div>
        <svg width={W} height={170} viewBox={`0 0 ${W} 170`}>
          {paths.map((p) => <path key={p.k} d={p.d} fill="none" stroke={kindColour[p.k]} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />)}
          {milestones.map((m, i) => { const [x, y] = P(i, kinds.indexOf(m.kind)); return <circle key={m.stop} cx={x} cy={y} r={9} fill="#f4f7fc" stroke="#07090f" strokeWidth={3} />; })}
        </svg>
      </div>
    ),
    size
  );
}
