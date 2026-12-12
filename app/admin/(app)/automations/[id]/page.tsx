import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import type { CrmEvent } from "@/lib/crm/events";
import { deleteAutomation } from "../../../_actions/automations";
import { ActionForm } from "../../../_components/ActionForm";
import { Denied, PageHead, Pill } from "../../../_components/ui";
import { Builder } from "../Builder";

export const metadata = { title: "Automation", robots: { index: false, follow: false } };

const TONE = { success: "success", partial: "warning", failed: "error", skipped: "neutral" } as const;

export default async function AutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "automations.manage")) return <Denied what="automations" />;
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const { automations, automationRuns, user } = schema;
  const [[rule], staff, runs] = await Promise.all([
    db().select().from(automations).where(eq(automations.id, id)),
    db().select({ id: user.id, name: user.name }).from(user).where(eq(user.active, true)).orderBy(asc(user.name)),
    db().select().from(automationRuns).where(eq(automationRuns.automationId, id)).orderBy(desc(automationRuns.createdAt)).limit(25),
  ]);
  if (!rule) notFound();

  return (
    <>
      <PageHead eyebrow="Automations" title={rule.name} sub={<>Ran {rule.runCount} times · <Link href="/admin/automations">Back to automations</Link></>}
        actions={
          <ActionForm action={deleteAutomation} confirm={`Delete "${rule.name}"? Its run history goes too.`} success="Automation deleted." redirectTo="/admin/automations" className="inline">
            <input type="hidden" name="id" value={rule.id} /><button className="btn danger">Delete</button>
          </ActionForm>
        } />
      <Builder initial={{ id: rule.id, name: rule.name, trigger: rule.trigger as CrmEvent, active: rule.active, conditions: rule.conditions, actions: rule.actions }} staff={staff} />

      <section className="card flush">
        <h2 style={{ padding: "16px 16px 0" }}>Recent runs</h2>
        {!runs.length ? <p className="meta" style={{ padding: 16 }}>No runs yet.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">When</th><th scope="col">Status</th><th scope="col">Record</th><th scope="col">What happened</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td>{formatIst(r.createdAt)}</td>
                    <td><Pill tone={TONE[r.status as keyof typeof TONE] ?? "neutral"} icon="•">{r.status}</Pill></td>
                    <td>{r.entityId ? `${r.event.split(".")[0]} #${r.entityId}` : "None"}</td>
                    <td><ul className="list">{r.log.map((l, i) => <li key={i}><strong>{l.result}</strong>: {l.action}{l.detail ? <span className="meta"> ({l.detail})</span> : null}</li>)}</ul></td>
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
