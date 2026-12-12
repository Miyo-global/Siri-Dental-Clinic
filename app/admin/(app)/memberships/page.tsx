import Link from "next/link";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate, istDayKey } from "@/lib/admin/ist";
import { rupees } from "@/lib/crm/format";
import { patientScope } from "@/lib/crm/scope";
import { saveMembershipPlan } from "../../_actions/ops";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Memberships", robots: { index: false, follow: false } };

export default async function MembershipsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  if (!can(s.role, "patients.view")) return <Denied what="memberships" />;
  const manage = can(s.role, "crm.settings");
  const today = istDayKey(new Date());
  const [plans, members] = await Promise.all([
    db().select().from(schema.membershipPlans).orderBy(asc(schema.membershipPlans.pricePaise)),
    db().select({ m: schema.memberships, name: schema.patients.name, plan: schema.membershipPlans.name }).from(schema.memberships)
      .innerJoin(schema.patients, eq(schema.patients.id, schema.memberships.patientId)).innerJoin(schema.membershipPlans, eq(schema.membershipPlans.id, schema.memberships.planId))
      .where(and(gte(schema.memberships.endsOn, today), patientScope(s))).orderBy(desc(schema.memberships.startsOn)).limit(500),
  ]);
  const et = manage ? plans.find((p) => p.id === Number(sp.edit)) : undefined;
  return (
    <>
      <PageHead eyebrow="Growth" title="Memberships" sub="Yearly care plans. Add a patient to a plan from their record." />
      <section className="card stack" aria-labelledby="pl-h">
        <h2 id="pl-h">Plans</h2>
        {plans.length === 0 ? <Empty title="No plans yet" /> : (
          <ul className="list">{plans.map((p) => (
            <li key={p.id}><span><strong>{p.name}</strong> <span className="meta">{rupees(p.pricePaise)} for {p.months} months{p.active ? "" : ", hidden"}{p.benefits ? ` · ${p.benefits}` : ""}</span></span>{manage && <Link className="btn sm" href={`/admin/memberships?edit=${p.id}#plan-form`}>Edit</Link>}</li>
          ))}</ul>
        )}
      </section>
      <section className="card stack" aria-labelledby="mb-h">
        <h2 id="mb-h">Active members ({members.length})</h2>
        {members.length === 0 ? <p className="meta">No active members.</p> : (
          <ul className="list">{members.map(({ m, name, plan }) => <li key={m.id}><Link className="strong" href={`/admin/patients/${m.patientId}#mem-h`}>{name}</Link><span className="meta">{plan}, until {formatIstDate(`${m.endsOn}T00:00:00+05:30`)}</span></li>)}</ul>
        )}
      </section>
      {manage && (
        <section className="card stack" aria-labelledby="plan-form">
          <h2 id="plan-form">{et ? `Edit ${et.name}` : "Add a plan"}</h2>
          <ActionForm key={et?.id ?? "new"} action={saveMembershipPlan} success="Plan saved." reset={!et} redirectTo={et ? "/admin/memberships" : undefined} label="Membership plan">
            {et && <input type="hidden" name="id" value={et.id} />}
            <div className="form-grid">
              <label className="field"><span>Name</span><input name="name" required maxLength={80} defaultValue={et?.name} placeholder="Family care plan" /></label>
              <label className="field"><span>Price (₹)</span><input name="price" required inputMode="decimal" defaultValue={et ? (et.pricePaise / 100).toFixed(2) : ""} /></label>
              <label className="field"><span>Months</span><input name="months" type="number" min={1} max={60} required defaultValue={et?.months ?? 12} /></label>
              <label className="field span-2"><span>Benefits</span><textarea name="benefits" rows={2} maxLength={2000} defaultValue={et?.benefits ?? ""} placeholder="2 check-ups and cleanings, 10% off treatment" /></label>
              <label className="check"><input type="checkbox" name="active" defaultChecked={et?.active ?? true} /><span>Available for new members</span></label>
            </div>
            <div><button className="btn primary">Save plan</button></div>
          </ActionForm>
        </section>
      )}
    </>
  );
}
