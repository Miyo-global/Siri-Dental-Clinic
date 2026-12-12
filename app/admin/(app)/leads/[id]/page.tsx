import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { formatIst, utcToIstLocal } from "@/lib/admin/ist";
import { LEAD_SOURCES, LEAD_STAGES, responseTime, sourceLabel, stageLabel } from "@/lib/crm/format";
import type { Utm } from "@/lib/db/schema";
import { addLeadNote, assignLead, mergeLeads, convertLead, setStage, updateLead, updateLeadPlan } from "../../../_actions/leads";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../../_components/ui";
import css from "../leads.module.css";

export const metadata = { title: "Lead", robots: { index: false, follow: false } };

const { leads, messages, patients, user } = schema;
const UTM_LABELS: [keyof Utm, string][] = [
  ["source", "UTM source"], ["medium", "UTM medium"], ["campaign", "Campaign"], ["term", "Term"], ["content", "Content"],
  ["gclid", "Google click id"], ["fbclid", "Facebook click id"], ["landing", "Landing page"], ["referrer", "Referrer"],
];

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "leads.view")) return <Denied what="leads" />;
  const leadId = pgId((await params).id);
  if (!Number.isInteger(leadId) || leadId <= 0) notFound();
  const [[l], thread, staffAll] = await Promise.all([
    db().select({ lead: leads, patientCode: patients.code }).from(leads).leftJoin(patients, eq(patients.id, leads.patientId)).where(eq(leads.id, leadId)),
    db().select({ m: messages, author: user.name }).from(messages).leftJoin(user, eq(user.id, messages.authorUserId)).where(eq(messages.leadId, leadId)).orderBy(asc(messages.createdAt)).limit(300),
    db().select({ id: user.id, name: user.name, role: user.role }).from(user).where(eq(user.active, true)).orderBy(user.name),
  ]);
  const branchList = await db().select({ id: schema.branches.id, name: schema.branches.name }).from(schema.branches).orderBy(asc(schema.branches.sort));
  if (!l) notFound();
  const lead = l.lead;
  const edit = can(s.role, "leads.edit");
  const staff = staffAll.filter((u) => can(u.role, "leads.edit"));
  const tone = LEAD_STAGES.find((x) => x.id === lead.stage)?.tone ?? "neutral";
  const utm = UTM_LABELS.filter(([k]) => lead.utm[k]);

  return (
    <>
      <PageHead eyebrow="Lead" title={lead.name}
        sub={<><Pill tone={tone} icon="•">{stageLabel(lead.stage)}</Pill> {sourceLabel(lead.source)} · added {formatIst(lead.createdAt)}{lead.touches > 1 ? ` · ${lead.touches} touches` : ""}</>}
        actions={<>
          {lead.patientId
            ? <Link className="btn" href={`/admin/patients/${lead.patientId}`}>Open patient {l.patientCode}</Link>
            : edit && (
              <ActionForm action={convertLead} success="Converted. The patient record is linked above." className="inline" confirm="Create a patient record from this lead? If a patient already has this phone, the lead is linked to them.">
                <input type="hidden" name="id" value={lead.id} />
                <button className="btn primary">Convert to patient</button>
              </ActionForm>
            )}
          {can(s.role, "appointments.edit") && <Link className="btn" href={`/admin/appointments/new?lead=${lead.id}`}>Book appointment</Link>}
          <Link className="btn ghost" href={`/admin/inbox?lead=${lead.id}`}>Open in inbox</Link>
        </>} />

      <div className="grid-2">
        <section className="card stack" aria-labelledby="contact-h">
          <h2 id="contact-h">Contact and details</h2>
          <ActionForm action={updateLead} success="Lead updated.">
            <input type="hidden" name="id" value={lead.id} />
            <fieldset className="bare form-grid" disabled={!edit}>
              <label className="field"><span>Name</span><input name="name" required maxLength={120} defaultValue={lead.name} /></label>
              <label className="field"><span>Phone</span><input name="phone" type="tel" defaultValue={lead.phone ?? ""} /></label>
              <label className="field"><span>Email</span><input name="email" type="email" defaultValue={lead.email ?? ""} /></label>
              <label className="field"><span>Source</span>
                <select name="source" defaultValue={lead.source}>{LEAD_SOURCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
              </label>
              <label className="field"><span>Service of interest</span><input name="service" maxLength={200} defaultValue={lead.service ?? ""} /></label>
              <label className="field"><span>Estimated value (₹)</span><input name="value" inputMode="decimal" defaultValue={lead.valuePaise ? String(lead.valuePaise / 100) : ""} placeholder="25000" /></label>
            </fieldset>
            {edit && <div className="row"><button className="btn primary">Save details</button></div>}
          </ActionForm>
        </section>

        <div className="stack">
          <section className="card stack" aria-labelledby="stage-h">
            <h2 id="stage-h">Stage and owner</h2>
            {edit ? (
              <>
                <ActionForm action={setStage} success="Stage updated.">
                  <input type="hidden" name="id" value={lead.id} />
                  <div className="form-grid">
                    <label className="field"><span>Stage</span>
                      <select name="stage" defaultValue={lead.stage}>{LEAD_STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                    </label>
                    <label className="field"><span>Lost reason (when lost)</span><input name="lostReason" maxLength={300} defaultValue={lead.lostReason ?? ""} placeholder="Price, distance, chose another clinic" /></label>
                  </div>
                  <div className="row"><button className="btn">Update stage</button></div>
                </ActionForm>
                <ActionForm action={assignLead} success="Owner updated.">
                  <input type="hidden" name="id" value={lead.id} />
                  <div className="row">
                    <label className="field"><span>Assigned to</span>
                      <select name="userId" defaultValue={lead.assignedTo ?? ""}><option value="">Nobody</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                    </label>
                    <button className="btn">Assign</button>
                  </div>
                </ActionForm>
              </>
            ) : (
              <p>{stageLabel(lead.stage)}{lead.lostReason ? `: ${lead.lostReason}` : ""}</p>
            )}
          </section>

          <section className="card stack" aria-labelledby="plan-h">
            <h2 id="plan-h">Follow-up and consent</h2>
            <ActionForm action={updateLeadPlan} success="Saved.">
              <input type="hidden" name="id" value={lead.id} />
              <fieldset className="bare form-grid" disabled={!edit}>
                <label className="field"><span>Branch</span>
                  <select name="branchId" defaultValue={lead.branchId ?? ""}><option value="">Not set</option>{branchList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                </label>
                <label className="field"><span>Campaign</span><input name="campaign" maxLength={120} defaultValue={lead.campaign ?? lead.utm.campaign ?? ""} placeholder="Dental camp, Diwali offer" /></label>
                <label className="field span-2"><span>Next follow-up (IST)</span><input name="nextFollowUp" type="datetime-local" defaultValue={lead.nextFollowUpAt ? utcToIstLocal(lead.nextFollowUpAt).slice(0, 16) : ""} /></label>
                <fieldset className="field span-2 checklist"><legend>Consent to contact</legend>
                  <label className="check"><input type="checkbox" name="cWhatsapp" defaultChecked={!!lead.consent?.whatsapp} /> WhatsApp</label>
                  <label className="check"><input type="checkbox" name="cSms" defaultChecked={!!lead.consent?.sms} /> SMS</label>
                  <label className="check"><input type="checkbox" name="cEmail" defaultChecked={!!lead.consent?.email} /> Email</label>
                  <label className="check"><input type="checkbox" name="cMarketing" defaultChecked={!!lead.consent?.marketing} /> Offers and campaigns</label>
                  {lead.consent?.updatedAt && <span className="meta">Last changed {formatIst(new Date(lead.consent.updatedAt))} by {lead.consent.by}</span>}
                </fieldset>
              </fieldset>
              {edit && <div className="row"><button className="btn">Save follow-up</button></div>}
            </ActionForm>
          </section>

          <section className="card stack" aria-labelledby="src-h">
            <h2 id="src-h">Where they came from</h2>
            <dl className={css.dl}>
              <dt>Source</dt><dd>{sourceLabel(lead.source)}</dd>
              {utm.map(([k, label]) => <Fragment key={k}><dt>{label}</dt><dd>{lead.utm[k]}</dd></Fragment>)}
              <dt>Last contact</dt><dd>{formatIst(lead.lastContactAt) || "None"}</dd>
              <dt>First reply</dt><dd>{lead.firstResponseAt ? `${formatIst(lead.firstResponseAt)} (${responseTime(lead.createdAt, lead.firstResponseAt)})` : "Not yet"}</dd>
            </dl>
            {utm.length === 0 && <p className="meta">No campaign tags were captured for this lead.</p>}
          </section>
        </div>
      </div>

      <section className="card stack" aria-labelledby="thread-h">
        <h2 id="thread-h">Messages and notes</h2>
        {thread.length === 0 ? <p className="meta">Nothing yet.</p> : (
          <div className="thread">
            {thread.map(({ m, author }) => (
              <div key={m.id} className={`bubble${m.direction === "out" ? " out" : ""}`}>
                {m.body}
                <div className="meta">{m.channel === "note" ? "Note" : m.channel} · {m.direction === "in" ? "received" : m.status} · {formatIst(m.createdAt)}{author ? ` · ${author}` : ""}</div>
              </div>
            ))}
          </div>
        )}
        {edit && (
          <ActionForm action={addLeadNote} success="Note added." reset>
            <input type="hidden" name="id" value={lead.id} />
            <label className="field"><span>Add a note</span><textarea name="body" rows={3} maxLength={4000} required /></label>
            <div className="row"><button className="btn">Add note</button></div>
          </ActionForm>
        )}
      </section>
      {edit && (
        <section className="card stack" aria-labelledby="merge-h">
          <h2 id="merge-h">Merge a duplicate</h2>
          <p className="meta">Moves this lead&apos;s messages, tasks and visits into the lead you keep and marks this one lost as a duplicate. This lead is number {lead.id}.</p>
          <ActionForm action={mergeLeads} success="Leads merged." redirectTo="/admin/leads/{id}" confirm="Merge this lead into the one you entered?" label="Merge duplicate lead">
            <input type="hidden" name="id" value={lead.id} />
            <label className="field"><span>Number of the lead to keep</span><input name="intoId" inputMode="numeric" required maxLength={10} /></label>
            <div><button className="btn danger">Merge into that lead</button></div>
          </ActionForm>
        </section>
      )}
    </>
  );
}
