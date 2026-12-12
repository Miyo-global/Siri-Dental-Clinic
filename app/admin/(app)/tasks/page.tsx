import Link from "next/link";
import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { addTask, toggleTask } from "../../_actions/ops";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Tasks", robots: { index: false, follow: false } };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "crm.view")) return <Denied what="tasks" />;
  const showDone = (await searchParams).done === "1";
  const t = schema.tasks;
  const everyone = can(s.role, "users.manage");
  const [rows, staff] = await Promise.all([
    db().select({ t, who: schema.user.name, patient: schema.patients.name, late: sql<boolean>`${t.dueAt} < now()` }).from(t).leftJoin(schema.user, eq(schema.user.id, t.assignedTo)).leftJoin(schema.patients, eq(schema.patients.id, t.patientId))
      .where(and(eq(t.done, showDone), everyone ? undefined : or(eq(t.assignedTo, s.userId), sql`${t.assignedTo} is null`)))
      .orderBy(showDone ? desc(t.createdAt) : asc(sql`coalesce(${t.dueAt}, now() + interval '100 years')`)).limit(300),
    everyone ? db().select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(eq(schema.user.active, true)).orderBy(asc(schema.user.name)) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHead eyebrow="Work" title="Tasks" sub={everyone ? "Everyone's tasks." : "Your tasks and unassigned ones."} />
      <nav className="tabs" aria-label="Task filter"><Link href="/admin/tasks" aria-current={!showDone ? "page" : undefined}>Open</Link><Link href="/admin/tasks?done=1" aria-current={showDone ? "page" : undefined}>Done</Link></nav>
      <section className="card stack" aria-label="Task list">
        {rows.length === 0 ? <Empty title={showDone ? "Nothing done yet" : "No open tasks"} /> : (
          <ul className="list">{rows.map(({ t: x, who, patient, late }) => (
            <li key={x.id}>
              <span className="stack"><span><strong>{x.title}</strong>{late && !x.done ? <> <Pill tone="error" icon="!">Overdue</Pill></> : null}</span>
                <span className="meta">{x.dueAt ? `Due ${formatIst(x.dueAt)}` : "No due date"}{who ? ` · ${who}` : ""}{patient && x.patientId ? <> · <Link href={`/admin/patients/${x.patientId}`}>{patient}</Link></> : null}</span></span>
              <ActionForm action={toggleTask} className="inline" success={x.done ? "Task reopened." : "Task done."}><input type="hidden" name="id" value={x.id} /><button className="btn sm">{x.done ? "Reopen" : "Mark done"}<span className="sr-only">: {x.title}</span></button></ActionForm>
            </li>
          ))}</ul>
        )}
      </section>
      <section className="card stack" aria-labelledby="tk-h">
        <h2 id="tk-h">Add a task</h2>
        <ActionForm action={addTask} success="Task added." reset label="Add task">
          <div className="form-grid">
            <label className="field span-2"><span>Task</span><input name="title" required maxLength={200} placeholder="Call back about the crown estimate" /></label>
            <label className="field"><span>Due (IST)</span><input type="datetime-local" name="due" /></label>
            {everyone && <label className="field"><span>Assign to</span><select name="assignedTo" defaultValue={s.userId}>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
          </div>
          <div><button className="btn primary">Add task</button></div>
        </ActionForm>
      </section>
    </>
  );
}
