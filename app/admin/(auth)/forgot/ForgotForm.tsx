"use client";

import { useState } from "react";
import { requestReset } from "../../_actions/auth";

export function ForgotForm() {
  const [done, setDone] = useState<null | boolean>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (done !== null) {
    return (
      <div className="stack">
        <p className="banner tone-success" role="status"><span aria-hidden>✓</span>
          {done ? "If that account exists, a reset link is on its way to the account email. It works for 30 minutes."
            : "Email is not set up for this clinic yet. Ask the clinic owner or manager to set a new password for you from Staff."}
        </p>
        <a className="btn ghost block" href="/admin/login">Back to sign in</a>
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const r = await requestReset(new FormData(e.currentTarget)).catch(() => null);
      setBusy(false);
      if (!r) setError("Could not reach the server.");
      else if (!r.ok) setError(r.error);
      else setDone(r.emailOn);
    }}>
      <p className="sub">Enter the email or mobile on your staff account.</p>
      <label className="field"><span>Email or mobile</span><input name="identifier" autoComplete="username" required aria-invalid={!!error} aria-describedby={error ? "f-err" : undefined} /></label>
      {error && <p className="err" id="f-err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? "Sending" : "Send reset link"}</button>
      <p className="hint"><a href="/admin/login">Back to sign in</a></p>
    </form>
  );
}
