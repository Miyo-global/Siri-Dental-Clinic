import Link from "next/link";
import { and, desc, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, type Role } from "@/lib/permissions";
import { rupees, sourceLabel, stageLabel } from "@/lib/crm/format";
import { formatIst } from "@/lib/admin/ist";
import { Empty, PageHead } from "../../_components/ui";
import { SoonButton } from "../../_components/Soon";

const { leads, patients, invoices, auditLog } = schema;

function istMidnight(daysAgo = 0) {
  const now = new Date(Date.now() + 330 * 60000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo) - 330 * 60000);
}

export async function CrmOverview({ role, name }: { role: Role; name: string }) {
  const today = istMidnight();
  const month = istMidnight(29);
  const seeLeads = can(role, "leads.view"), seePatients = can(role, "patients.view"), seeMoney = can(role, "invoices.view");
  const zero = Promise.resolve([{ n: 0 }]);
  const [[newToday], [open], [pts], [due], bySource, latest, activity] = await Promise.all([
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(gte(leads.createdAt, today)) : zero,
    seeLeads ? db().select({ n: sql<number>`count(*)::int` }).from(leads).where(inArray(leads.stage, ["new", "contacted", "qualified", "consultation_booked", "visited"])) : zero,
    seePatients ? db().select({ n: sql<number>`count(*)::int` }).from(patients).where(sql`${patients.status} = 'active'`) : zero,
    seeMoney ? db().select({ n: sql<number>`coalesce(sum(${invoices.totalPaise} - ${invoices.paidPaise}), 0)::int` }).from(invoices).where(inArray(invoices.status, ["issued", "partially_paid"])) : zero,
    seeLeads ? db().select({ source: leads.source, n: sql<number>`count(*)::int` }).from(leads).where(gte(leads.createdAt, month)).groupBy(leads.source).orderBy(desc(sql`count(*)`)).limit(8) : Promise.resolve([]),
    seeLeads ? db().select({ id: leads.id, name: leads.name, source: leads.source, stage: leads.stage, createdAt: leads.createdAt }).from(leads).orderBy(desc(leads.createdAt)).limit(6) : Promise.resolve([]),
    can(role, "audit.view") ? db().select().from(auditLog).where(and(isNotNull(auditLog.entity), inArray(auditLog.entity, ["lead", "patient", "invoice", "automation", "webhook"]))).orderBy(desc(auditLog.createdAt)).limit(8) : Promise.resolve([]),
  ]);
  const maxSrc = Math.max(1, ...bySource.map((b) => b.n));
  return (
    <>
      <PageHead eyebrow="Clinic" title={`Good to see you, ${name.split(" ")[0]}`} sub="Today at Siri Dental."
        actions={<SoonButton what="appointments">Today&apos;s appointments</SoonButton>} />
      <section className="kpis" aria-label="Clinic numbers">
        {seeLeads && <Link href="/admin/leads?view=table" className="card kpi"><span className="eyebrow">New leads today</span><strong>{newToday.n}</strong><span className="meta">{open.n} open in the pipeline</span></Link>}
        {seePatients && <Link href="/admin/patients" className="card kpi"><span className="eyebrow">Active patients</span><strong>{pts.n}</strong><span className="meta">Directory and 360 records</span></Link>}
        {seeMoney && <Link href="/admin/invoices?status=issued" className="card kpi"><span className="eyebrow">Unpaid balance</span><strong>{rupees(due.n)}</strong><span className="meta">Issued and part-paid invoices</span></Link>}
        <div className="card kpi soon-card"><span className="eyebrow">Appointments</span><strong aria-label="Coming soon">Soon</strong><span className="meta">Online booking is not live yet</span></div>
      </section>
      {seeLeads && (
        <div className="grid-2">
          <section className="card">
            <h2>Leads by source, last 30 days</h2>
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
          <h2>Recent CRM activity</h2>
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
