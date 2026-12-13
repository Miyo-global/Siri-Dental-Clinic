import { asc, like } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ASSIGNABLE_ROLES, can, canAssign, canManage, ROLES, ROLE_LABEL, type Action, type Role } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate } from "@/lib/admin/ist";
import { inviteUser, revokeInvite, setUserAccess, setUserActive, setUserRole } from "../../_actions/admin";
import { setStaffPassword } from "../../_actions/auth";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Staff and roles", robots: { index: false, follow: false } };

const CLINIC_ROLES = ["owner", "manager", "receptionist", "doctor", "assistant", "marketing", "support", "patient"] as const;
const MATRIX_ROWS: [Action, string][] = [
  ["patients.view", "Open patient records"], ["patients.all", "See every patient (not only own)"], ["patients.edit", "Edit patient details"],
  ["patients.clinical", "Clinical notes and prescriptions"], ["leads.view", "See leads"], ["leads.edit", "Work leads"], ["inbox.use", "Inbox"],
  ["invoices.view", "See invoices"], ["invoices.edit", "Create invoices and record payments"], ["invoices.void", "Void invoices and refunds"],
  ["campaigns.manage", "Campaigns and templates"], ["automations.manage", "Automations"], ["reports.view", "Reports and exports"],
  ["webhooks.manage", "Webhooks"], ["connectors.manage", "Connectors"], ["crm.settings", "Clinic settings"], ["users.manage", "Staff and roles"],
  ["audit.view", "Audit log"],
];

