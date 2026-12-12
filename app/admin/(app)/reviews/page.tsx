import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIstDate } from "@/lib/admin/ist";
import { REVIEW_SOURCES, REVIEW_STATUSES } from "@/lib/crm/clinical";
import { addReview, setReviewStatus } from "../../_actions/ops";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../_components/ui";

export const metadata = { title: "Reviews", robots: { index: false, follow: false } };
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

export default async function ReviewsPage() {
  const s = await requireStaff();
  if (!can(s.role, "leads.view")) return <Denied what="reviews" />;
  const edit = can(s.role, "leads.edit");
  const rows = await db().select().from(schema.reviews).orderBy(desc(schema.reviews.createdAt)).limit(500);
  const avg = rows.length ? rows.reduce((a, r) => a + r.rating, 0) / rows.length : 0;
  return (
    <>
      <PageHead eyebrow="Growth" title="Reviews" sub={rows.length ? `Average ${avg.toFixed(1)} out of 5 from ${rows.length} ${rows.length === 1 ? "review" : "reviews"}.` : "Track Google, Practo and in-clinic reviews and follow up on low ratings."} />
      <section className="card stack" aria-label="Review list">
        {rows.length === 0 ? <Empty title="No reviews logged yet" /> : (
          <ul className="list">{rows.map((r) => (
            <li key={r.id}>
              <span className="stack"><span><strong>{r.name}</strong> <span aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span> <span className="meta">{REVIEW_SOURCES.find((x) => x.id === r.source)?.label} · {formatIstDate(r.createdAt)}</span></span>{r.body && <span>{r.body}</span>}</span>
              {edit ? (
                <ActionForm action={setReviewStatus} className="inline" success="Updated."><input type="hidden" name="id" value={r.id} /><label className="sr-only" htmlFor={`rv-${r.id}`}>Status of review by {r.name}</label><select id={`rv-${r.id}`} name="status" defaultValue={r.status} className="sm">{REVIEW_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select><button className="btn sm">Save</button></ActionForm>
              ) : <span className="meta">{REVIEW_STATUSES.find((x) => x.id === r.status)?.label}</span>}
            </li>
          ))}</ul>
        )}
      </section>
      {edit && (
        <section className="card stack" aria-labelledby="rv-h">
          <h2 id="rv-h">Log a review</h2>
          <ActionForm action={addReview} success="Review logged." reset label="Log review">
            <div className="form-grid">
              <label className="field"><span>Name</span><input name="name" required maxLength={120} /></label>
              <label className="field"><span>Rating</span><select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}</select></label>
              <label className="field"><span>Where</span><select name="source">{REVIEW_SOURCES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
              <label className="field span-2"><span>Review text</span><textarea name="body" rows={3} maxLength={2000} /></label>
            </div>
            <div><button className="btn primary">Log review</button></div>
          </ActionForm>
        </section>
      )}
    </>
  );
}
