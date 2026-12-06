"use client";

import { useState } from "react";
import { signInDemo, signInStaff } from "../../_actions/auth";

export function LoginForm({ demo }: { demo: { role: string; label: string }[] }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  async function quick(role: string) {
    setBusy(true); setError("");
    try {
      const r = await signInDemo(role);
      if (r.ok) window.location.assign("/admin");
      else setError(r.error);
    } catch {
      setError(navigator.onLine ? "Sign in failed. Please try again." : "You are offline.");
    } finally { setBusy(false); }
  }
  return (
    <>
    {demo.length > 0 && (
      <section className="stack demo-login" aria-labelledby="demo-h">
        <p id="demo-h" className="meta">Demo accounts: sign in with one click.</p>
        <div className="demo-grid">
          {demo.map((d) => <button key={d.role} type="button" className="btn" disabled={busy} onClick={() => void quick(d.role)}>{d.label}</button>)}
        </div>
        <p className="meta">Or sign in with your own account:</p>
      </section>
    )}
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError("");
        try {
          const r = await signInStaff(new FormData(e.currentTarget));
          if (r.ok) window.location.href = "/admin";
          else setError(r.error);
        } catch {
          setError(navigator.onLine ? "Sign in failed. Please try again." : "You are offline.");
        } finally { setBusy(false); }
      }}
    >
      <label className="field"><span>Email or mobile</span>
        <input name="identifier" autoComplete="username" required aria-describedby={error ? "login-err" : undefined} aria-invalid={!!error} placeholder="you@siridental.clinic or 98xxxxxxxx" />
      </label>
      <div className="field"><label htmlFor="login-pw">Password</label>
        <div className="pw-row">
          <input id="login-pw" name="password" type={show ? "text" : "password"} autoComplete="current-password" required aria-describedby={error ? "login-err" : undefined} aria-invalid={!!error} />
          <button type="button" className="btn sm" aria-pressed={show} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
        </div>
      </div>
      {error && <p className="err" id="login-err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
      <p className="hint"><a href="/admin/forgot">Forgot password?</a> · First time here? <a href="/admin/setup">Set up your account</a></p>
    </form>
    </>
  );
}
