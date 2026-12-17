"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Step = "password" | "code" | "enrol";

// One generic message for every sign-in failure, so the form never tells an
// attacker whether the email, the password or the code was wrong.
const FAIL = "That didn't work. Check your details and try again.";

export function LoginForm({ configured }: { configured: boolean }) {
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!configured) {
    return (
      <div className="a-lock a-panel">
        <div className="a-mark"><span className="a-logo">SR</span>Admin</div>
        <h1>Not set up yet</h1>
        <p className="muted">The Supabase URL and publishable key are missing from this deployment&apos;s environment variables.</p>
      </div>
    );
  }

  const supabase = createClient();
  const done = () => { window.location.assign("/admin"); };

  async function afterPassword() {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") return done();
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp?.[0];
    if (verified) {
      setFactorId(verified.id);
      setStep("code");
      return;
    }
    // First sign-in: set up the authenticator. Clear any half-finished set-up first.
    for (const f of factors?.all ?? []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" });
    if (error || !data) throw error ?? new Error("enrol failed");
    setFactorId(data.id);
    setQr(data.totp.qr_code);
    setSecret(data.totp.secret);
    setStep("enrol");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (step === "password") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setPassword("");
        await afterPassword();
      } else {
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) throw error;
        done();
      }
    } catch {
      setErr(FAIL);
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    await supabase.auth.signOut();
    setStep("password");
    setCode("");
    setErr("");
  }

  return (
    <form className="a-lock a-panel" onSubmit={submit} autoComplete="on">
      <div className="a-mark"><span className="a-logo">SR</span>Private area</div>
      {step === "password" && (
        <>
          <h1>Sign in</h1>
          <label htmlFor="adm-email">Email</label>
          <input id="adm-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="adm-pass">Password</label>
          <input id="adm-pass" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="a-btn primary" type="submit" disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
        </>
      )}
      {step === "enrol" && (
        <>
          <h1>Set up your authenticator</h1>
          <p className="muted" style={{ margin: 0 }}>Scan this with Google Authenticator, then type the 6-digit code it shows. You only do this once.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="qr" src={qr} alt="QR code for your authenticator app" />
          <p className="secret">Can&apos;t scan? Enter this key instead: {secret}</p>
        </>
      )}
      {step === "code" && (
        <>
          <h1>Authenticator code</h1>
          <p className="muted" style={{ margin: 0 }}>Enter the 6-digit code from Google Authenticator.</p>
        </>
      )}
      {step !== "password" && (
        <>
          <label htmlFor="adm-code">Code</label>
          <input id="adm-code" className="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button className="a-btn primary" type="submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify and enter"}</button>
          <button className="a-btn" type="button" onClick={cancel} style={{ marginTop: 10 }}>Cancel</button>
        </>
      )}
      {err && <p className="a-err" role="alert">{err}</p>}
    </form>
  );
}
