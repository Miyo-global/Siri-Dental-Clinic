import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { EVENT_LABEL } from "@/lib/crm/automation-rules";
import type { CrmEvent } from "@/lib/crm/events";
import { setAutomationActive } from "../../_actions/automations";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Automations", robots: { index: false, follow: false } };

export default async function Automations() {
  const s = await requireStaff();
  if (!can(s.role, "automations.manage")) return <Denied what="automations" />;
  const { automations: a, automationRuns: r } = schema;
  const rows = await db().select({
    id: a.id, name: a.name, trigger: a.trigger, active: a.active, runCount: a.runCount,
    lastRun: sql<Date | null>`(select max(${r.createdAt}) from ${r} where ${r.automationId} = ${a.id})`.mapWith((v) => (v ? new Date(v) : null)),
  }).from(a).orderBy(desc(a.active), desc(a.updatedAt));

  return (
    <>
      <PageHead eyebrow="CRM" title="Automations" sub="Simple rules: when something happens, do something. For example, thank every new website lead on WhatsApp."
        actions={<Link className="btn primary" href="/admin/automations/new">New automation</Link>} />
      <section className="card flush">
        {!rows.length ? (
          <Empty title="No automations yet"><p>Start from a template on the <Link href="/admin/automations/new">new automation</Link> page.</p></Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Name</th><th scope="col">When</th><th scope="col">Status</th><th scope="col" className="num">Runs</th><th scope="col">Last run</th></tr></thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td><Link href={`/admin/automations/${x.id}`}><strong>{x.name}</strong></Link></td>
                    <td>{EVENT_LABEL[x.trigger as CrmEvent] ?? x.trigger}</td>
                    <td>
                      <ActionForm action={setAutomationActive} success={x.active ? "Automation paused." : "Automation turned on."} className="inline">
                        <input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={x.active ? "0" : "1"} />
                        {x.active ? <Pill tone="success" icon="●">On</Pill> : <Pill tone="neutral" icon="○">Paused</Pill>}
                        <button className="btn sm" aria-label={`${x.active ? "Pause" : "Turn on"} ${x.name}`}>{x.active ? "Pause" : "Turn on"}</button>
                      </ActionForm>
                    </td>
                    <td className="num">{x.runCount}</td>
                    <td>{x.lastRun ? formatIst(x.lastRun) : <span className="meta">Never</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
