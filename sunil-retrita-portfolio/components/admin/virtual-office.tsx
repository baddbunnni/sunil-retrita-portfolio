"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

export type OfficeAgent = {
  id: string;
  name: string;
  desc: string;
  every: string;
  href: string;
  status: "running" | "done" | "error" | "stale";
  note: string;
  last: string;
};

type Pt = { x: number; y: number };
type Pose = Pt & { ms: number; walking: boolean; left: boolean; carry: boolean; seated: boolean };

// Scene coordinates are percentages of the office (16:9). A sprite's x/y is its top-left corner.
const DESKS: Record<string, { desk: Pt; seat: Pt; front: Pt; tipUp?: boolean }> = {
  sneakers: { desk: { x: 2, y: 36 }, seat: { x: 5, y: 26 }, front: { x: 7, y: 47 } },
  news: { desk: { x: 21, y: 36 }, seat: { x: 24, y: 26 }, front: { x: 26, y: 47 } },
  jobs: { desk: { x: 40, y: 36 }, seat: { x: 43, y: 26 }, front: { x: 45, y: 47 } },
  trends: { desk: { x: 2, y: 68 }, seat: { x: 5, y: 58 }, front: { x: 7, y: 79 }, tipUp: true },
  events: { desk: { x: 21, y: 68 }, seat: { x: 24, y: 58 }, front: { x: 26, y: 79 }, tipUp: true },
  github: { desk: { x: 40, y: 68 }, seat: { x: 43, y: 58 }, front: { x: 45, y: 79 }, tipUp: true }
};
const CHIEF = { desk: { x: 75, y: 42 }, seat: { x: 80, y: 32 } };
const DOOR: Pt = { x: 61, y: 62 };
const REPORT: Pt = { x: 74, y: 56 };
const ORDER = ["sneakers", "news", "jobs", "github", "events", "trends"];

type Look = { hair: string; skin: string; shirt: string; pants: string; extra?: [number, number, number, number, string][] };
const LOOKS: Record<string, Look> = {
  chief_of_staff: { hair: "#2b2118", skin: "#e0ac69", shirt: "#1f2a44", pants: "#141a2b", extra: [[4, 7, 2, 1, "#ffffff"], [4, 8, 2, 3, "#f2c14e"]] },
  sneakers: { hair: "#e63946", skin: "#8d5524", shirt: "#e9edf5", pants: "#2d3a5a", extra: [[2, 0, 7, 1, "#e63946"], [7, 1, 3, 1, "#b8222e"]] },
  news: { hair: "#f4d35e", skin: "#f1c27d", shirt: "#3a86ff", pants: "#22304d", extra: [[2, 3, 2, 1, "#111827"], [5, 3, 2, 1, "#111827"], [4, 3, 1, 1, "#111827"]] },
  trends: { hair: "#6a4c93", skin: "#c68642", shirt: "#79e0b5", pants: "#273248", extra: [[1, 0, 8, 1, "#374151"], [1, 1, 1, 3, "#374151"], [8, 1, 1, 3, "#374151"]] },
  events: { hair: "#c2410c", skin: "#f1c27d", shirt: "#a78bfa", pants: "#2a2f45", extra: [[3, 7, 1, 4, "#f8fafc"], [6, 7, 1, 4, "#f8fafc"]] },
  github: { hair: "#e5e7eb", skin: "#6b4226", shirt: "#24292f", pants: "#1f2937", extra: [[4, 8, 2, 2, "#f8fafc"]] },
  jobs: { hair: "#111111", skin: "#e8b98a", shirt: "#f2c14e", pants: "#2a2f45", extra: [[4, 7, 1, 3, "#5378ff"], [4, 10, 1, 1, "#ffffff"]] }
};

