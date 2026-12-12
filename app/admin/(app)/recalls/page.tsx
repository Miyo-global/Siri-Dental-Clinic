import Link from "next/link";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate, istDayKey } from "@/lib/admin/ist";
import { patientScope } from "@/lib/crm/scope";
import { addDays } from "@/lib/crm/appointments";
import { dueState, RECALL_STATUSES } from "@/lib/crm/clinical";
import { waLink } from "@/lib/crm/patient-utils";
import { bulkRecallStatus } from "../../_actions/clinical";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Recalls", robots: { index: false, follow: false } };
const WINDOWS = [{ id: "week", label: "Due in 7 days", days: 7 }, { id: "month", label: "Due in 30 days", days: 30 }, { id: "all", label: "All open", days: 3650 }] as const;

export default async function RecallsPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const s = await requireStaff();
  const sp = await searchParams;
  if (!can(s.role, "patients.view")) return <Denied what="recalls" />;
  const w = WINDOWS.find((x) => x.id === sp.w) ?? WINDOWS[0];
  const today = istDayKey(new Date());
  const rows = await db().select({ r: schema.recalls, name: schema.patients.name, code: schema.patients.code, phone: schema.patients.phone })
    .from(schema.recalls).innerJoin(schema.patients, eq(schema.patients.id, schema.recalls.patientId))
    .where(and(inArray(schema.recalls.status, ["due", "contacted"]), lte(schema.recalls.dueOn, addDays(today, w.days)), patientScope(s)))
    .orderBy(asc(schema.recalls.dueOn)).limit(500);
  const edit = can(s.role, "patients.edit");
  return (
    <>
      <PageHead eyebrow="Patients" title="Recalls" sub="Patients due back for a check-up or review. Overdue ones come first." />
      <nav className="tabs" aria-label="Recall window">{WINDOWS.map((x) => <Link key={x.id} href={`/admin/recalls?w=${x.id}`} aria-current={x.id === w.id ? "page" : undefined}>{x.label}</Link>)}</nav>
      <section className="card stack" aria-label="Recall list">
        {rows.length === 0 ? <Empty title="Nobody is due">Add recalls from a patient&apos;s record.</Empty> : (
          <ActionForm action={bulkRecallStatus} success="Recalls updated." label="Update recalls">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Recalls">
              <table className="table">
                <thead><tr>{edit && <th scope="col"><span className="sr-only">Select</span></th>}<th scope="col">Due</th><th scope="col">Patient</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col">Contact</th></tr></thead>
                <tbody>{rows.map(({ r, name, code, phone }) => {
                  const st = dueState(r.dueOn, today);
                  return (
                    <tr key={r.id}>
                      {edit && <td><input type="checkbox" name="ids" value={r.id} aria-label={`Select ${name}`} /></td>}
                      <td>{formatIstDate(`${r.dueOn}T00:00:00+05:30`)} {st === "overdue" ? <Pill tone="error" icon="!">Overdue</Pill> : st === "today" ? <Pill tone="warning" icon="•">Today</Pill> : null}</td>
                      <td><Link className="strong" href={`/admin/patients/${r.patientId}#recall-h`}>{name}</Link> <span className="meta">{code}</span></td>
                      <td>{r.reason}</td>
                      <td>{RECALL_STATUSES.find((x) => x.id === r.status)?.label}</td>
                      <td>{phone ? <span className="row"><a href={`tel:${phone}`}>Call</a><a href={waLink(phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>{can(s.role, "appointments.edit") && <Link href={`/admin/appointments/new?patient=${r.patientId}`}>Book</Link>}</span> : <span className="meta">No phone</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {edit && <div className="row"><label className="field"><span>Mark selected as</span><select name="status" defaultValue="contacted">{RECALL_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label><button className="btn">Update selected</button></div>}
          </ActionForm>
        )}
      </section>
    </>
  );
}
