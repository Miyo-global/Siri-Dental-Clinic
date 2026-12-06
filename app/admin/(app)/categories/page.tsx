import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, usesBlog } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { deleteCategory, saveCategory } from "../../_actions/content";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead } from "../../_components/ui";

export const metadata = { title: "Categories", robots: { index: false, follow: false } };
type Cat = typeof schema.categories.$inferSelect;

function Fields({ c }: { c?: Cat }) {
  return (
    <div className="form-grid">
      {c && <input type="hidden" name="id" value={c.id} />}
      <label className="field"><span>Name</span><input name="name" defaultValue={c?.name} required /></label>
      <label className="field"><span>Slug</span><input name="slug" defaultValue={c?.slug} placeholder="From name" pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
      <label className="field"><span>Eyebrow</span><input name="eyebrow" defaultValue={c?.eyebrow || ""} /></label>
      <label className="field"><span>Tint</span><input name="tint" type="color" defaultValue={c?.tint || "#9ED6C8"} /></label>
      <label className="field"><span>Sort order</span><input name="sort" type="number" min={0} defaultValue={c?.sort ?? 0} /></label>
      <label className="field span-2"><span>Description</span><textarea name="description" rows={2} defaultValue={c?.description || ""} /></label>
      <label className="field span-2"><span>Intro</span><textarea name="intro" rows={3} defaultValue={c?.intro || ""} /></label>
      <label className="field"><span>SEO title</span><input name="seoTitle" defaultValue={c?.seoTitle || ""} /></label>
      <label className="field"><span>Meta description</span><textarea name="metaDescription" rows={2} defaultValue={c?.metaDescription || ""} /></label>
    </div>
  );
}

export default async function Categories() {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const manage = can(s.role, "taxonomy.manage");
  const rows = await db().select({ c: schema.categories, n: sql<number>`(select count(*)::int from posts where posts.category_id = ${schema.categories.id})` })
    .from(schema.categories).orderBy(schema.categories.sort, schema.categories.name);
  return (
    <>
      <PageHead eyebrow="Taxonomy" title="Categories" sub="Editorial pillars that group posts on the public blog." />
      <div className="stack">
        {rows.map(({ c, n }) => (
          <details key={c.id} className="card">
            <summary><span className="swatch" style={{ background: c.tint || "#9ED6C8" }} aria-hidden /> <strong>{c.name}</strong> <span className="meta">/blogs/category/{c.slug} · {n} posts</span></summary>
            {manage ? (
              <>
                <ActionForm action={saveCategory} success="Category saved."><Fields c={c} /><button className="btn">Save category</button></ActionForm>
                <ActionForm action={deleteCategory} success="Category deleted." confirm={`Delete ${c.name}?`}><input type="hidden" name="id" value={c.id} /><button className="btn sm danger">Delete</button></ActionForm>
              </>
            ) : <p className="sub">{c.description}</p>}
          </details>
        ))}
      </div>
      {manage && (
        <section className="card">
          <h2>New category</h2>
          <ActionForm action={saveCategory} success="Category created." reset><Fields /><button className="btn primary">Create category</button></ActionForm>
        </section>
      )}
    </>
  );
}
