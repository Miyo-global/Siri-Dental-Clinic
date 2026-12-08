import Link from "next/link";
import { and, desc, eq, ilike, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, usesBlog } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { bulkPosts } from "../../_actions/posts";
import { deleteView, saveView } from "../../_actions/admin";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead, STATUS, StatusBadge } from "../../_components/ui";

export const metadata = { title: "All posts", robots: { index: false, follow: false } };

const { posts, categories, authors, settings } = schema;
const PER = 20;
type SP = { q?: string; status?: string; category?: string; author?: string; page?: string };

export default async function PostsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const conds: SQL[] = [];
  if (sp.q) conds.push(ilike(posts.title, `%${sp.q.replace(/[%_]/g, "")}%`));
  if (sp.status && sp.status in STATUS) conds.push(eq(posts.status, sp.status as "draft"));
  if (Number(sp.category)) conds.push(eq(posts.categoryId, Number(sp.category)));
  if (Number(sp.author)) conds.push(eq(posts.authorId, Number(sp.author)));
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ n }], cats, auths, [views]] = await Promise.all([
    db().select({ id: posts.id, title: posts.title, slug: posts.slug, status: posts.status, updatedAt: posts.updatedAt, seoScore: posts.seoScore, cat: categories.name, author: authors.name })
      .from(posts).leftJoin(categories, eq(categories.id, posts.categoryId)).leftJoin(authors, eq(authors.id, posts.authorId))
      .where(where).orderBy(desc(posts.updatedAt)).limit(PER).offset((page - 1) * PER),
    db().select({ n: sql<number>`count(*)::int` }).from(posts).where(where),
    db().select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.name),
    db().select({ id: authors.id, name: authors.name }).from(authors).orderBy(authors.name),
    db().select().from(settings).where(eq(settings.key, `views:${s.userId}`)),
  ]);
  const saved = (views?.value as { name: string; query: string }[]) || [];
  const pages = Math.max(1, Math.ceil(n / PER));
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const pageHref = (p: number) => `/admin/posts?${qs ? `${qs}&` : ""}page=${p}`;
  // Status quick filters keep every other filter and drop the page number.
  const statusHref = (st: string) => {
    const q = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page" && k !== "status") as [string, string][]);
    if (st) q.set("status", st);
    const str = q.toString();
    return str ? `/admin/posts?${str}` : "/admin/posts";
  };
  const curStatus = sp.status && sp.status in STATUS ? sp.status : "";
  const bulk = [
    can(s.role, "post.unpublish") && <option key="a" value="archive">Archive</option>,
    can(s.role, "post.edit_any") && <option key="d" value="draft">Move to draft</option>,
    can(s.role, "post.delete") && <option key="x" value="delete">Delete</option>,
  ].filter(Boolean);

  return (
    <div className="studio studio-list">
      <PageHead eyebrow="Blog studio" title="All posts" sub={`${n} post${n === 1 ? "" : "s"}`} actions={<Link href="/admin/posts/new" className="btn primary">New post</Link>} />
      <nav className="studio-status" aria-label="Filter by status">
        {[["", "All"], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])].map(([k, label]) => (
          <Link key={k || "all"} href={statusHref(k)} aria-current={curStatus === k ? "page" : undefined}>
            {k && <span aria-hidden className={`studio-dot tone-${STATUS[k].tone}`} />}{label}
          </Link>
        ))}
      </nav>
      <form className="filters card studio-filters" role="search" aria-label="Filter posts">
        <label className="field"><span>Search titles</span><input name="q" type="search" defaultValue={sp.q} /></label>
        <label className="field"><span>Status</span>
          <select name="status" defaultValue={sp.status || ""}><option value="">Any</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        </label>
        <label className="field"><span>Category</span>
          <select name="category" defaultValue={sp.category || ""}><option value="">Any</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
        <label className="field"><span>Author</span>
          <select name="author" defaultValue={sp.author || ""}><option value="">Any</option>{auths.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </label>
        <button className="btn">Apply</button>
        {qs && <Link className="btn ghost" href="/admin/posts">Clear</Link>}
      </form>
      {(saved.length > 0 || qs) && <div className="views">
        <span className="eyebrow">Saved views</span>
        {saved.map((v) => (
          <span key={v.name} className="chip">
            <Link href={`/admin/posts?${v.query}`}>{v.name}</Link>
            <ActionForm action={deleteView} success="View removed." className="inline"><input type="hidden" name="name" value={v.name} /><button className="x" aria-label={`Remove view ${v.name}`}>×</button></ActionForm>
          </span>
        ))}
        {qs && (
          <ActionForm action={saveView} success="View saved." className="inline">
            <input type="hidden" name="query" value={qs} />
            <label className="sr-only" htmlFor="view-name">View name</label>
            <input id="view-name" name="name" placeholder="Name this view" required className="sm" />
            <button className="btn sm">Save view</button>
          </ActionForm>
        )}
      </div>}
      {rows.length === 0 ? (
        qs || n > 0 ? (
          <div className="card"><Empty title="No posts match these filters">Try a different status or search, or <Link href="/admin/posts">clear the filters</Link>.</Empty></div>
        ) : (
          <section className="card studio-empty" aria-labelledby="studio-empty-h">
            <p className="eyebrow">Blog studio</p>
            <h2 id="studio-empty-h">No posts yet</h2>
            <p className="sub">Articles you write here go to a medical reviewer before they appear on the clinic&apos;s blog. Once a post has a title, it saves on its own every few seconds.</p>
            <ol className="studio-steps">
              <li><strong>Write</strong><span>Add a title, the article and a cover image.</span></li>
              <li><strong>Review</strong><span>Send it to review. A medical reviewer checks the facts.</span></li>
              <li><strong>Publish</strong><span>An editor publishes it now or schedules a date.</span></li>
            </ol>
            <p><Link href="/admin/posts/new" className="btn primary">Write the first post</Link></p>
          </section>
        )
      ) : (
        <ActionForm action={bulkPosts} success="Done." confirm="Apply this action to the selected posts?">
          {bulk.length > 0 && (
            <div className="bulk">
              <label className="field inline"><span>With selected</span><select name="op" required defaultValue=""><option value="" disabled>Choose</option>{bulk}</select></label>
              <button className="btn sm">Apply</button>
            </div>
          )}
          <div className="table-wrap card flush">
            <table className="table studio-table">
              <thead><tr>{bulk.length > 0 && <th scope="col"><span className="sr-only">Select</span></th>}<th scope="col">Title</th><th scope="col">Status</th><th scope="col">Category</th><th scope="col">Author</th><th scope="col">SEO</th><th scope="col">Updated</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    {bulk.length > 0 && <td><input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.title}`} /></td>}
                    <td className="studio-title"><Link href={`/admin/posts/${r.id}`} className="strong">{r.title}</Link><div className="meta">/blogs/{r.slug}</div></td>
                    <td data-label="Status"><StatusBadge status={r.status} /></td>
                    <td data-label="Category">{r.cat || <span className="meta">None</span>}</td>
                    <td data-label="Author">{r.author || <span className="meta">None</span>}</td>
                    <td data-label="SEO"><span className={`score ${r.seoScore >= 80 ? "good" : "low"}`}><span className="sr-only">SEO score </span>{r.seoScore}</span></td>
                    <td data-label="Updated" className="meta">{formatIst(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ActionForm>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn sm" href={pageHref(page - 1)}>Previous</Link> : <span />}
          <span className="meta">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn sm" href={pageHref(page + 1)}>Next</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
