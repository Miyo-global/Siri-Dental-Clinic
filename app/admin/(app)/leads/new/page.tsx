import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { LEAD_SOURCES } from "@/lib/crm/format";
import { createLead } from "../../../_actions/leads";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead } from "../../../_components/ui";

export const metadata = { title: "Add lead", robots: { index: false, follow: false } };

export default async function NewLeadPage() {
  const s = await requireStaff();
  if (!can(s.role, "leads.edit")) return <Denied what="adding leads" />;
  const staff = (await db().select({ id: schema.user.id, name: schema.user.name, role: schema.user.role }).from(schema.user).where(eq(schema.user.active, true)).orderBy(schema.user.name))
    .filter((u) => can(u.role, "leads.edit"));
  return (
    <>
      <PageHead eyebrow="Leads" title="Add lead" sub="For walk-ins, phone calls and referrals. If this phone already has an open lead, it is added to that lead." actions={<Link className="btn ghost" href="/admin/leads">Back to leads</Link>} />
      <ActionForm action={createLead} success="Lead saved." redirectTo="/admin/leads" className="card">
        <div className="form-grid">
          <label className="field"><span>Name</span><input name="name" required maxLength={120} autoComplete="off" /></label>
          <label className="field"><span>Phone</span><input name="phone" type="tel" inputMode="tel" placeholder="98480 12345" /></label>
          <label className="field"><span>Email</span><input name="email" type="email" /></label>
          <label className="field"><span>Source</span>
            <select name="source" defaultValue="walk_in">{LEAD_SOURCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          </label>
          <label className="field"><span>Service of interest</span><input name="service" maxLength={200} placeholder="Implants, braces, cleaning" /></label>
          <label className="field"><span>Assign to</span>
            <select name="assignedTo" defaultValue={s.userId}><option value="">Nobody yet</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          </label>
          <label className="field span-2"><span>Notes</span><textarea name="message" rows={4} maxLength={2000} placeholder="What they asked about, who referred them" /></label>
        </div>
        <p className="hint">A phone number or an email is needed.</p>
        <div className="row"><button className="btn primary">Save lead</button></div>
      </ActionForm>
    </>
  );
}
