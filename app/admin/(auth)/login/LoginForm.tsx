"use client";

import { useState } from "react";
import { authClient } from "@/lib/admin/auth-client";

export function LoginForm() {
  const [step, setStep] = useState<"password" | "totp" | "backup">("password");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ error?: { message?: string } | null; data?: unknown } | undefined>) {
    setBusy(true);
    setError("");
    try {
      const r = await fn();
      if (r?.error) setError(r.error.message || "That did not work. Please try again.");
      return r;
    } catch {
      setError(navigator.onLine ? "Sign in failed. Please try again." : "You are offline.");
    } finally {
      setBusy(false);
    }
  }

  if (step === "password") {
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const r = await run(() => authClient.signIn.email({ email: String(fd.get("email")), password: String(fd.get("password")) }));
          if (!r || r.error) return;
          if ((r.data as { twoFactorRedirect?: boolean })?.twoFactorRedirect) setStep("totp");
          else window.location.href = "/admin";
        }}
      >
        <label className="field"><span>Work email</span><input name="email" type="email" autoComplete="username" required /></label>
        <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required minLength={12} /></label>
        {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
        <p className="hint">First time here? <a href="/admin/setup">Set up your account</a></p>
      </form>
    );
  }

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code") || "").trim();
        const r = await run(() => step === "totp"
          ? authClient.twoFactor.verifyTotp({ code, trustDevice: false })
          : authClient.twoFactor.verifyBackupCode({ code }));
        if (r && !r.error) window.location.href = "/admin";
      }}
    >
      <p className="sub">{step === "totp" ? "Enter the 6 digit code from your authenticator app." : "Enter one of your saved backup codes."}</p>
      <label className="field">
        <span>{step === "totp" ? "Authentication code" : "Backup code"}</span>
        <input name="code" key={step} inputMode={step === "totp" ? "numeric" : "text"} autoComplete="one-time-code" pattern={step === "totp" ? "[0-9]{6}" : undefined} required autoFocus />
      </label>
      {error && <p className="err" role="alert"><span aria-hidden>✕</span> {error}</p>}
      <button className="btn primary block" disabled={busy}>{busy ? "Checking" : "Verify"}</button>
      <button type="button" className="btn ghost block" onClick={() => { setError(""); setStep(step === "totp" ? "backup" : "totp"); }}>
        {step === "totp" ? "Use a backup code instead" : "Use authenticator code"}
      </button>
    </form>
  );
}
