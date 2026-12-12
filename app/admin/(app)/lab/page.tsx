import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate, istDayKey } from "@/lib/admin/ist";
import { patientScope } from "@/lib/crm/scope";
import { rupees } from "@/lib/crm/format";
import { LAB_STATUSES } from "@/lib/crm/clinical";
import { setLabStatus } from "../../_actions/clinical";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Lab work", robots: { index: false, follow: false } };

export default async function LabPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "patients.clinical")) return <Denied what="lab orders" />;
  const all = (await searchParams).all === "1";
  const today = istDayKey(new Date());
  const rows = await db().select({ l: schema.labOrders, name: schema.patients.name }).from(schema.labOrders)
    .innerJoin(schema.patients, eq(schema.patients.id, schema.labOrders.patientId))
    .where(and(all ? undefined : inArray(schema.labOrders.status, ["sent", "received", "redo"]), patientScope(s)))
    .orderBy(asc(schema.labOrders.dueOn)).limit(500);
  return (
    <>
      <PageHead eyebrow="Clinic" title="Lab work" sub="Crowns, bridges, aligners and other work out at labs. Add orders from a patient's record." />
      <nav className="tabs" aria-label="Lab filter"><Link href="/admin/lab" aria-current={!all ? "page" : undefined}>Open</Link><Link href="/admin/lab?all=1" aria-current={all ? "page" : undefined}>All</Link></nav>
      <section className="card stack" aria-label="Lab orders">
        {rows.length === 0 ? <Empty title="No open lab work" /> : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Lab orders table">
            <table className="table">
              <thead><tr><th scope="col">Patient</th><th scope="col">Work</th><th scope="col">Lab</th><th scope="col">Due</th><th scope="col" className="num">Cost</th><th scope="col">Status</th></tr></thead>
              <tbody>{rows.map(({ l, name }) => (
                <tr key={l.id}>
                  <td><Link className="strong" href={`/admin/patients/${l.patientId}#lab-h`}>{name}</Link></td>
                  <td>{l.work}{l.teeth ? <div className="meta">Teeth {l.teeth}</div> : null}</td>
                  <td>{l.lab}</td>
                  <td>{l.dueOn ? formatIstDate(`${l.dueOn}T00:00:00+05:30`) : ""}{l.dueOn && l.dueOn < today && ["sent", "redo"].includes(l.status) ? <> <Pill tone="error" icon="!">Late</Pill></> : null}</td>
                  <td className="num">{rupees(l.costPaise)}</td>
                  <td><ActionForm action={setLabStatus} className="inline" success="Updated."><input type="hidden" name="id" value={l.id} /><label className="sr-only" htmlFor={`l-${l.id}`}>Status of {l.work} for {name}</label><select id={`l-${l.id}`} name="status" defaultValue={l.status} className="sm">{LAB_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select><button className="btn sm">Save</button></ActionForm></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
