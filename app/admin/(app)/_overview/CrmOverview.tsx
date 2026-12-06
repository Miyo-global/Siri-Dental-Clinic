import Link from "next/link";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import type { StaffSession } from "@/lib/auth";
import { responseTime, rupees, sourceLabel, stageLabel } from "@/lib/crm/format";
import { appointmentScope, patientScope } from "@/lib/crm/scope";
import { apptStatus, istParts, time12 } from "@/lib/crm/appointments";
import { formatIst } from "@/lib/admin/ist";
import { Empty, PageHead, Pill } from "../../_components/ui";
import { fillDays, Trend } from "./Trend";

const { leads, patients, invoices, payments, auditLog, branches, planItems, patientNotes, doctors, tasks, appointments } = schema;

/** Today's visits this person may see, earliest first. */
async function todaysVisits(s: StaffSession) {
  if (!can(s.role, "appointments.view")) return [];
  return db().select({ id: appointments.id, name: appointments.name, patientId: appointments.patientId, startsAt: appointments.startsAt, status: appointments.status, kind: appointments.kind, doctor: doctors.name, reason: appointments.reason })
    .from(appointments).leftJoin(doctors, eq(doctors.id, appointments.doctorId))
    .where(and(appointmentScope(s), gte(appointments.startsAt, istMidnight()), lt(appointments.startsAt, istMidnight(-1)), sql`${appointments.status} not in ('cancelled')`))
    .orderBy(asc(appointments.startsAt)).limit(40);
}
type Visit = Awaited<ReturnType<typeof todaysVisits>>[number];

function VisitList({ rows }: { rows: Visit[] }) {
  return (
    <ul className="list">
      {rows.map((v) => {
        const st = apptStatus(v.status);
        return (
          <li key={v.id}>
            <span><Link href={`/admin/appointments/${v.id}`} className="strong">{v.kind === "walk_in" ? "Walk-in" : time12(istParts(v.startsAt).time)}</Link> {v.name} <span className="meta">{v.doctor ?? ""}{v.reason ? ` · ${v.reason}` : ""}</span></span>
            <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>
          </li>
        );
      })}
    </ul>
  );
}
const OPEN = ["new", "contacted", "qualified", "consultation_booked", "visited"] as const;

function istMidnight(daysAgo = 0) {
  const now = new Date(Date.now() + 330 * 60000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo) - 330 * 60000);
}
const first = (name: string) => name.replace(/^QA-TEST\s*/i, "").split(" ")[0];

/** Picks the home that fits the role: owner dashboard, reception day, clinician day or marketing. */
export async function CrmOverview({ s, branch }: { s: StaffSession; branch?: string }) {
  if (s.role === "receptionist") return <ReceptionDay s={s} />;
  if (s.role === "doctor" || s.role === "assistant") return <ClinicianDay s={s} />;
  return <OwnerDashboard s={s} branch={branch} />;
}

