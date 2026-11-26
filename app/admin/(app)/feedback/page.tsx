import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { setFeedbackStatus } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Feedback", robots: { index: false, follow: false } };

export default async function Feedback({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireStaff();
  if (!can(s.role, "feedback.view")) return <Denied what="feedback" />;
  const st = (await searchParams).status;
  const rows = await db().select().from(schema.feedback)
    .where(st && ["new", "triaged", "done"].includes(st) ? eq(schema.feedback.status, st) : undefined)
    .orderBy(desc(schema.feedback.createdAt)).limit(200);
  return (
    <>
      <PageHead eyebrow="Beta" title="Feedback" sub="Notes sent from the beta site." />
      <form className="filters card" aria-label="Filter feedback">
        <label className="field"><span>Status</span>
          <select name="status" defaultValue={st || ""}><option value="">Any</option><option value="new">New</option><option value="triaged">Triaged</option><option value="done">Done</option></select>
        </label>
        <button className="btn">Apply</button>
      </form>
      {!rows.length ? <div className="card"><Empty title="No feedback here" /></div> : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">Message</th><th scope="col">Page</th><th scope="col">From</th><th scope="col">Received</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.id}>
                  <td className="msg">{f.message}</td>
                  <td><code>{f.page}</code></td>
                  <td>{f.email || <span className="meta">Anonymous</span>}</td>
                  <td className="meta">{formatIst(f.createdAt)}</td>
                  <td>
                    <ActionForm action={setFeedbackStatus} success="Status updated." className="inline">
                      <input type="hidden" name="id" value={f.id} />
                      <select name="status" defaultValue={f.status} aria-label="Status"><option value="new">New</option><option value="triaged">Triaged</option><option value="done">Done</option></select>
                      <button className="btn sm">Set</button>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
