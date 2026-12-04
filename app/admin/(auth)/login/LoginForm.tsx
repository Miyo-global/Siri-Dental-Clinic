"use client";

import { useState } from "react";
import { signInStaff } from "../../_actions/auth";

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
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
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="err" id="login-err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
      <p className="hint"><a href="/admin/forgot">Forgot password?</a> · First time here? <a href="/admin/setup">Set up your account</a></p>
    </form>
  );
}
