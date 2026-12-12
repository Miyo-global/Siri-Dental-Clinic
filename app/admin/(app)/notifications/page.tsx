import Link from "next/link";
import { and, count, eq, inArray, lt, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { istDayKey } from "@/lib/admin/ist";
import { appointmentScope, patientScope } from "@/lib/crm/scope";
import { Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Notifications", robots: { index: false, follow: false } };

type Note = { href: string; text: string; tone: "error" | "warning" | "info" };

/** What needs attention now, worked out live from the records each role can see. */
export default async function NotificationsPage() {
  const s = await requireStaff();
  const today = istDayKey(new Date());
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const notes: Note[] = [];
  const t = schema.tasks;
  const overdueTasks = await n(db().select({ n: count() }).from(t).where(and(eq(t.done, false), lt(t.dueAt, new Date()), eq(t.assignedTo, s.userId))));
  if (overdueTasks) notes.push({ href: "/admin/tasks", text: `${overdueTasks} of your tasks ${overdueTasks === 1 ? "is" : "are"} overdue`, tone: "error" });
  if (can(s.role, "appointments.view")) {
    const a = schema.appointments;
    const req = await n(db().select({ n: count() }).from(a).where(and(eq(a.status, "requested"), appointmentScope(s))));
    if (req) notes.push({ href: "/admin/appointments?view=requests", text: `${req} online booking ${req === 1 ? "request needs" : "requests need"} confirming`, tone: "warning" });
  }
  if (can(s.role, "patients.view")) {
    const r = schema.recalls;
    const due = await n(db().select({ n: count() }).from(r).innerJoin(schema.patients, eq(schema.patients.id, r.patientId)).where(and(eq(r.status, "due"), lte(r.dueOn, today), patientScope(s))));
    if (due) notes.push({ href: "/admin/recalls", text: `${due} ${due === 1 ? "patient is" : "patients are"} due or overdue for a recall`, tone: "warning" });
  }
  if (can(s.role, "patients.clinical")) {
    const l = schema.labOrders;
    const late = await n(db().select({ n: count() }).from(l).innerJoin(schema.patients, eq(schema.patients.id, l.patientId)).where(and(inArray(l.status, ["sent", "redo"]), lt(l.dueOn, today), patientScope(s))));
    if (late) notes.push({ href: "/admin/lab", text: `${late} lab ${late === 1 ? "order is" : "orders are"} late`, tone: "error" });
  }
  if (can(s.role, "crm.settings") || can(s.role, "appointments.edit")) {
    const i = schema.inventoryItems;
    const low = await n(db().select({ n: count() }).from(i).where(and(sql`${i.minQty} > 0`, sql`${i.qty} <= ${i.minQty}`)));
    if (low) notes.push({ href: "/admin/inventory", text: `${low} stock ${low === 1 ? "item is" : "items are"} running low`, tone: "warning" });
  }
  if (can(s.role, "leads.view")) {
    const fresh = await n(db().select({ n: count() }).from(schema.leads).where(eq(schema.leads.stage, "new")));
    if (fresh) notes.push({ href: "/admin/leads?stage=new", text: `${fresh} new ${fresh === 1 ? "lead is" : "leads are"} waiting for a first call`, tone: "info" });
  }
  return (
    <>
      <PageHead eyebrow="Work" title="Notifications" sub="Things that need attention, for your role." />
      <section className="card stack" aria-label="Notifications">
        {notes.length === 0 ? <Empty title="All clear">Nothing needs attention right now.</Empty> : (
          <ul className="list">{notes.map((x) => <li key={x.href}><Link className="strong" href={x.href}>{x.text}</Link><Pill tone={x.tone} icon={x.tone === "error" ? "!" : "•"}>{x.tone === "error" ? "Urgent" : x.tone === "warning" ? "Today" : "New"}</Pill></li>)}</ul>
        )}
      </section>
    </>
  );
}
