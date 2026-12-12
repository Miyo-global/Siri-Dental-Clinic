import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { StaffSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatIstDate, istDayKey } from "@/lib/admin/ist";
import { rupees } from "@/lib/crm/format";
import { ageFromDob } from "@/lib/crm/patient-utils";
import { addMonths, dueState, FORM_KINDS, LAB_STATUSES, latestPerTooth, RECALL_REASONS, RECALL_STATUSES } from "@/lib/crm/clinical";
import { addLabOrder, addRecall, setLabStatus, setRecallStatus } from "../../../_actions/clinical";
import { enrollMember } from "../../../_actions/ops";
import { ActionForm } from "../../../_components/ActionForm";
import { Pill } from "../../../_components/ui";
import { DentalChart, type ToothInfo } from "./DentalChart";
import { RxForm } from "./RxForm";

/** Chart, prescriptions, forms, recalls, lab work and membership for one patient. */
export async function ClinicalSections({ s, id, dob, planned, doctors, defaultDoctor }: {
  s: StaffSession; id: number; dob: string | null; planned: number[]; doctors: { id: number; name: string }[]; defaultDoctor: number | null;
}) {
  const clinical = can(s.role, "patients.clinical");
  const canEdit = can(s.role, "patients.edit");
  const today = istDayKey(new Date());
  const [chart, rxs, forms, tpls, recs, labs, mems, plans] = await Promise.all([
    clinical ? db().select().from(schema.toothConditions).where(eq(schema.toothConditions.patientId, id)) : Promise.resolve([]),
    clinical ? db().select({ r: schema.prescriptions, doctor: schema.doctors.name }).from(schema.prescriptions).leftJoin(schema.doctors, eq(schema.doctors.id, schema.prescriptions.doctorId))
      .where(eq(schema.prescriptions.patientId, id)).orderBy(desc(schema.prescriptions.createdAt)).limit(20) : Promise.resolve([]),
    db().select({ id: schema.formResponses.id, title: schema.formResponses.title, kind: schema.formResponses.kind, signedName: schema.formResponses.signedName, createdAt: schema.formResponses.createdAt })
      .from(schema.formResponses).where(eq(schema.formResponses.patientId, id)).orderBy(desc(schema.formResponses.createdAt)),
    canEdit ? db().select({ id: schema.formTemplates.id, title: schema.formTemplates.title, kind: schema.formTemplates.kind }).from(schema.formTemplates).where(eq(schema.formTemplates.active, true)).orderBy(asc(schema.formTemplates.title)) : Promise.resolve([]),
    db().select().from(schema.recalls).where(eq(schema.recalls.patientId, id)).orderBy(desc(schema.recalls.dueOn)),
    clinical ? db().select().from(schema.labOrders).where(eq(schema.labOrders.patientId, id)).orderBy(desc(schema.labOrders.sentOn)) : Promise.resolve([]),
    db().select({ m: schema.memberships, plan: schema.membershipPlans.name }).from(schema.memberships).innerJoin(schema.membershipPlans, eq(schema.membershipPlans.id, schema.memberships.planId))
      .where(eq(schema.memberships.patientId, id)).orderBy(desc(schema.memberships.endsOn)),
    canEdit ? db().select({ id: schema.membershipPlans.id, name: schema.membershipPlans.name, pricePaise: schema.membershipPlans.pricePaise, months: schema.membershipPlans.months })
      .from(schema.membershipPlans).where(eq(schema.membershipPlans.active, true)) : Promise.resolve([]),
  ]);
  const latest = latestPerTooth(chart);
  const state: Record<number, ToothInfo> = {};
  for (const [t, r] of latest) if (r.condition !== "healthy") state[t] = { condition: r.condition, surfaces: r.surfaces, note: r.note, at: r.createdAt.toISOString() };
  const age = ageFromDob(dob);
  const kindLabel = (k: string) => FORM_KINDS.find((x) => x.id === k)?.label ?? k;

  return (
    <>
      {clinical && (
        <section className="card stack" aria-labelledby="chart-h">
          <h2 id="chart-h">Dental chart</h2>
          <DentalChart patientId={id} state={state} planned={planned} editable={clinical} child={age != null && age < 12} />
          {chart.length > 0 && (
            <details><summary>Chart history ({chart.length})</summary>
              <ul className="list">{[...chart].sort((a, b) => +b.createdAt - +a.createdAt).slice(0, 30).map((c) => (
                <li key={c.id}><span>Tooth {c.tooth}: {c.condition}{c.surfaces ? ` (${c.surfaces})` : ""}{c.note ? `, ${c.note}` : ""}</span><span className="meta">{formatIstDate(c.createdAt)}</span></li>
              ))}</ul>
            </details>
          )}
        </section>
      )}

      {clinical && (
        <section className="card stack" aria-labelledby="rx-h">
          <h2 id="rx-h">Prescriptions</h2>
          {rxs.length === 0 ? <p className="meta">No prescriptions yet.</p> : (
            <ul className="list">{rxs.map(({ r, doctor }) => (
              <li key={r.id}>
                <span><strong>{formatIstDate(r.createdAt)}</strong> <span className="meta">{doctor ?? "Doctor not set"} · {r.items.map((i) => i.drug).join(", ")}</span></span>
                <Link className="btn sm" href={`/admin/patients/${id}/prescriptions/${r.id}`}>Print</Link>
              </li>
            ))}</ul>
          )}
          <RxForm patientId={id} doctors={doctors} defaultDoctor={defaultDoctor} />
        </section>
      )}

      <section className="card stack" aria-labelledby="forms-h">
        <h2 id="forms-h">Consent and intake forms</h2>
        {forms.length === 0 ? <p className="meta">Nothing signed yet.</p> : (
          <ul className="list">{forms.map((f) => (
            <li key={f.id}><span><Link className="strong" href={`/admin/patients/${id}/forms/${f.id}`}>{f.title}</Link> <span className="meta">{kindLabel(f.kind)} · signed by {f.signedName}</span></span><span className="meta">{formatIstDate(f.createdAt)}</span></li>
          ))}</ul>
        )}
        {canEdit && (tpls.length ? (
          <div className="row">{tpls.map((t) => <Link key={t.id} className="btn sm" href={`/admin/patients/${id}/forms/new?template=${t.id}`}>Sign: {t.title}</Link>)}</div>
        ) : <p className="meta">No form templates yet.{can(s.role, "crm.settings") && <> <Link href="/admin/forms">Add one</Link>.</>}</p>)}
      </section>

      <section className="card stack" aria-labelledby="recall-h">
        <h2 id="recall-h">Recalls</h2>
        {recs.length === 0 ? <p className="meta">No recalls set.</p> : (
          <ul className="list">{recs.map((r) => {
            const st = r.status === "due" ? dueState(r.dueOn, today) : null;
            return (
              <li key={r.id}>
                <span><strong>{formatIstDate(`${r.dueOn}T00:00:00+05:30`)}</strong> <span className="meta">{r.reason}{r.note ? ` · ${r.note}` : ""}</span>{st === "overdue" && <> <Pill tone="error" icon="!">Overdue</Pill></>}</span>
                {canEdit ? (
                  <ActionForm action={setRecallStatus} className="inline" success="Recall updated.">
                    <input type="hidden" name="id" value={r.id} />
                    <label className="sr-only" htmlFor={`rc-${r.id}`}>Status of recall due {r.dueOn}</label>
                    <select id={`rc-${r.id}`} name="status" defaultValue={r.status} className="sm">{RECALL_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                    <button className="btn sm">Save</button>
                  </ActionForm>
                ) : <span className="meta">{RECALL_STATUSES.find((x) => x.id === r.status)?.label}</span>}
              </li>
            );
          })}</ul>
        )}
        {canEdit && (
          <ActionForm action={addRecall} success="Recall added." reset className="row-form" label="Add recall">
            <input type="hidden" name="patientId" value={id} />
            <label className="field"><span>Due on</span><input type="date" name="dueOn" required defaultValue={addMonths(today, 6)} min={today} /></label>
            <label className="field"><span>Reason</span><select name="reason">{RECALL_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
            <label className="field grow"><span>Note (optional)</span><input name="note" maxLength={500} /></label>
            <button className="btn primary">Add recall</button>
          </ActionForm>
        )}
      </section>

      {clinical && (
        <section className="card stack" aria-labelledby="lab-h">
          <h2 id="lab-h">Lab work</h2>
          {labs.length === 0 ? <p className="meta">No lab orders.</p> : (
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Lab orders">
              <table className="table">
                <thead><tr><th scope="col">Work</th><th scope="col">Lab</th><th scope="col">Sent</th><th scope="col">Due</th><th scope="col" className="num">Cost</th><th scope="col">Status</th></tr></thead>
                <tbody>{labs.map((l) => (
                  <tr key={l.id}>
                    <td>{l.work}{l.teeth ? <div className="meta">Teeth {l.teeth}{l.shade ? `, shade ${l.shade}` : ""}</div> : null}</td>
                    <td>{l.lab}</td>
                    <td>{formatIstDate(`${l.sentOn}T00:00:00+05:30`)}</td>
                    <td>{l.dueOn ? <>{formatIstDate(`${l.dueOn}T00:00:00+05:30`)}{["sent", "redo"].includes(l.status) && l.dueOn < today ? <> <Pill tone="error" icon="!">Late</Pill></> : null}</> : ""}</td>
                    <td className="num">{rupees(l.costPaise)}</td>
                    <td>
                      <ActionForm action={setLabStatus} className="inline" success="Lab order updated.">
                        <input type="hidden" name="id" value={l.id} />
                        <label className="sr-only" htmlFor={`lb-${l.id}`}>Status of {l.work}</label>
                        <select id={`lb-${l.id}`} name="status" defaultValue={l.status} className="sm">{LAB_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                        <button className="btn sm">Save</button>
                      </ActionForm>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <ActionForm action={addLabOrder} success="Lab order added." reset label="Add lab order">
            <input type="hidden" name="patientId" value={id} />
            <div className="form-grid">
              <label className="field"><span>Work</span><input name="work" required maxLength={200} placeholder="PFM crown" /></label>
              <label className="field"><span>Lab</span><input name="lab" required maxLength={120} /></label>
              <label className="field"><span>Teeth (FDI)</span><input name="teeth" maxLength={60} inputMode="numeric" /></label>
              <label className="field"><span>Shade</span><input name="shade" maxLength={20} placeholder="A2" /></label>
              <label className="field"><span>Sent on</span><input type="date" name="sentOn" required defaultValue={today} /></label>
              <label className="field"><span>Due on</span><input type="date" name="dueOn" /></label>
              <label className="field"><span>Lab cost (₹)</span><input name="cost" inputMode="decimal" placeholder="0.00" /></label>
              <label className="field"><span>Note</span><input name="note" maxLength={500} /></label>
            </div>
            <div><button className="btn primary">Add lab order</button></div>
          </ActionForm>
        </section>
      )}

      <section className="card stack" aria-labelledby="mem-h">
        <h2 id="mem-h">Membership</h2>
        {mems.length === 0 ? <p className="meta">Not a member.</p> : (
          <ul className="list">{mems.map(({ m, plan }) => (
            <li key={m.id}><span><strong>{plan}</strong> <span className="meta">{formatIstDate(`${m.startsOn}T00:00:00+05:30`)} to {formatIstDate(`${m.endsOn}T00:00:00+05:30`)}</span></span>
              {m.endsOn >= today ? <Pill tone="success" icon="✓">Active</Pill> : <Pill tone="neutral" icon="○">Ended</Pill>}</li>
          ))}</ul>
        )}
        {canEdit && plans.length > 0 && (
          <ActionForm action={enrollMember} success="Membership added." className="row-form" label="Add membership">
            <input type="hidden" name="patientId" value={id} />
            <label className="field grow"><span>Plan</span><select name="planId">{plans.map((p) => <option key={p.id} value={p.id}>{p.name}, {rupees(p.pricePaise)} for {p.months} months</option>)}</select></label>
            <label className="field"><span>Starts on</span><input type="date" name="startsOn" required defaultValue={today} /></label>
            <button className="btn primary">Add membership</button>
          </ActionForm>
        )}
      </section>
    </>
  );
}
