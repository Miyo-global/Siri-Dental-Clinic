import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { formatIst, formatIstDate } from "@/lib/admin/ist";
import { initials, rupees, sourceLabel, stageLabel } from "@/lib/crm/format";
import {
  ageFromDob, FDI_LOWER, FDI_UPPER, GENDERS, NOTE_KINDS, OPEN_PLAN, openPlanTotal, parseTeeth, PLAN_STATUSES,
  planStatusLabel, RESTRICTED_NOTE_KINDS, waLink,
} from "@/lib/crm/patient-utils";
import { appointmentScope, canSeePatient } from "@/lib/crm/scope";
import { apptStatus, istParts, time12 } from "@/lib/crm/appointments";
import { audit } from "@/lib/audit";
import { addNote, deletePatientFile, deletePlanItem, mergePatient, setPlanItemStatus, updatePatientExtras } from "../../../_actions/patients";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../../_components/ui";
import { PlanItemForm } from "./PlanItemForm";
import { FileUploader } from "./FileUploader";
import { ClinicalSections } from "./Clinical";
import { acceptPlan, setPlanPhase } from "../../../_actions/clinical";
import { phaseTotals } from "@/lib/crm/clinical";
import { r2Configured } from "@/lib/r2";
import { fileKindLabel, fileSize, isImageMime } from "@/lib/crm/patient-files";
import css from "../patients.module.css";

export const metadata = { title: "Patient", robots: { index: false, follow: false } };

