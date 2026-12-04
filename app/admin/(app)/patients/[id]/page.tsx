import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst, formatIstDate } from "@/lib/admin/ist";
import { initials, rupees, sourceLabel, stageLabel } from "@/lib/crm/format";
import {
  ageFromDob, FDI_LOWER, FDI_UPPER, GENDERS, NOTE_KINDS, OPEN_PLAN, openPlanTotal, parseTeeth, PLAN_STATUSES,
  planStatusLabel, RESTRICTED_NOTE_KINDS, waLink,
} from "@/lib/crm/patient-utils";
import { canSeePatient } from "@/lib/crm/scope";
import { audit } from "@/lib/audit";
import { addNote, deletePlanItem, setPlanItemStatus } from "../../../_actions/patients";
import { ActionForm } from "../../../_components/ActionForm";
import { SoonButton } from "../../../_components/Soon";
import { Denied, Empty, PageHead, Pill } from "../../../_components/ui";
import { PlanItemForm } from "./PlanItemForm";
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
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  if (!(await canSeePatient(s, id))) return <Denied what="this patient. It belongs to another doctor or branch" />;
  await audit(s, "patient.view", "patient", id);
  const { patients, doctors, planItems, patientNotes, invoices, messages, leads, treatments, user } = schema;

  const [p] = await db().select({ p: patients, doctor: doctors.name }).from(patients).leftJoin(doctors, eq(doctors.id, patients.doctorId)).where(eq(patients.id, id));
  if (!p) notFound();
  const pt = p.p;
  const clinical = can(s.role, "patients.clinical");
  const canInvoices = can(s.role, "invoices.view");

  const [plan, notes, invs, msgs, lds, cat, docs] = await Promise.all([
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
  ]);

  const age = ageFromDob(pt.dob);
  const gender = GENDERS.find((g) => g.id === pt.gender)?.label;
  const openTotal = openPlanTotal(plan.map((r) => r.i));
  const balance = invs.filter((i) => i.status === "issued" || i.status === "partially_paid").reduce((a, i) => a + i.totalPaise - i.paidPaise, 0);
  const hidden = (kind: string) => !clinical && RESTRICTED_NOTE_KINDS.includes(kind);

  // Teeth in the plan: open items highlighted, finished ones marked done.
  const toothState = new Map<number, { cls: string; label: string[] }>();
  for (const { i } of plan) {
    if (i.status === "cancelled") continue;
    for (const t of parseTeeth(i.tooth)) {
      const cur = toothState.get(t) ?? { cls: css.done, label: [] };
      if ((OPEN_PLAN as readonly string[]).includes(i.status)) cur.cls = css.on;
      cur.label.push(`${i.title} (${planStatusLabel(i.status).toLowerCase()})`);
      toothState.set(t, cur);
    }
  }
  const tooth = (n: number) => {
    const st = toothState.get(n);
    return <li key={n} className={st?.cls} aria-label={st ? `Tooth ${n}: ${st.label.join("; ")}` : `Tooth ${n}: nothing planned`} title={st?.label.join("; ")}>{n}</li>;
  };

  type Ev = { at: Date; kind: string; text: string };
  const timeline: Ev[] = [
    ...notes.map(({ n, author }) => ({ at: n.createdAt, kind: noteLabel(n.kind), text: hidden(n.kind) ? `Added by ${author ?? "staff"}` : `${n.body.slice(0, 140)}${n.body.length > 140 ? "…" : ""}` })),
    ...plan.map(({ i }) => ({ at: i.updatedAt, kind: "Treatment plan", text: `${i.title}${i.tooth ? ` (tooth ${i.tooth})` : ""}: ${planStatusLabel(i.status)}` })),
    ...invs.map((i) => ({ at: i.createdAt, kind: "Invoice", text: `${i.number}, ${rupees(i.totalPaise)}, ${INVOICE_STATUS[i.status]?.label ?? i.status}` })),
    ...msgs.map((m) => ({ at: m.createdAt, kind: `${m.direction === "in" ? "Message from patient" : "Message sent"} (${m.channel})`, text: m.body.slice(0, 140) })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 20);

  return (
    <>
      <PageHead eyebrow={`Patients / ${pt.code}`} title={pt.name} actions={
        <>
          {can(s.role, "patients.edit") && <Link className="btn" href={`/admin/patients/${id}/edit`}>Edit</Link>}
          {can(s.role, "invoices.edit") && <Link className="btn" href={`/admin/invoices/new?patient=${id}`}>New invoice</Link>}
          {can(s.role, "inbox.use") && <Link className="btn" href={`/admin/inbox?patient=${id}`}>Message</Link>}
          <SoonButton what="appointments" className="btn primary">Schedule visit</SoonButton>
        </>
      } />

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
          <section className="card stack" aria-labelledby="plan-h">
            <div className="row between"><h2 id="plan-h">Treatment plan</h2><span className="meta">Open items: <strong className="num">{rupees(openTotal)}</strong></span></div>
            {plan.length === 0 ? <p className="meta">No plan items yet.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th scope="col">Treatment</th><th scope="col">Tooth</th><th scope="col">Doctor</th><th scope="col">Status</th><th scope="col" className="num">Price</th>{clinical && <th scope="col"><span className="sr-only">Remove</span></th>}</tr></thead>
                  <tbody>
                    {plan.map(({ i, doctor }) => {
                      const st = PLAN_STATUSES.find((x) => x.id === i.status);
                      return (
                        <tr key={i.id}>
                          <td>{i.title}</td>
                          <td className="num">{i.tooth ?? ""}</td>
                          <td>{doctor ?? <span className="meta">Not assigned</span>}</td>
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
            {clinical && <PlanItemForm patientId={id} treatments={cat} doctors={docs} defaultDoctor={pt.doctorId} />}
          </section>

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
            {notes.length === 0 ? <p className="meta">No notes yet.</p> : (
              <ul className="timeline">
                {notes.map(({ n, author }) => (
                  <li key={n.id}>
                    <div className="row between"><strong>{noteLabel(n.kind)}{n.teeth ? `, teeth ${n.teeth}` : ""}</strong><span className="meta">{formatIst(n.createdAt)}</span></div>
                    {hidden(n.kind) ? <p className={css.restricted}>Restricted to clinicians</p> : <p className={css.note}>{n.body}</p>}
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
          <section className="card stack" aria-labelledby="chart-h">
            <h2 id="chart-h">Teeth in the plan</h2>
            <div className={css.odonto} role="group" aria-label="Tooth chart, FDI numbering">
              <span className="meta">Upper</span>
              <ul className={css.arch}>{FDI_UPPER.map(tooth)}</ul>
              <ul className={css.arch}>{FDI_LOWER.map(tooth)}</ul>
              <span className="meta">Lower. Filled: planned or in progress. Outlined green: done.</span>
            </div>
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
        </div>
      </div>
    </>
  );
}
