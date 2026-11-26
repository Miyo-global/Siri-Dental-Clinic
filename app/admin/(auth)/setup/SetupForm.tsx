"use client";

import { useState, useTransition } from "react";
import { setupAccount } from "../../_actions/admin";

export function SetupForm({ email }: { email: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (fd.get("password") !== fd.get("confirm")) { setError("Passwords do not match."); return; }
        start(async () => {
          const r = await setupAccount(fd).catch(() => ({ ok: false as const, error: "Could not reach the server." }));
          if (r.ok) window.location.href = "/admin/login?setup=1";
          else setError(r.error);
        });
      }}
    >
      <label className="field"><span>Full name</span><input name="name" autoComplete="name" required minLength={2} /></label>
      <label className="field"><span>Work email</span><input name="email" type="email" autoComplete="username" defaultValue={email} required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="new-password" required minLength={12} aria-describedby="pw-hint" /></label>
      <p id="pw-hint" className="hint">At least 12 characters. A short sentence works well.</p>
      <label className="field"><span>Confirm password</span><input name="confirm" type="password" autoComplete="new-password" required minLength={12} /></label>
      {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={pending}>{pending ? "Creating account" : "Create account"}</button>
      <p className="hint">Already set up? <a href="/admin/login">Sign in</a></p>
    </form>
  );
}