async function OwnerDashboard({ s, branch }: { s: StaffSession; branch?: string }) {
  const today = istMidnight(), month = istMidnight(29);
  const seeLeads = can(s.role, "leads.view"), seePatients = can(s.role, "patients.view"), seeMoney = can(s.role, "invoices.view");
  const branchList = await db().select({ id: branches.id, name: branches.name }).from(branches).where(eq(branches.active, true)).orderBy(asc(branches.sort));
  const bId = Number(branch) > 0 && branchList.some((b) => b.id === Number(branch)) ? Number(branch) : null;
  const bLead: SQL | undefined = bId ? eq(leads.branchId, bId) : undefined;
  const bPat: SQL | undefined = bId ? eq(patients.branchId, bId) : undefined;
  const bInv: SQL | undefined = bId ? eq(invoices.branchId, bId) : undefined;
  const zero = Promise.resolve([{ n: 0 }]);

  // Start every query at once: each await is a round trip to the database.
  const d14 = istMidnight(13);
  const istDay = (c: unknown) => sql<string>`to_char((${c} at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')`;
  const extraP = Promise.all([
    seeLeads ? db().select({ day: istDay(leads.createdAt), n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, d14))).groupBy(sql`1`) : Promise.resolve([]),
    seeMoney ? db().select({ day: istDay(payments.paidAt), n: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int` }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(and(bInv, gte(payments.paidAt, d14))).groupBy(sql`1`) : Promise.resolve([]),
    todaysVisits(s),
    seeLeads ? db().select({ stage: leads.stage, n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, month))).groupBy(leads.stage) : Promise.resolve([]),
  ]);
  const seeVisits = can(s.role, "appointments.view");
  const visitsTodayP = seeVisits
    ? db().select({ n: sql<number>`count(*)::int`, waiting: sql<number>`count(*) filter (where ${appointments.status} = 'arrived')::int`, requested: sql<number>`count(*) filter (where ${appointments.status} = 'requested')::int` })
      .from(appointments).where(and(bId ? eq(appointments.branchId, bId) : undefined, gte(appointments.startsAt, today), lt(appointments.startsAt, istMidnight(-1)), sql`${appointments.status} <> 'cancelled'`))
    : Promise.resolve([{ n: 0, waiting: 0, requested: 0 }]);
  const [[newToday], [open], [won30], [all30], [resp], [pts], [due], [collected], bySource, perBranch, latest, activity] = await Promise.all([
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, today))) : zero,
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, inArray(leads.stage, [...OPEN]))) : zero,
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, month), eq(leads.stage, "won"))) : zero,
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, month))) : zero,
    seeLeads ? db().select({ n: sql<number>`coalesce(percentile_cont(0.5) within group (order by extract(epoch from (${leads.firstResponseAt} - ${leads.createdAt}))), 0)::int` })
      .from(leads).where(and(bLead, gte(leads.createdAt, month), isNotNull(leads.firstResponseAt))) : zero,
    seePatients ? db().select({ n: sql<number>`count(*)::int` }).from(patients).where(and(bPat, eq(patients.status, "active"), isNull(patients.mergedInto))) : zero,
    seeMoney ? db().select({ n: sql<number>`coalesce(sum(${invoices.totalPaise} - ${invoices.paidPaise}), 0)::int` }).from(invoices).where(and(bInv, inArray(invoices.status, ["issued", "partially_paid"]))) : zero,
    seeMoney ? db().select({ n: sql<number>`coalesce(sum(${payments.amountPaise}), 0)::int` })
      .from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(and(bInv, gte(payments.paidAt, month))) : zero,
    seeLeads ? db().select({ source: leads.source, n: sql<number>`count(*)::int` }).from(leads).where(and(bLead, gte(leads.createdAt, month))).groupBy(leads.source).orderBy(desc(sql`count(*)`)).limit(8) : Promise.resolve([]),
    db().select({
      id: branches.id, name: branches.name,
      leads: sql<number>`(select count(*)::int from leads l where l.branch_id = "branches"."id" and l.created_at >= ${month})`,
      patients: sql<number>`(select count(*)::int from patients p where p.branch_id = "branches"."id" and p.merged_into is null)`,
      collected: sql<number>`(select coalesce(sum(pm.amount_paise), 0)::int from payments pm join invoices i on i.id = pm.invoice_id where i.branch_id = "branches"."id" and pm.paid_at >= ${month})`,
      outstanding: sql<number>`(select coalesce(sum(i.total_paise - i.paid_paise), 0)::int from invoices i where i.branch_id = "branches"."id" and i.status in ('issued', 'partially_paid'))`,
    }).from(branches).where(eq(branches.active, true)).orderBy(asc(branches.sort)),
    seeLeads ? db().select({ id: leads.id, name: leads.name, source: leads.source, stage: leads.stage, createdAt: leads.createdAt }).from(leads).where(bLead).orderBy(desc(leads.createdAt)).limit(6) : Promise.resolve([]),
    can(s.role, "audit.view") ? db().select().from(auditLog).where(inArray(auditLog.entity, ["lead", "patient", "invoice", "automation", "webhook"])).orderBy(desc(auditLog.createdAt)).limit(8) : Promise.resolve([]),
  ]);
  const maxSrc = Math.max(1, ...bySource.map((b) => b.n));
  const [[leadDays, payDays, visits, stages], [visitsToday]] = await Promise.all([extraP, visitsTodayP]);
  const stageN = new Map(stages.map((x) => [x.stage, x.n]));
  const funnel = (["new", "contacted", "qualified", "consultation_booked", "visited", "won"] as const).map((id) => ({ id, n: stageN.get(id) ?? 0 }));
  const maxStage = Math.max(1, ...funnel.map((f) => f.n));
  const leadSeries = fillDays(leadDays, 14), paySeries = fillDays(payDays, 14);
  const conv = all30.n ? Math.round((won30.n / all30.n) * 100) : 0;
  const bName = bId ? branchList.find((b) => b.id === bId)?.name : null;

  return (
    <>
      <PageHead eyebrow={bName ? `${bName} branch` : `All ${branchList.length} branches`} title={`Good to see you, ${first(s.name)}`} sub="The clinic at a glance. Numbers cover the last 30 days unless they say otherwise."
        actions={
          <form method="get" className="row" aria-label="Choose a branch">
            <label className="sr-only" htmlFor="branch-f">Branch</label>
            <select id="branch-f" name="branch" defaultValue={bId ?? ""}><option value="">All branches</option>{branchList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <button className="btn sm">Show</button>
          </form>
        } />
      <section className="kpis" aria-label="Clinic numbers">
        {seeLeads && <Link href="/admin/leads?view=table" className="card kpi"><span className="eyebrow">New leads today</span><strong>{newToday.n}</strong><span className="meta">{open.n} open in the pipeline</span></Link>}
        {seeLeads && <Link href="/admin/leads/dashboard" className="card kpi"><span className="eyebrow">Conversion</span><strong>{conv}%</strong><span className="meta">{won30.n} of {all30.n} leads won</span></Link>}
        {seeLeads && <div className="card kpi"><span className="eyebrow">Median first reply</span><strong>{resp.n ? responseTime(new Date(0), new Date(resp.n * 1000)) : "None yet"}</strong><span className="meta">Time to first contact</span></div>}
        {seeMoney && <Link href="/admin/invoices" className="card kpi"><span className="eyebrow">Collected</span><strong>{rupees(collected.n)}</strong><span className="meta">Payments less refunds</span></Link>}
        {seeMoney && <Link href="/admin/invoices?status=issued" className="card kpi"><span className="eyebrow">Outstanding</span><strong>{rupees(due.n)}</strong><span className="meta">Issued and part-paid</span></Link>}
        {seeVisits && <Link href={`/admin/appointments?view=today${bId ? `&branch=${bId}` : ""}`} className="card kpi"><span className="eyebrow">Visits today</span><strong>{visitsToday.n}</strong><span className="meta">{visitsToday.waiting} waiting now{visitsToday.requested ? ` · ${visitsToday.requested} to confirm` : ""}</span></Link>}
        {seePatients && <Link href="/admin/patients" className="card kpi"><span className="eyebrow">Active patients</span><strong>{pts.n}</strong><span className="meta">Across the directory</span></Link>}
      </section>

      {(seeLeads || seeMoney) && (
        <div className="grid-2">
          {seeLeads && <Trend title="New leads, last 14 days" days={leadSeries} total={String(leadSeries.reduce((a, d) => a + d.n, 0))} />}
          {seeMoney && <Trend title="Collected, last 14 days" days={paySeries} fmt={rupees} total={rupees(paySeries.reduce((a, d) => a + d.n, 0))} />}
        </div>
      )}

      {(seeVisits || seeLeads) && (
        <div className="grid-2">
          {seeVisits && (
            <section className="card">
              <div className="row between"><h2>Today&apos;s visits</h2><Link className="btn sm" href="/admin/appointments?view=today">Open day</Link></div>
              {visits.length ? <VisitList rows={visits.slice(0, 8)} /> : <Empty title="No visits booked today" />}
            </section>
          )}
          {seeLeads && (
            <section className="card">
              <h2>Pipeline, last 30 days</h2>
              {funnel.map((f) => (
                <div className="hbar" key={f.id}>
                  <span>{stageLabel(f.id)}</span>
                  <span className="bar" aria-hidden><span style={{ width: `${(f.n / maxStage) * 100}%` }} /></span>
                  <span className="num">{f.n}</span>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {!bId && (seeLeads || seeMoney) && (
        <section className="card flush">
          <h2 style={{ padding: "16px 16px 0" }}>Branches</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Branch</th><th scope="col" className="num">Leads</th><th scope="col" className="num">Patients</th>{seeMoney && <><th scope="col" className="num">Collected</th><th scope="col" className="num">Outstanding</th></>}</tr></thead>
              <tbody>
                {perBranch.map((b) => (
                  <tr key={b.id}>
                    <th scope="row"><Link href={`/admin?branch=${b.id}`}>{b.name}</Link></th>
                    <td className="num">{b.leads}</td><td className="num">{b.patients}</td>
                    {seeMoney && <><td className="num">{rupees(b.collected)}</td><td className="num">{rupees(b.outstanding)}</td></>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {seeLeads && (
        <div className="grid-2">
          <section className="card">
            <h2>Leads by source</h2>
            {bySource.length ? bySource.map((b) => (
              <div className="hbar" key={b.source}>
                <span>{sourceLabel(b.source)}</span>
                <span className="bar" aria-hidden><span style={{ width: `${(b.n / maxSrc) * 100}%` }} /></span>
                <span className="num">{b.n}</span>
              </div>
            )) : <Empty title="No leads yet">Website forms, WhatsApp and listings will show here.</Empty>}
          </section>
          <section className="card">
            <h2>Latest leads</h2>
            {latest.length ? (
              <ul className="list">
                {latest.map((l) => (
                  <li key={l.id}><Link href={`/admin/leads/${l.id}`} className="strong">{l.name}</Link><span className="meta">{sourceLabel(l.source)} · {stageLabel(l.stage)} · {formatIst(l.createdAt)}</span></li>
                ))}
              </ul>
            ) : <Empty title="Nothing yet" />}
          </section>
        </div>
      )}
      {activity.length > 0 && (
        <section className="card">
          <h2>Recent activity</h2>
          <ul className="list">
            {activity.map((a) => (
              <li key={a.id}><span><code>{a.action}</code>{a.entityId ? ` #${a.entityId}` : ""}</span><span className="meta">{a.userEmail || "system"} · {formatIst(a.createdAt)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

async function ReceptionDay({ s }: { s: StaffSession }) {
  const today = istMidnight(), tomorrow = istMidnight(-1);
  const [followUps, waiting, newPatients, unpaid, myTasks, visits] = await Promise.all([
    db().select({ id: leads.id, name: leads.name, phone: leads.phone, service: leads.service, stage: leads.stage, at: leads.nextFollowUpAt }).from(leads)
      .where(and(isNotNull(leads.nextFollowUpAt), lt(leads.nextFollowUpAt, tomorrow), inArray(leads.stage, [...OPEN]))).orderBy(asc(leads.nextFollowUpAt)).limit(12),
    db().select({ id: leads.id, name: leads.name, source: leads.source, service: leads.service, createdAt: leads.createdAt }).from(leads)
      .where(and(eq(leads.stage, "new"), isNull(leads.firstResponseAt))).orderBy(asc(leads.createdAt)).limit(10),
    db().select({ id: patients.id, name: patients.name, code: patients.code }).from(patients).where(gte(patients.createdAt, today)).orderBy(desc(patients.createdAt)).limit(8),
    db().select({ id: invoices.id, number: invoices.number, name: patients.name, bal: sql<number>`(${invoices.totalPaise} - ${invoices.paidPaise})::int`, due: invoices.dueDate })
      .from(invoices).innerJoin(patients, eq(patients.id, invoices.patientId)).where(inArray(invoices.status, ["issued", "partially_paid"])).orderBy(asc(invoices.dueDate)).limit(8),
    db().select().from(tasks).where(and(eq(tasks.done, false), or(eq(tasks.assignedTo, s.userId), isNull(tasks.assignedTo)), or(isNull(tasks.dueAt), lte(tasks.dueAt, tomorrow)))).orderBy(asc(tasks.dueAt)).limit(10),
    todaysVisits(s),
  ]);
  const waitingRoom = visits.filter((v) => v.status === "arrived").length;
  const expected = visits.filter((v) => v.status === "booked" || v.status === "requested");
  return (
    <>
      <PageHead eyebrow="Reception" title={`Today at the front desk, ${first(s.name)}`} sub="Calls to make, people waiting for a reply, and money to collect."
        actions={<>
          <Link className="btn primary" href="/admin/appointments?view=today">Check in</Link>
          <Link className="btn" href="/admin/appointments/new?mode=walkin">Walk-in</Link>
          <Link className="btn" href="/admin/appointments?view=waitlist">Waitlist</Link>
        </>} />
      <section className="kpis" aria-label="Today">
        <div className="card kpi"><span className="eyebrow">Follow-ups due</span><strong>{followUps.length}</strong><span className="meta">Today and overdue</span></div>
        <div className="card kpi"><span className="eyebrow">Waiting for a reply</span><strong>{waiting.length}</strong><span className="meta">New leads nobody has answered</span></div>
        <div className="card kpi"><span className="eyebrow">New patients today</span><strong>{newPatients.length}</strong><span className="meta">Registered at the desk</span></div>
        <Link href="/admin/appointments?view=today" className="card kpi"><span className="eyebrow">Visits today</span><strong>{visits.length}</strong><span className="meta">{expected.length} still expected · {waitingRoom} waiting</span></Link>
      </section>
      <div className="grid-2">
        <section className="card">
          <div className="row between"><h2>Today&apos;s visits</h2><Link className="btn sm" href="/admin/appointments/new">Book</Link></div>
          {visits.length ? <VisitList rows={visits} /> : <Empty title="No visits booked today">Book one, or add a walk-in when someone arrives.</Empty>}
        </section>
        <section className="card">
          <h2>Follow-ups due</h2>
          {followUps.length ? (
            <ul className="list">
              {followUps.map((l) => (
                <li key={l.id}>
                  <span><Link href={`/admin/leads/${l.id}`} className="strong">{l.name}</Link> <span className="meta">{l.service ?? stageLabel(l.stage)}</span></span>
                  <span className="meta">{l.at && l.at < today ? <Pill tone="warning" icon="!">Overdue</Pill> : null} {formatIst(l.at)}{l.phone ? <> · <a href={`tel:${l.phone}`}>Call</a></> : null}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No follow-ups due">Set a next follow-up on a lead and it shows here on the day.</Empty>}
        </section>
        <section className="card">
          <h2>Waiting for a first reply</h2>
          {waiting.length ? (
            <ul className="list">
              {waiting.map((l) => (
                <li key={l.id}><span><Link href={`/admin/leads/${l.id}`} className="strong">{l.name}</Link> <span className="meta">{sourceLabel(l.source)}{l.service ? ` · ${l.service}` : ""}</span></span><span className="meta">since {formatIst(l.createdAt)}</span></li>
              ))}
            </ul>
          ) : <Empty title="Everyone has had a reply" />}
        </section>
        <section className="card">
          <h2>Unpaid invoices</h2>
          {unpaid.length ? (
            <ul className="list">
              {unpaid.map((i) => (
                <li key={i.id}><span><Link href={`/admin/invoices/${i.id}`} className="strong">{i.number}</Link> <span className="meta">{i.name}</span></span><span className="meta">{rupees(i.bal)}{i.due ? ` · due ${i.due}` : ""}</span></li>
              ))}
            </ul>
          ) : <Empty title="Nothing to collect" />}
        </section>
        <section className="card">
          <h2>My tasks</h2>
          {myTasks.length ? (
            <ul className="list">{myTasks.map((t) => <li key={t.id}><span>{t.title}</span><span className="meta">{t.dueAt ? formatIst(t.dueAt) : "No due time"}</span></li>)}</ul>
          ) : <Empty title="No open tasks" />}
          {newPatients.length > 0 && <>
            <h3 className="eyebrow">Registered today</h3>
            <ul className="list">{newPatients.map((p) => <li key={p.id}><Link href={`/admin/patients/${p.id}`}>{p.name}</Link><span className="meta">{p.code}</span></li>)}</ul>
          </>}
        </section>
      </div>
    </>
  );
}

async function ClinicianDay({ s }: { s: StaffSession }) {
  const scope = patientScope(s);
  const [[mine], openPlans, recentNotes, recentPatients, [doc], visits] = await Promise.all([
    db().select({ n: sql<number>`count(*)::int` }).from(patients).where(and(scope, isNull(patients.mergedInto), eq(patients.status, "active"))),
    db().select({ id: planItems.id, title: planItems.title, tooth: planItems.tooth, status: planItems.status, price: planItems.pricePaise, pid: patients.id, name: patients.name })
      .from(planItems).innerJoin(patients, eq(patients.id, planItems.patientId)).where(and(scope, inArray(planItems.status, ["accepted", "in_progress"]))).orderBy(desc(planItems.updatedAt)).limit(10),
    can(s.role, "patients.clinical")
      ? db().select({ id: patientNotes.id, kind: patientNotes.kind, body: patientNotes.body, at: patientNotes.createdAt, pid: patients.id, name: patients.name })
        .from(patientNotes).innerJoin(patients, eq(patients.id, patientNotes.patientId)).where(eq(patientNotes.authorUserId, s.userId)).orderBy(desc(patientNotes.createdAt)).limit(6)
      : Promise.resolve([]),
    db().select({ id: patients.id, name: patients.name, code: patients.code, updatedAt: patients.updatedAt }).from(patients).where(and(scope, isNull(patients.mergedInto))).orderBy(desc(patients.updatedAt)).limit(8),
    s.role === "doctor" ? db().select({ name: doctors.name, specialty: doctors.specialty }).from(doctors).where(eq(doctors.userId, s.userId)) : Promise.resolve([]),
    todaysVisits(s),
  ]);
  const left = visits.filter((v) => ["booked", "arrived", "in_chair"].includes(v.status));
  return (
    <>
      <PageHead eyebrow={s.role === "doctor" ? (doc?.specialty ?? "Doctor") : "Assistant"} title={`Your day, ${first(s.name)}`}
        sub={s.role === "doctor" ? (doc ? `Patients assigned to ${doc.name}.` : "Your login is not linked to a doctor profile yet. Ask the owner to link it in Clinic setup.") : "Patients of your branches."}
        actions={<Link className="btn primary" href="/admin/appointments?view=today">Today&apos;s chair list</Link>} />
      <section className="kpis" aria-label="Your numbers">
        <Link href="/admin/patients" className="card kpi"><span className="eyebrow">My patients</span><strong>{mine.n}</strong><span className="meta">Active records you can open</span></Link>
        <div className="card kpi"><span className="eyebrow">Treatment in progress</span><strong>{openPlans.length}</strong><span className="meta">Accepted or started plan items</span></div>
        <Link href="/admin/appointments?view=today" className="card kpi"><span className="eyebrow">Chair list today</span><strong>{visits.length}</strong><span className="meta">{left.length} still to see · {visits.filter((v) => v.status === "arrived").length} waiting</span></Link>
      </section>
      <div className="grid-2">
        <section className="card">
          <h2>Today&apos;s chair list</h2>
          {visits.length ? <VisitList rows={visits} /> : <Empty title="No visits today">Visits booked with you show here.</Empty>}
        </section>
        <section className="card">
          <h2>Treatment in progress</h2>
          {openPlans.length ? (
            <ul className="list">
              {openPlans.map((p) => (
                <li key={p.id}><span><Link href={`/admin/patients/${p.pid}`} className="strong">{p.name}</Link> <span className="meta">{p.title}{p.tooth ? `, tooth ${p.tooth}` : ""}</span></span><span className="meta">{rupees(p.price)}</span></li>
              ))}
            </ul>
          ) : <Empty title="No treatment in progress" />}
        </section>
        <section className="card">
          <h2>{recentNotes.length ? "My latest notes" : "Recently updated patients"}</h2>
          {recentNotes.length ? (
            <ul className="list">
              {recentNotes.map((n) => <li key={n.id}><span><Link href={`/admin/patients/${n.pid}`} className="strong">{n.name}</Link> <span className="meta">{n.body.slice(0, 80)}</span></span><span className="meta">{formatIst(n.at)}</span></li>)}
            </ul>
          ) : recentPatients.length ? (
            <ul className="list">{recentPatients.map((p) => <li key={p.id}><Link href={`/admin/patients/${p.id}`}>{p.name}</Link><span className="meta">{p.code}</span></li>)}</ul>
          ) : <Empty title="No patients yet">Patients assigned to you appear here.</Empty>}
        </section>
      </div>
    </>
  );
}