function Sprite({ look, carry }: { look: Look; carry: boolean }) {
  const r = (x: number, y: number, w: number, h: number, c: string, k: string) => <rect key={k} x={x} y={y} width={w} height={h} fill={c} />;
  return (
    <svg viewBox="0 0 10 14" shapeRendering="crispEdges" aria-hidden="true">
      {r(2, 0, 6, 2, look.hair, "h1")}
      {r(1, 1, 1, 3, look.hair, "h2")}
      {r(8, 1, 1, 2, look.hair, "h3")}
      {r(2, 2, 6, 4, look.skin, "f")}
      {r(3, 3, 1, 1, "#111827", "e1")}
      {r(6, 3, 1, 1, "#111827", "e2")}
      {r(4, 5, 2, 1, "#9a5b45", "m")}
      {r(4, 6, 2, 1, look.skin, "n")}
      {r(2, 7, 6, 4, look.shirt, "b")}
      {r(1, 7, 1, 4, look.shirt, "a1")}
      {r(8, 7, 1, 4, look.shirt, "a2")}
      {r(1, 11, 1, 1, look.skin, "k1")}
      {r(8, 11, 1, 1, look.skin, "k2")}
      {look.extra?.map(([x, y, w, h, c], i) => r(x, y, w, h, c, `x${i}`))}
      <g className="vo-legs-a">
        {r(3, 11, 1, 3, look.pants, "la1")}
        {r(6, 11, 1, 2, look.pants, "la2")}
        {r(4, 11, 2, 1, look.pants, "lp")}
      </g>
      <g className="vo-legs-b">
        {r(3, 11, 1, 2, look.pants, "lb1")}
        {r(6, 11, 1, 3, look.pants, "lb2")}
        {r(4, 11, 2, 1, look.pants, "lq")}
      </g>
      {carry && (
        <>
          {r(7, 8, 3, 4, "#f8fafc", "d")}
          {r(7.5, 9, 2, 0.5, "#94a3b8", "d1")}
          {r(7.5, 10, 2, 0.5, "#94a3b8", "d2")}
        </>
      )}
    </svg>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const seatPose = (p: Pt): Pose => ({ ...p, ms: 0, walking: false, left: false, carry: false, seated: true });

const label: Record<string, string> = { running: "Working now", done: "Done", error: "Needs a look", stale: "Missed a run" };

export function VirtualOffice({ agents }: { agents: OfficeAgent[] }) {
  const router = useRouter();
  const [poses, setPoses] = useState<Record<string, Pose>>(() => {
    const p: Record<string, Pose> = { chief_of_staff: seatPose(CHIEF.seat) };
    for (const id of ORDER) p[id] = seatPose(DESKS[id].seat);
    return p;
  });
  const [said, setSaid] = useState<Record<string, string>>({});
  const [poked, setPoked] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const alive = useRef(true);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const prev = useRef<Record<string, string> | null>(null);
  const pollUntil = useRef(0);
  const where = useRef<Record<string, Pt>>({ chief_of_staff: CHIEF.seat, ...Object.fromEntries(ORDER.map((id) => [id, DESKS[id].seat])) });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const say = useCallback((id: string, text: string, ms = 2200) => {
    setSaid((s) => ({ ...s, [id]: text }));
    setTimeout(() => alive.current && setSaid((s) => (s[id] === text ? { ...s, [id]: "" } : s)), ms);
  }, []);

  // Walks one sprite through a list of points, one straight line at a time.
  const walk = useCallback(async (id: string, points: Pt[], carry = false) => {
    for (const to of points) {
      if (!alive.current) return;
      const f: Pt = where.current[id] ?? to;
      const dist = Math.hypot(to.x - f.x, (to.y - f.y) * 0.56);
      const ms = reduced() ? 0 : Math.max(250, Math.round(dist * 55));
      where.current[id] = to;
      setPoses((p) => ({ ...p, [id]: { ...to, ms, walking: ms > 0, left: to.x < f.x, carry, seated: false } }));
      await sleep(ms + 30);
    }
  }, []);

  const sitDown = useCallback((id: string, seat: Pt) => {
    where.current[id] = seat;
    setPoses((p) => ({ ...p, [id]: seatPose(seat) }));
  }, []);

  // An agent that just finished walks its report over to the Chief of Staff.
  const report = useCallback(
    (id: string, ok: boolean) => {
      queue.current = queue.current.then(async () => {
        if (!alive.current || !DESKS[id]) return;
        const d = DESKS[id];
        await walk(id, [d.front, DOOR, REPORT], true);
        say(id, ok ? "Report's in!" : "Hit a snag…");
        say("chief_of_staff", ok ? "Thanks!" : "I'll flag it.");
        await sleep(1300);
        await walk(id, [DOOR, d.front, d.seat]);
        sitDown(id, d.seat);
      });
    },
    [walk, say, sitDown]
  );

  // Watch the real run statuses: running -> done/error triggers the report walk.
  const sig = agents.map((a) => `${a.id}:${a.status}`).join("|");
  useEffect(() => {
    const now: Record<string, string> = Object.fromEntries(agents.map((a) => [a.id, a.status]));
    const before = prev.current;
    prev.current = now;
    if (!before) return;
    for (const a of agents) {
      if (before[a.id] === "running" && a.status !== "running") {
        if (a.id === "chief_of_staff") say(a.id, a.status === "error" ? "Something broke." : "Priorities updated!", 3500);
        else report(a.id, a.status !== "error");
      }
      if (a.status === "running") setPoked((p) => (p[a.id] ? { ...p, [a.id]: 0 } : p));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  // After a refresh, check for news more often than the usual minute.
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() < pollUntil.current) router.refresh();
      setPoked((p) => {
        const cut = Date.now() - 4 * 60e3;
        return Object.values(p).some((v) => v && v < cut) ? Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v && v < cut ? 0 : v])) : p;
      });
    }, 15000);
    return () => clearInterval(t);
  }, [router]);

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const call = fetch("/admin/api/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent: "all" }) })
      .then(async (r) => {
        const body = (await r.json().catch(() => ({ error: "Your session may have expired. Reload and sign in again." }))) as { ok?: boolean; error?: string; busy?: boolean };
        return { ok: r.ok && body.ok === true, body };
      })
      .catch(() => ({ ok: false, body: { error: "Couldn't reach the server." } as { ok?: boolean; error?: string; busy?: boolean } }));

    say("chief_of_staff", "Team, update time!", 1600);
    await sleep(reduced() ? 0 : 900);
    await walk("chief_of_staff", [DOOR]);
    const res = await call;
    for (const id of ORDER) {
      if (!alive.current) return;
      await walk("chief_of_staff", [DESKS[id].front]);
      say("chief_of_staff", res.ok || res.body.busy ? "Run your checks!" : "Hmm…", 1100);
      if (res.ok) {
        say(id, "On it!", 1400);
        setPoked((p) => ({ ...p, [id]: Date.now() }));
      }
      await sleep(reduced() ? 0 : 700);
    }
    await walk("chief_of_staff", [DOOR, CHIEF.seat]);
    sitDown("chief_of_staff", CHIEF.seat);
    if (res.ok) {
      setMsg({ text: "Dispatched. Each agent walks its report over when it finishes, usually within 5 minutes." });
      pollUntil.current = Date.now() + 10 * 60e3;
      setTimeout(() => router.refresh(), 8000);
    } else {
      setMsg({ text: res.body.error ?? "Refresh failed.", bad: !res.body.busy });
    }
    setBusy(false);
  }

  const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
  const chief = byId.chief_of_staff;
  const working = agents.filter((a) => a.status === "running").length;

  const stateOf = (id: string) => {
    const a = byId[id];
    if (!a) return "done";
    if (a.status !== "running" && poked[id]) return "starting";
    return a.status;
  };
  const bubble = (id: string) => {
    if (said[id]) return said[id];
    const s = stateOf(id);
    if (!poses[id]?.seated) return "";
    if (s === "running" || s === "starting") return "…";
    if (s === "error") return "!";
    if (s === "stale") return "z z";
    return "";
  };

  const person = (id: string) => {
    const p = poses[id];
    const s = stateOf(id);
    const b = bubble(id);
    return (
      <div
        key={`p-${id}`}
        className={`vo-person ${s}${p.walking ? " walking" : ""}${p.seated ? " seated" : ""}${p.left ? " left" : ""}`}
        style={{ left: `${p.x}%`, top: `${p.y}%`, transitionDuration: `${p.ms}ms` }}
      >
        {b && <span className={`vo-bubble${b === "!" ? " bad" : ""}`}>{b}</span>}
        <div className="vo-body">
          <Sprite look={LOOKS[id]} carry={p.carry} />
        </div>
      </div>
    );
  };

  const tip = (a: OfficeAgent) => (
    <span className="vo-tip" role="tooltip">
      <b>{a.name}</b>
      <span className={`a-pill ${a.status}`}>{label[a.status]}</span>
      <span>{a.desc}</span>
      <span className="muted">{a.every} · last run {a.last}</span>
      {a.note && <span className="vo-note">{a.note}</span>}
    </span>
  );

  return (
    <section className="vo a-panel" aria-label="Virtual office">
      <div className="vo-hd">
        <div>
          <h3>The office</h3>
          <p className="muted">{working ? `${working} agent${working === 1 ? "" : "s"} working right now.` : "Everyone is at their desk. Hover anyone to see what they do."}</p>
        </div>
        <button type="button" className="a-btn primary" onClick={refresh} disabled={busy}>
          {busy ? "Briefing the team…" : "Refresh all agents"}
        </button>
      </div>
      {msg && <p className={msg.bad ? "a-err" : "vo-msg"} role="status">{msg.text}</p>}

      <div className="vo-scene">
        <div className="vo-wall">
          <span className="vo-win" style={{ left: "6%" }} />
          <span className="vo-win" style={{ left: "24%" }} />
          <span className="vo-win" style={{ left: "42%" }} />
          <span className="vo-sign">SMR HQ</span>
        </div>
        <div className="vo-room">
          <span className="vo-room-sign">Chief of Staff</span>
        </div>
        <span className="vo-glass" style={{ top: "20%", height: "36%" }} />
        <span className="vo-glass" style={{ top: "80%", height: "20%" }} />
        <span className="vo-plant" style={{ left: "0.5%", top: "22%" }} />
        <span className="vo-plant" style={{ left: "58%", top: "22%" }} />
        <span className="vo-plant" style={{ left: "94%", top: "84%" }} />
        <span className="vo-cooler" style={{ left: "55%", top: "84%" }} />
        <span className="vo-rug" />

        {ORDER.map((id) => {
          const d = DESKS[id];
          const s = stateOf(id);
          return (
            <div key={`d-${id}`} className={`vo-desk ${s}`} style={{ left: `${d.desk.x}%`, top: `${d.desk.y}%` }}>
              <span className="vo-mon"><i /></span>
              <span className="vo-mug" />
            </div>
          );
        })}
        <div className={`vo-desk big ${stateOf("chief_of_staff")}`} style={{ left: `${CHIEF.desk.x}%`, top: `${CHIEF.desk.y}%` }}>
          <span className="vo-mon"><i /></span>
          <span className="vo-lamp" />
        </div>

        {["chief_of_staff", ...ORDER].map(person)}

        {ORDER.map((id) => {
          const a = byId[id];
          const d = DESKS[id];
          if (!a) return null;
          return (
            <Link
              key={`h-${id}`}
              href={a.href}
              className={`vo-hot${d.tipUp ? " up" : ""}`}
              style={{ left: `${d.desk.x - 0.5}%`, top: `${d.seat.y}%` }}
              aria-label={`${a.name}: ${label[a.status]}. ${a.desc}`}
            >
              {tip(a)}
            </Link>
          );
        })}
        {chief && (
          <Link
            href="#priorities"
            className="vo-hot chief"
            style={{ left: `${CHIEF.desk.x - 1}%`, top: `${CHIEF.seat.y}%` }}
            aria-label={`${chief.name}: ${label[chief.status]}. ${chief.desc}`}
          >
            {tip(chief)}
          </Link>
        )}
      </div>
    </section>
  );
}
