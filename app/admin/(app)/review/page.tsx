import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { REVIEW_CHECKLIST } from "@/lib/admin/gate";
import { approvePost, requestChanges } from "../../_actions/posts";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Review queue", robots: { index: false, follow: false } };
const { posts, authors, categories } = schema;

export default async function ReviewQueue() {
  const s = await requireStaff();
  if (!can(s.role, "post.review")) return <Denied what="the review queue" />;
  const [rows, docs] = await Promise.all([
    db().select({ id: posts.id, title: posts.title, deck: posts.deck, updatedAt: posts.updatedAt, reviewerId: posts.reviewerId, checklist: posts.reviewChecklist, seoScore: posts.seoScore, wordCount: posts.wordCount, cat: categories.name, author: authors.name })
      .from(posts).leftJoin(authors, eq(authors.id, posts.authorId)).leftJoin(categories, eq(categories.id, posts.categoryId))
      .where(eq(posts.status, "in_review")).orderBy(asc(posts.updatedAt)),
    db().select({ id: authors.id, name: authors.name, credentials: authors.credentials }).from(authors).orderBy(authors.name),
  ]);
  const canApprove = can(s.role, "post.approve");
  return (
    <>
      <PageHead eyebrow="Medical review" title="Review queue" sub="Check each post for accuracy and tone before it can be published." />
      {!rows.length && <div className="card"><Empty title="Nothing to review">Posts sent for review will appear here.</Empty></div>}
      <div className="stack">
        {rows.map((p) => (
          <article key={p.id} id={`post-${p.id}`} className="card review">
            <header>
              <p className="eyebrow">{p.cat || "Uncategorised"} · submitted {formatIst(p.updatedAt)}</p>
              <h2><Link href={`/admin/posts/${p.id}`}>{p.title}</Link></h2>
              {p.deck && <p className="sub">{p.deck}</p>}
              <p className="meta">By {p.author || "no author"} · {p.wordCount} words · SEO {p.seoScore} · <Link href={`/admin/posts/${p.id}/preview`}>Preview</Link></p>
            </header>
            <div className="grid-2">
              {canApprove && (
                <ActionForm action={approvePost} success="Approved.">
                  <input type="hidden" name="id" value={p.id} />
                  <fieldset className="checklist">
                    <legend>Reviewer checklist</legend>
                    {REVIEW_CHECKLIST.map((c) => (
                      <label key={c.id} className="check"><input type="checkbox" name={`check_${c.id}`} defaultChecked={!!p.checklist?.[c.id]} required /> {c.label}</label>
                    ))}
                  </fieldset>
                  <label className="field"><span>Medical reviewer shown on the post</span>
                    <select name="reviewerId" required defaultValue={p.reviewerId ?? ""}>
                      <option value="" disabled>Choose a dentist</option>
                      {docs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.credentials ? `, ${d.credentials}` : ""}</option>)}
                    </select>
                  </label>
                  <button className="btn primary">Approve</button>
                </ActionForm>
              )}
              <ActionForm action={requestChanges} success="Sent back to the writer." reset>
                <input type="hidden" name="id" value={p.id} />
                <label className="field"><span>What needs to change</span><textarea name="comment" rows={5} required minLength={3} /></label>
                <button className="btn">Request changes</button>
              </ActionForm>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
