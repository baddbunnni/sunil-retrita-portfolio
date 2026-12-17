import { AGENTS } from "@/lib/admin/agents";
import { getAdmin } from "@/lib/supabase/server";
import { CvCard } from "@/components/admin/cv-card";

export default async function SettingsPage() {
  const { supabase } = await getAdmin();
  const { data } = await supabase.from("profile").select("skills,updated_at").eq("id", 1).maybeSingle();
  const labels: Record<string, string> = { "power bi": "Power BI", sql: "SQL", erp: "ERP", mba: "MBA", cima: "CIMA", swiftui: "SwiftUI", netsuite: "NetSuite", llm: "LLM", nlp: "NLP", fintech: "FinTech", ios: "iOS", aws: "AWS" };
  const skills = ((data?.skills as string[] | undefined) ?? []).map((s) => labels[s] ?? s.charAt(0).toUpperCase() + s.slice(1));
  return (
    <>
      <h1 className="a-title">Settings</h1>
      <p className="a-sub">What each agent watches and when it runs. These live in the agents&apos; config file in the repository, so changing one is a small code change.</p>
      <div className="a-prefs">
        <CvCard skills={skills} readAt={(data?.updated_at as string | undefined) ?? null} />
        <section className="a-panel">
          <h3>Sneaker agent</h3>
          <div className="line"><span>Sizes</span><span className="mono">EU 42 · 42.5</span></div>
          <div className="line"><span>Brands</span><span className="muted" style={{ textAlign: "right" }}>Nike, Jordan, Zellerfeld, Off-White, BAPE + collabs</span></div>
          <div className="line"><span>Phone alerts</span><span className="muted">New drop from your brands, and the day before</span></div>
        </section>
        <section className="a-panel">
          <h3>Schedules (UK time)</h3>
          {AGENTS.map((a) => <div className="line" key={a.id}><span>{a.name}</span><span className="mono">{a.every}</span></div>)}
        </section>
        <section className="a-panel">
          <h3>Security</h3>
          <div className="line"><span>Sign-in</span><span className="a-pill done">Password + authenticator</span></div>
          <div className="line"><span>Data access</span><span className="muted">Only your verified session can read</span></div>
          <div className="line"><span>Auto-lock</span><span className="mono">After 1 h idle</span></div>
          <div className="line"><span>Search engines</span><span className="muted">Blocked (noindex)</span></div>
        </section>
      </div>
    </>
  );
}
