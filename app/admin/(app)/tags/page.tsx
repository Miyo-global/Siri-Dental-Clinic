import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, usesBlog } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { deleteTag, mergeTags, saveTag } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Tags", robots: { index: false, follow: false } };

export default async function Tags() {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const manage = can(s.role, "taxonomy.manage");
  const rows = await db().select({ t: schema.tags, n: sql<number>`(select count(*)::int from post_tags where post_tags.tag_id = ${schema.tags.id})` })
    .from(schema.tags).orderBy(schema.tags.name);
  return (
    <>
      <PageHead eyebrow="Taxonomy" title="Tags" sub="Writers can add tags in the editor. Tidy them up here." />
      {manage && (
        <div className="grid-2">
          <section className="card">
            <h2>New tag</h2>
            <ActionForm action={saveTag} success="Tag created." reset>
              <label className="field"><span>Name</span><input name="name" required /></label>
              <button className="btn primary">Create tag</button>
            </ActionForm>
          </section>
          <section className="card">
            <h2>Merge tags</h2>
            <ActionForm action={mergeTags} success="Tags merged." confirm="Merge these tags? The first tag will be removed and its page will redirect.">
              <label className="field"><span>Merge this tag</span><select name="from" required defaultValue=""><option value="" disabled>Choose</option>{rows.map(({ t }) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <label className="field"><span>Into this tag</span><select name="into" required defaultValue=""><option value="" disabled>Choose</option>{rows.map(({ t }) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <button className="btn">Merge</button>
            </ActionForm>
          </section>
        </div>
      )}
      {!rows.length ? <div className="card"><Empty title="No tags yet" /></div> : (
        <div className="table-wrap card flush">
          <table className="table">
            <thead><tr><th scope="col">Tag</th><th scope="col">Posts</th>{manage && <th scope="col">Rename</th>}{manage && <th scope="col"><span className="sr-only">Delete</span></th>}</tr></thead>
            <tbody>
              {rows.map(({ t, n }) => (
                <tr key={t.id}>
                  <td><strong>{t.name}</strong><div className="meta">/blogs/tag/{t.slug}</div></td>
                  <td>{n}</td>
                  {manage && (
                    <td>
                      <ActionForm action={saveTag} success="Tag renamed." className="inline">
                        <input type="hidden" name="id" value={t.id} />
                        <label className="sr-only" htmlFor={`tn-${t.id}`}>Name</label><input id={`tn-${t.id}`} name="name" defaultValue={t.name} required className="sm" />
                        <label className="sr-only" htmlFor={`ts-${t.id}`}>Slug</label><input id={`ts-${t.id}`} name="slug" defaultValue={t.slug} required className="sm" />
                        <button className="btn sm">Save</button>
                      </ActionForm>
                    </td>
                  )}
                  {manage && <td><ActionForm action={deleteTag} success="Tag deleted." confirm={`Delete ${t.name}?`} className="inline"><input type="hidden" name="id" value={t.id} /><button className="btn sm danger">Delete</button></ActionForm></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
