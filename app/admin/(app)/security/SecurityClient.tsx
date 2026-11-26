"use client";

import { useState } from "react";
import { authClient } from "@/lib/admin/auth-client";
import { auditMfa } from "../../_actions/admin";
import { toast } from "../../_components/toast";

export function SecurityClient({ enabled }: { enabled: boolean }) {
  const [setup, setSetup] = useState<{ uri: string; secret: string; codes: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call<T>(fn: () => Promise<{ data?: T | null; error?: { message?: string } | null }>) {
    setBusy(true); setError("");
    try {
      const r = await fn();
      if (r.error) { setError(r.error.message || "That did not work."); return null; }
      return r.data ?? null;
    } catch { setError("Could not reach the server."); return null; } finally { setBusy(false); }
  }

  if (enabled && !setup) {
    return (
      <section className="card narrow-l">
        <h2>Two-step sign-in is on</h2>
        <p className="sub">You will be asked for a code from your authenticator app each time you sign in.</p>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const data = await call(() => authClient.twoFactor.generateBackupCodes({ password: String(fd.get("password")) }));
          if (data) setSetup({ uri: "", secret: "", codes: data.backupCodes });
        }}>
          <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
          {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
          <div className="row">
            <button className="btn" disabled={busy}>Make new backup codes</button>
            <button type="button" className="btn danger" disabled={busy} onClick={async (e) => {
              const pw = (e.currentTarget.form?.elements.namedItem("password") as HTMLInputElement).value;
              if (!pw) { setError("Enter your password first."); return; }
              if (!window.confirm("Turn off two-step sign-in? You will not be able to publish until it is back on.")) return;
              const ok = await call(() => authClient.twoFactor.disable({ password: pw }));
              if (ok !== null) { await auditMfa(false); window.location.reload(); }
            }}>Turn off</button>
          </div>
        </form>
      </section>
    );
  }

  if (setup) {
    return (
      <section className="card narrow-l stack">
        {setup.uri && (
          <>
            <h2>1. Add Siri Dental to your authenticator app</h2>
            <p className="sub">In Google Authenticator, 1Password or similar, choose to enter a setup key and paste the key below. Some apps accept the full link.</p>
            <div className="field"><span>Setup key</span><code className="secret">{setup.secret}</code></div>
            <div className="row">
              <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(setup.secret).then(() => toast("Key copied."))}>Copy key</button>
              <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(setup.uri).then(() => toast("Link copied."))}>Copy otpauth link</button>
            </div>
          </>
        )}
        <h2>{setup.uri ? "2. Save your backup codes" : "Your new backup codes"}</h2>
        <p className="sub">Each code works once if you lose your phone. They are shown only now. Store them somewhere safe.</p>
        <ul className="codes">{setup.codes.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
        <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(setup.codes.join("\n")).then(() => toast("Codes copied."))}>Copy codes</button>
        {setup.uri ? (
          <form className="stack" onSubmit={async (e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code") || "").trim();
            const ok = await call(() => authClient.twoFactor.verifyTotp({ code }));
            if (ok !== null) { await auditMfa(true); toast("Two-step sign-in is on."); window.location.href = "/admin"; }
          }}>
            <h2>3. Confirm with a code</h2>
            <label className="field"><span>6 digit code</span><input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required /></label>
            {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
            <button className="btn primary" disabled={busy}>Turn on two-step sign-in</button>
          </form>
        ) : <button type="button" className="btn primary" onClick={() => setSetup(null)}>Done</button>}
      </section>
    );
  }

  return (
    <section className="card narrow-l">
      <h2>Turn on two-step sign-in</h2>
      <p className="sub">You will need an authenticator app on your phone. Confirm your password to begin.</p>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        const pw = String(new FormData(e.currentTarget).get("password"));
        const data = await call(() => authClient.twoFactor.enable({ password: pw }));
        if (data && "totpURI" in data) setSetup({ uri: data.totpURI, secret: new URL(data.totpURI).searchParams.get("secret") || "", codes: data.backupCodes });
      }}>
        <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
        <button className="btn primary" disabled={busy}>Start setup</button>
      </form>
    </section>
  );
}
