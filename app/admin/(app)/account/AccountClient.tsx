"use client";

import { useState } from "react";
import { authClient } from "@/lib/admin/auth-client";
import { savePrefs } from "../../_actions/auth";
import { toast } from "../../_components/toast";

type Prefs = { theme?: string; language?: string; notify?: Record<string, boolean> };

export function AccountClient({ prefs }: { prefs: Prefs }) {
  const [pwErr, setPwErr] = useState("");
  const [busy, setBusy] = useState(false);
  const n = prefs.notify ?? { leads: true, invoices: true, messages: true };
  return (
    <div className="grid-2">
      <section className="card">
        <h2>Preferences</h2>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          const r = await savePrefs(new FormData(e.currentTarget));
          if (r.ok) { toast("Preferences saved."); window.location.reload(); } else toast(r.error, "error");
        }}>
          <label className="field"><span>Theme</span>
            <select name="theme" defaultValue={prefs.theme ?? "system"}><option value="system">Follow my device</option><option value="light">Light</option><option value="dark">Dark</option></select>
          </label>
          <label className="field"><span>Language</span>
            <select name="language" defaultValue={prefs.language ?? "en"}><option value="en">English</option><option value="te">Telugu (coming soon)</option><option value="hi">Hindi (coming soon)</option></select>
          </label>
          <fieldset className="field"><legend>Notify me about</legend>
            <label className="check"><input type="checkbox" name="notifyLeads" defaultChecked={n.leads !== false} /> New leads assigned to me</label>
            <label className="check"><input type="checkbox" name="notifyInvoices" defaultChecked={n.invoices !== false} /> Paid and overdue invoices</label>
            <label className="check"><input type="checkbox" name="notifyMessages" defaultChecked={n.messages !== false} /> New messages in my threads</label>
          </fieldset>
          <button className="btn primary">Save preferences</button>
        </form>
      </section>
      <section className="card">
        <h2>Change password</h2>
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          if (fd.get("newPassword") !== fd.get("again")) return setPwErr("The two new passwords do not match.");
          setBusy(true); setPwErr("");
          const r = await authClient.changePassword({ currentPassword: String(fd.get("current")), newPassword: String(fd.get("newPassword")), revokeOtherSessions: true }).catch(() => null);
          setBusy(false);
          if (!r || r.error) setPwErr(r?.error?.message || "Could not change the password.");
          else { form.reset(); toast("Password changed. Other devices are signed out."); }
        }}>
          <label className="field"><span>Current password</span><input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="field"><span>New password</span><input name="newPassword" type="password" minLength={12} autoComplete="new-password" required /><small className="hint">At least 12 characters.</small></label>
          <label className="field"><span>Type it again</span><input name="again" type="password" minLength={12} autoComplete="new-password" required aria-invalid={!!pwErr} aria-describedby={pwErr ? "pw-err" : undefined} /></label>
          {pwErr && <p className="err" id="pw-err" role="alert"><span aria-hidden>✕</span> {pwErr}</p>}
          <button className="btn primary" disabled={busy}>{busy ? "Saving" : "Change password"}</button>
        </form>
      </section>
    </div>
  );
}
