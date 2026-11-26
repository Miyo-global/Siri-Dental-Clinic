import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate } from "@/lib/admin/ist";
import { deleteRedirect, saveRedirect } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, Pill } from "../../_components/ui";

export const metadata = { title: "Redirects", robots: { index: false, follow: false } };

const CodeSelect = ({ v = 301 }: { v?: number }) => (
  <select name="code" defaultValue={v} aria-label="Redirect type">
    <option value={301}>301 permanent</option><option value={308}>308 permanent</option>
    <option value={302}>302 temporary</option><option value={307}>307 temporary</option>
  </select>
);

export default async function Redirects() {
  const s = await requireStaff();
  if (!can(s.role, "redirects.manage")) return <Denied what="redirects" />;
  const rows = await db().select().from(schema.redirects).orderBy(desc(schema.redirects.createdAt));
  return (
    <>
      <PageHead eyebrow="SEO" title="Redirects" sub="Slug changes on live posts add redirects automatically. Add others here. Paths start with /." />
      <section className="card">
        <h2>New redirect</h2>
        <ActionForm action={saveRedirect} success="Redirect added." reset className="row-form">
          <label className="field"><span>From</span><input name="from" required pattern="/.*" placeholder="/blogs/old-slug" /></label>
          <label className="field"><span>To</span><input name="to" required placeholder="/blogs/new-slug" /></label>
          <label className="field"><span>Type</span><CodeSelect /></label>
          <button className="btn primary">Add redirect</button>
        </ActionForm>
      </section>
      {!rows.length ? <div className="card"><Empty title="No redirects yet" /></div> : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">From, to and type</th><th scope="col">Source</th><th scope="col">Added</th><th scope="col"><span className="sr-only">Delete</span></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <ActionForm action={saveRedirect} success="Redirect updated." className="inline">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="from" defaultValue={r.from} aria-label="From" required className="sm" />
                      <span aria-hidden>→</span>
                      <input name="to" defaultValue={r.to} aria-label="To" required className="sm" />
                      <CodeSelect v={r.code} />
                      <button className="btn sm">Save</button>
                    </ActionForm>
                  </td>
                  <td>{r.auto ? <Pill tone="info" icon="↻">Automatic</Pill> : <Pill tone="neutral" icon="✎">Manual</Pill>}</td>
                  <td className="meta">{formatIstDate(r.createdAt)}</td>
                  <td><ActionForm action={deleteRedirect} success="Redirect deleted." confirm={`Delete redirect from ${r.from}?`} className="inline"><input type="hidden" name="id" value={r.id} /><button className="btn sm danger">Delete</button></ActionForm></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