const RoleSelect = ({ v, actor }: { v?: string; actor: Role }) => (
  <select name="role" defaultValue={v || "receptionist"} aria-label="Role">{ASSIGNABLE_ROLES.filter((r) => canAssign(actor, r) && (r !== "patient" || v === "patient")).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
);

function BranchPicker({ br, sel = [] }: { br: { id: number; name: string }[]; sel?: number[] }) {
  return (
    <details className="picker"><summary>{sel.length ? `${sel.length} branch${sel.length > 1 ? "es" : ""}` : "All branches"}</summary>
      <div className="picker-list">{br.map((b) => <label key={b.id} className="check"><input type="checkbox" name="branch" value={b.id} defaultChecked={sel.includes(b.id)} /> {b.name}</label>)}</div>
    </details>
  );
}

export default async function StaffPage() {
  const s = await requireStaff();
  if (!can(s.role, "users.manage")) return <Denied what="staff and roles" />;
  const { settings, user, branches } = schema;
  const [invites, users, br] = await Promise.all([
    db().select().from(settings).where(like(settings.key, "invite:%")),
    db().select({ id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, active: user.active, branchIds: user.branchIds, createdAt: user.createdAt }).from(user).orderBy(asc(user.createdAt)),
    db().select({ id: branches.id, name: branches.name }).from(branches).orderBy(asc(branches.sort)),
  ]);
  const branchName = new Map(br.map((b) => [b.id, b.name]));
  return (
    <>
      <PageHead eyebrow="Admin" title="Staff and roles" sub="One owner (super admin), any number of admins, then staff. You can only change people below your own role. No branch ticked means every branch." />

      <section className="card">
        <h2>Staff</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th scope="col">Person</th><th scope="col">Role</th><th scope="col">Mobile and branches</th><th scope="col">Access</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong><div className="meta">{u.email} · since {formatIstDate(u.createdAt)}</div>
                    <div className="meta">{u.branchIds.length ? u.branchIds.map((id) => branchName.get(id)).filter(Boolean).join(", ") : "All branches"}</div></td>
                  <td>
                    {u.id === s.userId || !canManage(s.role, u.role) ? <span>{ROLE_LABEL[u.role]}{u.id === s.userId ? " (you)" : ""}</span> : (
                      <ActionForm action={setUserRole} success="Role updated." className="inline">
                        <input type="hidden" name="id" value={u.id} /><RoleSelect v={u.role} actor={s.role} /><button className="btn sm">Set</button>
                      </ActionForm>
                    )}
                  </td>
                  <td>
                    {u.id !== s.userId && !canManage(s.role, u.role) ? <span className="meta">{u.phone ?? "No mobile"}</span> : (
                    <ActionForm action={setUserAccess} success="Saved." className="inline">
                      <input type="hidden" name="id" value={u.id} />
                      <label className="sr-only" htmlFor={`ph-${u.id}`}>Mobile</label>
                      <input id={`ph-${u.id}`} name="phone" defaultValue={u.phone ?? ""} placeholder="+91 mobile" inputMode="tel" size={14} />
                      <BranchPicker br={br} sel={u.branchIds} />
                      <button className="btn sm">Save</button>
                    </ActionForm>
                    )}
                  </td>
                  <td>
                    {u.id === s.userId || !canManage(s.role, u.role) ? (u.active ? <Pill tone="success" icon="●">Active</Pill> : <Pill tone="neutral" icon="○">Deactivated</Pill>) : (
                      <div className="stack-sm">
                        <ActionForm action={setUserActive} success={u.active ? "Access removed." : "Access restored."} confirm={u.active ? `Deactivate ${u.name}? They will be signed out now.` : undefined} className="inline">
                          <input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={u.active ? "0" : "1"} />
                          {u.active ? <Pill tone="success" icon="●">Active</Pill> : <Pill tone="neutral" icon="○">Deactivated</Pill>}
                          <button className={`btn sm ${u.active ? "danger" : ""}`}>{u.active ? "Deactivate" : "Reactivate"}</button>
                        </ActionForm>
                        <details><summary className="link">Set a new password</summary>
                          <ActionForm action={setStaffPassword} success="Password set. They are signed out everywhere." reset className="inline">
                            <input type="hidden" name="id" value={u.id} />
                            <label className="sr-only" htmlFor={`pw-${u.id}`}>New password</label>
                            <input id={`pw-${u.id}`} name="password" type="password" minLength={12} autoComplete="new-password" required placeholder="12+ characters" />
                            <button className="btn sm">Set</button>
                          </ActionForm>
                        </details>
                      </div>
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
          <p className="sub">They create their password at /admin/setup with this email.</p>
          <ActionForm action={inviteUser} success="Invite saved. Share the setup link." reset>
            <label className="field"><span>Email</span><input name="email" type="email" required /></label>
            <label className="field"><span>Mobile (optional, for sign in)</span><input name="phone" inputMode="tel" placeholder="98480 12345" /></label>
            <label className="field"><span>Role</span><RoleSelect actor={s.role} /></label>
            <div className="field"><span>Branches</span><BranchPicker br={br} /></div>
            <button className="btn primary">Invite</button>
          </ActionForm>
        </section>
        <section className="card">
          <h2>Pending invites</h2>
          {!invites.length ? <p className="meta">No pending invites.</p> : (
            <ul className="list">
              {invites.map((i) => {
                const email = i.key.slice(7);
                const v = i.value as { role?: (typeof ROLES)[number] };
                return (
                  <li key={i.key}>
                    <span>{email} <span className="meta">as {v?.role ? ROLE_LABEL[v.role] : "?"}</span><div className="meta">Setup link: /admin/setup?invite={encodeURIComponent(email)}</div></span>
                    <ActionForm action={revokeInvite} success="Invite revoked." className="inline"><input type="hidden" name="email" value={email} /><button className="btn sm danger">Revoke</button></ActionForm>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Role matrix</h2>
        <p className="sub">What each clinic role can do. The server checks these on every action, not only the menu.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Staff table">
          <table className="table matrix">
            <thead><tr><th scope="col">Permission</th>{CLINIC_ROLES.map((r) => <th key={r} scope="col">{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody>
              {MATRIX_ROWS.map(([a, label]) => (
                <tr key={a}><th scope="row">{label}</th>{CLINIC_ROLES.map((r) => <td key={r}>{can(r, a) ? <span aria-label="Yes" className="yes">✓</span> : <span aria-label="No" className="no">·</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="meta">Doctors and assistants see only their own patients: a doctor sees patients assigned to them, an assistant sees patients of their branches. Support is read only and every page they open is logged.</p>
      </section>
    </>
  );
}