const INVOICE_STATUS: Record<string, { label: string; tone: "success" | "warning" | "error" | "info" | "neutral" }> = {
  draft: { label: "Draft", tone: "neutral" }, issued: { label: "Issued", tone: "info" },
  partially_paid: { label: "Partly paid", tone: "warning" }, paid: { label: "Paid", tone: "success" }, void: { label: "Void", tone: "neutral" },
};
const noteLabel = (k: string) => NOTE_KINDS.find((n) => n.id === k)?.label ?? k;

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "patients.view")) return <Denied what="patient records" />;
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  if (!(await canSeePatient(s, id))) notFound(); // also hides whether a record outside your scope exists
  await audit(s, "patient.view", "patient", id);
  const { patients, doctors, planItems, patientNotes, invoices, messages, leads, treatments, user } = schema;

  const [p] = await db().select({ p: patients, doctor: doctors.name }).from(patients).leftJoin(doctors, eq(doctors.id, patients.doctorId)).where(eq(patients.id, id));
  if (!p) notFound();
  const pt = p.p;
  const clinical = can(s.role, "patients.clinical");
  const canInvoices = can(s.role, "invoices.view");

  const [brs, guardian, wards, mergedTo] = await Promise.all([
    db().select({ id: schema.branches.id, name: schema.branches.name }).from(schema.branches).orderBy(asc(schema.branches.name)),
    pt.guardianId ? db().select({ id: patients.id, name: patients.name, code: patients.code }).from(patients).where(eq(patients.id, pt.guardianId)) : Promise.resolve([]),
    db().select({ id: patients.id, name: patients.name, code: patients.code }).from(patients).where(eq(patients.guardianId, id)),
    pt.mergedInto ? db().select({ id: patients.id, code: patients.code }).from(patients).where(eq(patients.id, pt.mergedInto)) : Promise.resolve([]),
  ]);
  const branchName = brs.find((b) => b.id === pt.branchId)?.name;
  const c = pt.consent ?? {};
  const canEdit = can(s.role, "patients.edit");
  const seeVisits = can(s.role, "appointments.view");
  const files = clinical ? await db().select({ f: schema.patientFiles, by: user.name }).from(schema.patientFiles).leftJoin(user, eq(user.id, schema.patientFiles.uploadedBy))
    .where(eq(schema.patientFiles.patientId, id)).orderBy(desc(schema.patientFiles.createdAt)) : null;
  const [plan, notes, invs, msgs, lds, cat, docs, visits] = await Promise.all([
    db().select({ i: planItems, doctor: doctors.name }).from(planItems).leftJoin(doctors, eq(doctors.id, planItems.doctorId))
      .where(eq(planItems.patientId, id)).orderBy(asc(planItems.createdAt)),
    db().select({ n: patientNotes, author: user.name }).from(patientNotes).leftJoin(user, eq(user.id, patientNotes.authorUserId))
      .where(eq(patientNotes.patientId, id)).orderBy(desc(patientNotes.createdAt)).limit(100),
    canInvoices
      ? db().select({ id: invoices.id, number: invoices.number, issueDate: invoices.issueDate, status: invoices.status, totalPaise: invoices.totalPaise, paidPaise: invoices.paidPaise, createdAt: invoices.createdAt })
        .from(invoices).where(eq(invoices.patientId, id)).orderBy(desc(invoices.createdAt)).limit(50)
      : Promise.resolve([]),
    db().select().from(messages).where(eq(messages.patientId, id)).orderBy(desc(messages.createdAt)).limit(10),
    db().select({ id: leads.id, name: leads.name, source: leads.source, stage: leads.stage, createdAt: leads.createdAt }).from(leads).where(eq(leads.patientId, id)).orderBy(desc(leads.createdAt)),
    clinical ? db().select({ id: treatments.id, name: treatments.name, category: treatments.category, pricePaise: treatments.pricePaise })
      .from(treatments).where(eq(treatments.active, true)).orderBy(asc(treatments.sort), asc(treatments.name)) : Promise.resolve([]),
    clinical ? db().select({ id: doctors.id, name: doctors.name }).from(doctors)
      .where(pt.doctorId ? or(eq(doctors.active, true), eq(doctors.id, pt.doctorId)) : eq(doctors.active, true)).orderBy(asc(doctors.name)) : Promise.resolve([]),
    seeVisits
      ? db().select({ id: schema.appointments.id, startsAt: schema.appointments.startsAt, status: schema.appointments.status, kind: schema.appointments.kind, doctor: doctors.name, branch: schema.branches.name, reason: schema.appointments.reason })
        .from(schema.appointments).innerJoin(schema.branches, eq(schema.branches.id, schema.appointments.branchId)).leftJoin(doctors, eq(doctors.id, schema.appointments.doctorId))
        .where(and(eq(schema.appointments.patientId, id), appointmentScope(s))).orderBy(desc(schema.appointments.startsAt)).limit(30)
      : Promise.resolve([]),
  ]);

  const age = ageFromDob(pt.dob);
  const gender = GENDERS.find((g) => g.id === pt.gender)?.label;
  const openTotal = openPlanTotal(plan.map((r) => r.i));
  const balance = invs.filter((i) => i.status === "issued" || i.status === "partially_paid").reduce((a, i) => a + i.totalPaise - i.paidPaise, 0);
  const hidden = (kind: string) => !clinical && RESTRICTED_NOTE_KINDS.includes(kind);
  // Non-clinicians get no trace of restricted notes (no kind, teeth, time or author), only a count.
  const shownNotes = notes.filter(({ n }) => !hidden(n.kind));
  const restrictedCount = notes.length - shownNotes.length;

  const planned = [...new Set(plan.filter(({ i }) => (OPEN_PLAN as readonly string[]).includes(i.status)).flatMap(({ i }) => parseTeeth(i.tooth)))];
  const phases = phaseTotals(plan.map((r) => r.i));
  const proposed = plan.some(({ i }) => i.status === "proposed");

  type Ev = { at: Date; kind: string; text: string };
  const timeline: Ev[] = [
    ...shownNotes.map(({ n }) => ({ at: n.createdAt, kind: noteLabel(n.kind), text: `${n.body.slice(0, 140)}${n.body.length > 140 ? "…" : ""}` })),
    ...plan.map(({ i }) => ({ at: i.updatedAt, kind: "Treatment plan", text: `${i.title}${i.tooth ? ` (tooth ${i.tooth})` : ""}: ${planStatusLabel(i.status)}` })),
    ...invs.map((i) => ({ at: i.createdAt, kind: "Invoice", text: `${i.number}, ${rupees(i.totalPaise)}, ${INVOICE_STATUS[i.status]?.label ?? i.status}` })),
    ...visits.map((v) => ({ at: v.startsAt, kind: v.kind === "walk_in" ? "Walk-in" : "Visit", text: `${v.branch}${v.doctor ? `, ${v.doctor}` : ""}: ${apptStatus(v.status).label}` })),
    ...msgs.map((m) => ({ at: m.createdAt, kind: `${m.direction === "in" ? "Message from patient" : "Message sent"} (${m.channel})`, text: m.body.slice(0, 140) })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 20);

  return (
    <>
      <PageHead eyebrow={`Patients / ${pt.code}`} title={pt.name} actions={
        <>
          {can(s.role, "patients.edit") && <Link className="btn" href={`/admin/patients/${id}/edit`}>Edit</Link>}
          {can(s.role, "invoices.edit") && <Link className="btn" href={`/admin/invoices/new?patient=${id}`}>New invoice</Link>}
          {can(s.role, "inbox.use") && <Link className="btn" href={`/admin/inbox?patient=${id}`}>Message</Link>}
          {can(s.role, "appointments.edit") && !pt.mergedInto && <Link className="btn primary" href={`/admin/appointments/new?patient=${id}`}>Schedule visit</Link>}
        </>
      } />

      {mergedTo[0] && <p className="card notice" role="status">This record was merged into <Link href={`/admin/patients/${mergedTo[0].id}`}>{mergedTo[0].code}</Link>. New activity belongs there.</p>}
      <nav className="jump" aria-label="Sections of this record">
        {[["visits-h", "Visits"], ["plan-h", "Plan"], ["chart-h", "Chart"], ["rx-h", "Prescriptions"], ["forms-h", "Forms"], ["recall-h", "Recalls"], ["notes-h", "Notes"], ["inv-h", "Invoices"], ["img-h", "X-rays and photos"], ["msg-h", "Messages"], ["tl-h", "Timeline"]].map(([h, l]) => <a key={h} href={`#${h}`}>{l}</a>)}
      </nav>
      <section className="card stack" aria-label="Patient profile">
        <div className={css.head}>
          <span className={`avatar ${css.big}`} aria-hidden>{initials(pt.name)}</span>
          <div className="stack grow">
            <ul className={css.facts}>
              <li>{pt.code}</li>
              {age != null && <li>{age} years</li>}
              {gender && <li>{gender}</li>}
              {pt.phone && <li><a href={`tel:${pt.phone}`}>{pt.phone}</a></li>}
              {pt.phone && <li><a href={waLink(pt.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>}
              {pt.email && <li><a href={`mailto:${pt.email}`}>{pt.email}</a></li>}
              <li>Doctor: {p.doctor ?? "not assigned"}</li>
              <li>Branch: {branchName ?? "not set"}</li>
              {pt.insurer && <li>Insurance: {pt.insurer}{pt.insurancePolicy ? `, ${pt.insurancePolicy}` : ""}</li>}
              {guardian[0] && <li>Guardian: <Link href={`/admin/patients/${guardian[0].id}`}>{guardian[0].name}</Link></li>}
              {wards.length > 0 && <li>Guardian of: {wards.map((w, k) => <span key={w.id}>{k ? ", " : ""}<Link href={`/admin/patients/${w.id}`}>{w.name}</Link></span>)}</li>}
              {pt.source && <li>Source: {sourceLabel(pt.source)}{pt.referredBy ? `, referred by ${pt.referredBy}` : ""}</li>}
            </ul>
            <div className="alert-row">
              {pt.status === "inactive" && <Pill tone="neutral" icon="○">Inactive</Pill>}
              {pt.allergies && <Pill tone="error" icon="!">Allergies: {pt.allergies}</Pill>}
              {pt.medicalNotes && <Pill tone="warning" icon="!">Medical: {pt.medicalNotes}</Pill>}
              {pt.whatsappConsent ? <Pill tone="success" icon="✓">WhatsApp consent</Pill> : <Pill tone="neutral" icon="○">No WhatsApp consent</Pill>}
              {pt.tags.map((t) => <span key={t} className="chip">{t}</span>)}
            </div>
            {pt.address && <p className="meta">{pt.address}</p>}
          </div>
          <dl className="totals">
            <dt>Open plan</dt><dd>{rupees(openTotal)}</dd>
            {canInvoices && <><dt>Balance due</dt><dd className={balance > 0 ? "grand" : undefined}>{rupees(balance)}</dd></>}
          </dl>
        </div>
      </section>

      <div className={css.layout}>
        <div className="stack">
          {seeVisits && (() => {
            const now = new Date().getTime();
            const upcoming = visits.filter((v) => v.startsAt.getTime() >= now - 36e5 && ["requested", "booked", "arrived", "in_chair"].includes(v.status)).reverse();
            const past = visits.filter((v) => !upcoming.includes(v)).slice(0, 6);
            const row = (v: (typeof visits)[number]) => {
              const st = apptStatus(v.status), { day, time } = istParts(v.startsAt);
              return <li key={v.id}><span><Link href={`/admin/appointments/${v.id}`} className="strong">{formatIstDate(v.startsAt)}, {time12(time)}</Link> <span className="meta">{v.branch}{v.doctor ? ` · ${v.doctor}` : ""}{v.reason ? ` · ${v.reason}` : ""}</span></span><Pill tone={st.tone} icon={st.icon}>{st.label}</Pill><span className="sr-only">{day}</span></li>;
            };
            return (
              <section className="card stack" aria-labelledby="visits-h">
                <div className="row between"><h2 id="visits-h">Visits</h2>{can(s.role, "appointments.edit") && !pt.mergedInto && <Link className="btn sm" href={`/admin/appointments/new?patient=${id}`}>Book</Link>}</div>
                {upcoming.length ? <ul className="list" aria-label="Upcoming">{upcoming.map(row)}</ul> : <p className="meta">No upcoming visit.</p>}
                {past.length > 0 && <><h3 className="eyebrow">Earlier</h3><ul className="list">{past.map(row)}</ul></>}
              </section>
            );
          })()}
          <section className="card stack" aria-labelledby="plan-h">
            <div className="row between"><h2 id="plan-h">Treatment plan</h2><span className="row"><span className="meta">Open items: <strong className="num">{rupees(openTotal)}</strong></span>{plan.length > 0 && <Link className="btn sm" href={`/admin/patients/${id}/estimate`}>Estimate</Link>}</span></div>
            {plan.length === 0 ? <p className="meta">No plan items yet.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">Treatment</th><th scope="col" className="num">Phase</th><th scope="col">Tooth</th><th scope="col">Status</th><th scope="col" className="num">Price</th>{clinical && <th scope="col"><span className="sr-only">Remove</span></th>}</tr></thead>
                  <tbody>
                    {plan.map(({ i, doctor }) => {
                      const st = PLAN_STATUSES.find((x) => x.id === i.status);
                      return (
                        <tr key={i.id}>
                          <td>{i.title}<div className="meta">{doctor ?? "Doctor not assigned"}</div></td>
                          <td className="num">{clinical ? (
                            <ActionForm action={setPlanPhase} className="inline" success="Phase updated.">
                              <input type="hidden" name="id" value={i.id} />
                              <label className="sr-only" htmlFor={`ph-${i.id}`}>Phase of {i.title}</label>
                              <select id={`ph-${i.id}`} name="phase" defaultValue={i.phase} className="sm">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                              <button className="btn sm">Set</button>
                            </ActionForm>
                          ) : i.phase}</td>
                          <td className="num">{i.tooth ?? ""}</td>
                          <td>{clinical ? (
                            <ActionForm action={setPlanItemStatus} className="inline" success="Status updated.">
                              <input type="hidden" name="id" value={i.id} />
                              <label className="sr-only" htmlFor={`st-${i.id}`}>Status of {i.title}</label>
                              <select id={`st-${i.id}`} name="status" defaultValue={i.status} className="sm">{PLAN_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                              <button className="btn sm">Save</button>
                            </ActionForm>
                          ) : <Pill tone={st?.tone ?? "neutral"} icon="•">{st?.label ?? i.status}</Pill>}</td>
                          <td className="num">{rupees(i.pricePaise)}</td>
                          {clinical && <td>
                            <ActionForm action={deletePlanItem} className="inline" success="Removed from the plan." confirm={`Remove "${i.title}" from the plan?`}>
                              <input type="hidden" name="id" value={i.id} />
                              <button className="btn sm ghost danger" aria-label={`Remove ${i.title}`}>Remove</button>
                            </ActionForm>
                          </td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {phases.length > 1 && <p className={css.phase}>{phases.map((p) => `Phase ${p.phase}: ${rupees(p.paise)}`).join(" · ")}</p>}
            {canEdit && proposed && (
              <ActionForm action={acceptPlan} success="Plan accepted." confirm="Mark every proposed item as accepted by the patient?" label="Accept plan">
                <input type="hidden" name="patientId" value={id} />
                <button className="btn">Patient accepted the plan</button>
              </ActionForm>
            )}
            {clinical && <PlanItemForm patientId={id} treatments={cat} doctors={docs} defaultDoctor={pt.doctorId} />}
          </section>

          <ClinicalSections s={s} id={id} dob={pt.dob} planned={planned} doctors={docs} defaultDoctor={pt.doctorId} />

          <section className="card stack" aria-labelledby="notes-h">
            <h2 id="notes-h">Clinical notes</h2>
            {clinical && (
              <ActionForm action={addNote} success="Note saved." reset label="Add a note">
                <input type="hidden" name="patientId" value={id} />
                <div className="form-grid">
                  <label className="field"><span>Kind</span><select name="kind" defaultValue="clinical">{NOTE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
                  <label className="field"><span>Teeth (FDI, optional)</span><input name="teeth" maxLength={200} placeholder="16, 26" /></label>
                  <label className="field span-2"><span>Note</span><textarea name="body" rows={3} required maxLength={5000} /></label>
                </div>
                <div><button className="btn primary">Save note</button></div>
              </ActionForm>
            )}
            {restrictedCount > 0 && <p className={css.restricted}>{restrictedCount} clinical {restrictedCount === 1 ? "note is" : "notes are"} visible to clinicians only.</p>}
            {shownNotes.length === 0 ? (restrictedCount ? null : <p className="meta">No notes yet.</p>) : (
              <ul className="timeline">
                {shownNotes.map(({ n, author }) => (
                  <li key={n.id}>
                    <div className="row between"><strong>{noteLabel(n.kind)}{n.teeth ? `, teeth ${n.teeth}` : ""}</strong><span className="meta">{formatIst(n.createdAt)}</span></div>
                    <p className={css.note}>{n.body}</p>
                    <span className="meta">By {author ?? "a former staff member"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canInvoices && (
            <section className="card stack" aria-labelledby="inv-h">
              <h2 id="inv-h">Invoices</h2>
              {invs.length === 0 ? <p className="meta">No invoices yet.</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th scope="col">Number</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col" className="num">Total</th><th scope="col" className="num">Balance</th></tr></thead>
                    <tbody>
                      {invs.map((i) => {
                        const st = INVOICE_STATUS[i.status] ?? { label: i.status, tone: "neutral" as const };
                        const due = i.status === "issued" || i.status === "partially_paid" ? i.totalPaise - i.paidPaise : 0;
                        return (
                          <tr key={i.id}>
                            <td><Link className="strong" href={`/admin/invoices/${i.id}`}>{i.number}</Link></td>
                            <td>{formatIstDate(i.issueDate)}</td>
                            <td><Pill tone={st.tone} icon="•">{st.label}</Pill></td>
                            <td className="num">{rupees(i.totalPaise)}</td>
                            <td className="num">{due > 0 ? rupees(due) : <span className="meta">None</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card stack" aria-labelledby="consent-h">
            <h2 id="consent-h">Consent, insurance and family</h2>
            {canEdit ? (
              <ActionForm action={updatePatientExtras} success="Saved." label="Consent, insurance and family">
                <input type="hidden" name="id" value={id} />
                <fieldset className="checklist">
                  <legend className="meta">Consent{c.updatedAt ? `, updated ${formatIst(new Date(c.updatedAt))}${c.by ? ` by ${c.by}` : ""}` : ""}</legend>
                  {([["cTreatment", "Treatment and records", c.treatment], ["cWhatsapp", "WhatsApp messages", c.whatsapp ?? pt.whatsappConsent], ["cSms", "SMS", c.sms], ["cEmail", "Email", c.email], ["cMarketing", "Offers and campaigns", c.marketing]] as const).map(([k, l, v]) => (
                    <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={!!v} /> {l}</label>
                  ))}
                </fieldset>
                <div className="form-grid one">
                  <label className="field"><span>Branch</span><select name="branchId" defaultValue={pt.branchId ?? ""}><option value="">Not set</option>{brs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
                  <label className="field"><span>Guardian patient code</span><input name="guardianCode" maxLength={20} defaultValue={guardian[0]?.code ?? ""} placeholder="For minors, e.g. SD-000012" /></label>
                  <label className="field"><span>Insurer</span><input name="insurer" maxLength={120} defaultValue={pt.insurer ?? ""} /></label>
                  <label className="field"><span>Policy number</span><input name="insurancePolicy" maxLength={60} defaultValue={pt.insurancePolicy ?? ""} /></label>
                </div>
                <div><button className="btn">Save</button></div>
              </ActionForm>
            ) : (
              <ul className="list">
                <li>Treatment consent: {c.treatment ? "Yes" : "No"}</li><li>Marketing: {c.marketing ? "Yes" : "No"}</li>
                <li>Insurance: {pt.insurer ?? "None"}</li>
              </ul>
            )}
          </section>

          <section className="card stack" aria-labelledby="img-h">
            <div className="row between"><h2 id="img-h">X-rays and photos</h2>{files && <span className="meta">{files.length} {files.length === 1 ? "file" : "files"}</span>}</div>
            {!files ? <p className="meta">X-rays and photos are visible to clinicians only.</p> : (
              <>
                {files.length ? (
                  <ul className="pf-grid">
                    {files.map(({ f, by }) => (
                      <li key={f.id} className="pf-item">
                        <a href={`/api/admin/patient-files/${f.id}?open=1`} target="_blank" rel="noopener" className="pf-thumb" aria-label={`Open ${fileKindLabel(f.kind)} ${f.takenOn ?? ""}`}>
                          {isImageMime(f.mime) ? <img src={`/api/admin/patient-files/${f.id}`} alt="" loading="lazy" /> : <span className="pf-doc" aria-hidden>PDF</span>}
                        </a>
                        <div className="row"><Pill tone={f.kind === "xray" ? "info" : "neutral"} icon={f.kind === "photo" ? "◉" : f.kind === "xray" ? "▣" : "▤"}>{fileKindLabel(f.kind)}</Pill><span className="meta">{f.takenOn ? formatIstDate(new Date(`${f.takenOn}T12:00:00+05:30`)) : formatIstDate(f.createdAt)}</span></div>
                        {f.teeth && <p className="meta">Teeth {f.teeth}</p>}
                        {f.note && <p className="pf-note">{f.note}</p>}
                        <p className="meta">{fileSize(f.size)}{by ? ` · ${by}` : ""}</p>
                        <div className="row">
                          <a className="btn sm" href={`/api/admin/patient-files/${f.id}?open=1&download=1`}>Download</a>
                          <ActionForm action={deletePatientFile} success="File deleted." confirm="Delete this file for good? It cannot be brought back." hideClosest=".pf-item">
                            <input type="hidden" name="id" value={f.id} />
                            <button className="btn sm ghost danger">Delete</button>
                          </ActionForm>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <p className="meta">No X-rays or photos yet.</p>}
                {r2Configured() ? <FileUploader patientId={id} /> : <p className="meta">File storage is not set up yet. Ask the owner to add the R2 keys.</p>}
              </>
            )}
          </section>

          <section className="card stack" aria-labelledby="msg-h">
            <div className="row between"><h2 id="msg-h">Messages</h2>{can(s.role, "inbox.use") && <Link className="btn sm" href={`/admin/inbox?patient=${id}`}>Open inbox</Link>}</div>
            {msgs.length === 0 ? <p className="meta">No messages yet.</p> : (
              <div className="thread">
                {[...msgs].reverse().map((m) => (
                  <div key={m.id} className={m.direction === "in" ? "bubble" : "bubble out"}>
                    {m.body}
                    <div className="meta">{m.channel}, {formatIst(m.createdAt)}{m.direction !== "in" && m.status !== "sent" ? `, ${m.status}` : ""}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card stack" aria-labelledby="leads-h">
            <h2 id="leads-h">Linked leads</h2>
            {lds.length === 0 ? <p className="meta">Not linked to any lead.</p> : (
              <ul className="list">
                {lds.map((l) => (
                  <li key={l.id}>
                    {can(s.role, "leads.view") ? <Link href={`/admin/leads/${l.id}`}>{l.name}</Link> : <span>{l.name}</span>}
                    <span className="meta">{sourceLabel(l.source)}, {stageLabel(l.stage)}, {formatIstDate(l.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card stack" aria-labelledby="tl-h">
            <h2 id="tl-h">Timeline</h2>
            {timeline.length === 0 ? <Empty title="Nothing yet" /> : (
              <ol className="timeline">
                {timeline.map((e, k) => (
                  <li key={k}><span className="meta">{formatIst(e.at)}</span><strong>{e.kind}</strong><span>{e.text}</span></li>
                ))}
              </ol>
            )}
          </section>

          {can(s.role, "patients.all") && !pt.mergedInto && (
            <section className="card stack" aria-labelledby="merge-h">
              <h2 id="merge-h">Merge a duplicate</h2>
              <p className="meta">Moves this record&apos;s plan, notes, invoices, messages and leads into the record you keep. This record stays, marked merged.</p>
              <ActionForm action={mergePatient} success="Records merged." redirectTo="/admin/patients" confirm={`Merge ${pt.code} into the record you entered? This cannot be undone from the screen.`} label="Merge duplicate">
                <input type="hidden" name="id" value={id} />
                <label className="field"><span>Code of the record to keep</span><input name="intoCode" required maxLength={20} placeholder="SD-000001" /></label>
                <div><button className="btn danger">Merge into that record</button></div>
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
