"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";

type Step = "password" | "code" | "enrol";

// Says what went wrong without telling an attacker which of the email or the
// password was wrong.
function explain(e: unknown): string {
  const err = e as { code?: string; name?: string; message?: string; status?: number };
  const code = err?.code ?? "";
  if (code === "invalid_credentials") return "Wrong email or password.";
  if (code === "email_not_confirmed") return "Your user isn't confirmed yet. In Supabase, open Authentication > Users, then confirm the user (or delete it and add it again with Auto Confirm User ticked).";
  if (code === "mfa_verification_failed" || code === "mfa_challenge_expired") return "That code didn't match. Wait for a fresh code and try again.";
  if (code === "mfa_totp_enroll_not_enabled" || code === "mfa_totp_verify_not_enabled") return "Authenticator codes are switched off in Supabase. Turn on TOTP under Authentication > Multi-Factor, then try again.";
  if (code === "mfa_factor_name_conflict" || code === "too_many_enrolled_mfa_factors") return "An old, unfinished authenticator set-up is in the way. In Supabase, open Authentication > Users, open your user and delete its MFA factors, then sign in again.";
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || err?.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  if (err?.name === "AuthRetryableFetchError" || err?.name === "TypeError" || err?.status === 0) return "Couldn't reach Supabase. Check that NEXT_PUBLIC_SUPABASE_URL is your project URL (https://<id>.supabase.co) and that Supabase isn't down.";
  if (/invalid api key|no api key/i.test(err?.message ?? "")) return "Supabase rejected the publishable key. Check NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel, then redeploy.";
  const detail = [err?.name, code, err?.status, err?.message].filter(Boolean).join(" · ");
  return `Sign-in failed. Details: ${detail || String(e)}`;
}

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
  const stage = useRef("start");

  if (!configured) {
    return (
      <div className="a-lock a-panel">
        <div className="a-mark"><span className="a-logo">SR</span>Admin</div>
        <h1>Not set up yet</h1>
        <p className="muted">The Supabase URL and publishable key are missing from this deployment&apos;s environment variables.</p>
      </div>
    );
  }

  // NEXT_PUBLIC_ values are baked in when Vercel builds the site, so keys added
  // after the last build only arrive after a redeploy.
  if (!supabaseUrl || !supabaseKey) {
    return (
      <div className="a-lock a-panel">
        <div className="a-mark"><span className="a-logo">SR</span>Admin</div>
        <h1>Redeploy needed</h1>
        <p className="muted">This build doesn&apos;t include the Supabase settings. In Vercel, open Deployments, pick the latest one and choose Redeploy.</p>
      </div>
    );
  }

  const supabase = createClient();
  const done = () => { window.location.assign("/admin"); };

  async function afterPassword() {
    stage.current = "check level";
    const { data: aal, error: aalErr } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalErr) throw aalErr;
    if (aal?.currentLevel === "aal2") return done();
    stage.current = "list factors";
    const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
    if (listErr) throw listErr;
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
    stage.current = "enrol";
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}` });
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
        stage.current = "password";
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setPassword("");
        await afterPassword();
      } else {
        stage.current = "verify code";
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) throw error;
        done();
      }
    } catch (e) {
      console.error("admin sign-in", e);
      setErr(`${explain(e)} [step: ${stage.current}]`);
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
