import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { can, canEditPost, usesBlog } from "@/lib/permissions";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { moveToDraft, publishPost, submitForReview, unpublishPost, unschedulePost } from "../../_actions/posts";
import { ActionForm } from "../../_components/ActionForm";
import { Denied, PageHead, STATUS } from "../../_components/ui";

export const metadata = { title: "Workflow", robots: { index: false, follow: false } };

const COLS = ["draft", "in_review", "approved", "scheduled", "published"] as const;
const { posts } = schema;

function Btn({ action, id, label, success, confirm }: { action: (fd: FormData) => Promise<{ ok: true } | { ok: false; error: string }>; id: number; label: string; success: string; confirm?: string }) {
  return (
    <ActionForm action={action} success={success} confirm={confirm} className="inline">
      <input type="hidden" name="id" value={id} />
      <button className="btn sm">{label}</button>
    </ActionForm>
  );
}

export default async function Workflow() {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const rows = await db().select({ id: posts.id, title: posts.title, status: posts.status, createdBy: posts.createdBy, updatedAt: posts.updatedAt, scheduledFor: posts.scheduledFor })
    .from(posts).where(inArray(posts.status, [...COLS])).orderBy(desc(posts.updatedAt)).limit(300);
  const pub = can(s.role, "post.publish");
  return (
    <>
      <PageHead eyebrow="Pipeline" title="Workflow board" sub="Move posts forward one step at a time. Buttons only appear when your role allows the step." />
      <div className="kanban">
        {COLS.map((col) => {
          const items = rows.filter((r) => r.status === col);
          return (
            <section key={col} className="col" aria-labelledby={`col-${col}`}>
              <h2 id={`col-${col}`}><span aria-hidden>{STATUS[col].icon}</span> {STATUS[col].label} <span className="count">{items.length}</span></h2>
              <ul>
                {items.map((p) => {
                  const mine = canEditPost(s.role, s.userId, p.createdBy);
                  return (
                    <li key={p.id} className="kcard">
                      <Link href={`/admin/posts/${p.id}`} className="strong">{p.title}</Link>
                      <span className="meta">{col === "scheduled" ? `Goes live ${formatIst(p.scheduledFor)}` : `Updated ${formatIst(p.updatedAt)}`}</span>
                      <div className="row">
                        {col === "draft" && mine && can(s.role, "post.submit") && <Btn action={submitForReview} id={p.id} label="Send to review" success="Sent for review." />}
                        {col === "in_review" && can(s.role, "post.review") && <Link className="btn sm" href={`/admin/review#post-${p.id}`}>Review</Link>}
                        {col === "in_review" && mine && <Btn action={moveToDraft} id={p.id} label="Back to draft" success="Moved to draft." />}
                        {col === "approved" && pub && <Btn action={publishPost} id={p.id} label="Publish" success="Published." confirm="Publish this post now?" />}
                        {col === "approved" && can(s.role, "post.schedule") && <Link className="btn sm" href={`/admin/posts/${p.id}#publish`}>Schedule</Link>}
                        {col === "scheduled" && pub && <Btn action={publishPost} id={p.id} label="Publish now" success="Published." confirm="Publish this post now?" />}
                        {col === "scheduled" && can(s.role, "post.schedule") && <Btn action={unschedulePost} id={p.id} label="Unschedule" success="Back to approved." />}
                        {col === "published" && can(s.role, "post.unpublish") && <Btn action={unpublishPost} id={p.id} label="Unpublish" success="Unpublished." confirm="Take this post offline? Readers will no longer see it." />}
                      </div>
                    </li>
                  );
                })}
                {!items.length && <li className="meta empty-col">Nothing here</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
