"use client";

import { useState } from "react";
import { authClient } from "@/lib/admin/auth-client";

export function ResetForm({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const pw = String(fd.get("password")), again = String(fd.get("again"));
      if (pw !== again) return setError("The two passwords do not match.");
      setBusy(true); setError("");
      const r = await authClient.resetPassword({ newPassword: pw, token }).catch(() => null);
      setBusy(false);
      if (!r || r.error) setError(r?.error?.message || "Could not change the password. The link may have expired.");
      else window.location.href = "/admin/login?reset=1";
    }}>
      <label className="field"><span>New password</span><input name="password" type="password" minLength={12} autoComplete="new-password" required /><small className="hint">At least 12 characters.</small></label>
      <label className="field"><span>Type it again</span><input name="again" type="password" minLength={12} autoComplete="new-password" required aria-invalid={!!error} aria-describedby={error ? "r-err" : undefined} /></label>
      {error && <p className="err" id="r-err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? "Saving" : "Save new password"}</button>
    </form>
  );
}
