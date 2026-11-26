import { asc, like, not, and } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { allowedEmails } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate } from "@/lib/admin/ist";
import { deleteSetting, inviteUser, revokeInvite, saveSetting, setUserActive, setUserRole } from "../../_actions/admin";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Settings", robots: { index: false, follow: false } };
const ROLES = ["writer", "reviewer", "editor", "admin"] as const;
const RoleSelect = ({ v }: { v?: string }) => (
  <select name="role" defaultValue={v || "writer"} aria-label="Role">{ROLES.map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</select>
);

export default async function Settings() {
  const s = await requireStaff();
  if (!can(s.role, "settings.manage")) return <Denied what="settings" />;
  const { settings, user } = schema;
  const [site, invites, users] = await Promise.all([
    db().select().from(settings).where(and(not(like(settings.key, "invite:%")), not(like(settings.key, "views:%")))).orderBy(asc(settings.key)),
    db().select().from(settings).where(like(settings.key, "invite:%")),
    db().select({ id: user.id, name: user.name, email: user.email, role: user.role, active: user.active, mfa: user.twoFactorEnabled, createdAt: user.createdAt }).from(user).orderBy(asc(user.createdAt)),
  ]);
  const allow = allowedEmails();
  return (
    <>
      <PageHead eyebrow="Admin" title="Settings" sub="Site values and who can use the blog studio." />

      <section className="card">
        <h2>Users</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col">Two-step</th><th scope="col">Access</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong><div className="meta">{u.email} · since {formatIstDate(u.createdAt)}</div>
                    {!allow.includes(u.email.toLowerCase()) && <Pill tone="error" icon="✕">Not on allow-list</Pill>}</td>
                  <td>
                    {u.id === s.userId ? <span>{u.role} (you)</span> : (
                      <ActionForm action={setUserRole} success="Role updated." className="inline">
                        <input type="hidden" name="id" value={u.id} /><RoleSelect v={u.role} /><button className="btn sm">Set</button>
                      </ActionForm>
                    )}
                  </td>
                  <td>{u.mfa ? <Pill tone="success" icon="✓">On</Pill> : <Pill tone="warning" icon="!">Off</Pill>}</td>
                  <td>
                    {u.id === s.userId ? <Pill tone="success" icon="●">Active</Pill> : (
                      <ActionForm action={setUserActive} success={u.active ? "Access removed." : "Access restored."} confirm={u.active ? `Deactivate ${u.name}? They will be signed out now.` : undefined} className="inline">
                        <input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={u.active ? "0" : "1"} />
                        {u.active ? <Pill tone="success" icon="●">Active</Pill> : <Pill tone="neutral" icon="○">Deactivated</Pill>}
                        <button className={`btn sm ${u.active ? "danger" : ""}`}>{u.active ? "Deactivate" : "Reactivate"}</button>
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Invite someone</h2>
          <p className="sub">The email must be on ADMIN_ALLOWED_EMAILS. They then create their account at /admin/setup.</p>
          <ActionForm action={inviteUser} success="Invite saved. Share the setup link." reset>
            <label className="field"><span>Email</span><input name="email" type="email" required /></label>
            <label className="field"><span>Role</span><RoleSelect /></label>
            <button className="btn primary">Invite</button>
          </ActionForm>
        </section>
        <section className="card">
          <h2>Pending invites</h2>
          {!invites.length ? <p className="meta">No pending invites.</p> : (
            <ul className="list">
              {invites.map((i) => {
                const email = i.key.slice(7);
                const v = i.value as { role?: string };
                return (
                  <li key={i.key}>
                    <span>{email} <span className="meta">as {v?.role}</span><div className="meta">Setup link: /admin/setup?invite={encodeURIComponent(email)}</div></span>
                    <ActionForm action={revokeInvite} success="Invite revoked." className="inline"><input type="hidden" name="email" value={email} /><button className="btn sm danger">Revoke</button></ActionForm>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Site settings</h2>
        <p className="sub">Simple key and value pairs. Values that look like JSON are stored as JSON.</p>
        <div className="stack">
          {site.map((row) => (
            <div key={row.key} className="row-form">
              <ActionForm action={saveSetting} success="Setting saved." className="inline grow">
                <input type="hidden" name="key" value={row.key} />
                <code>{row.key}</code>
                <label className="sr-only" htmlFor={`set-${row.key}`}>Value</label>
                <input id={`set-${row.key}`} name="value" defaultValue={typeof row.value === "string" ? row.value : JSON.stringify(row.value)} className="grow" />
                <button className="btn sm">Save</button>
              </ActionForm>
              <ActionForm action={deleteSetting} success="Setting removed." confirm={`Remove ${row.key}?`} className="inline">
                <input type="hidden" name="key" value={row.key} /><button className="btn sm danger">Remove</button>
              </ActionForm>
            </div>
          ))}
          <ActionForm action={saveSetting} success="Setting added." reset className="row-form">
            <label className="field"><span>Key</span><input name="key" required pattern="[a-z0-9_.\-]{2,60}" /></label>
            <label className="field grow"><span>Value</span><input name="value" /></label>
            <button className="btn">Add setting</button>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
