import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { canEditPost, usesBlog } from "@/lib/permissions";
import { stripHtml } from "@/lib/text";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { diffWords } from "@/lib/admin/diff";
import { formatIst } from "@/lib/admin/ist";
import { loadPost } from "@/lib/admin/publishing";
import { restoreRevision } from "../../../../_actions/posts";
import { ActionForm } from "../../../../_components/ActionForm";
import { Denied, Empty, PageHead } from "../../../../_components/ui";

export const metadata = { title: "Version history", robots: { index: false, follow: false } };

const blockText = (html: string) => stripHtml(html.replace(/<\/(p|h2|h3|li|blockquote|tr)>/gi, "\n$&")).replace(/ ?\n ?/g, "\n");

export default async function History({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> }) {
  const s = await requireStaff();
  if (!usesBlog(s.role)) return <Denied what="the blog studio" />;
  const id = pgId((await params).id);
  const p = Number.isInteger(id) && id > 0 ? await loadPost(id) : null;
  if (!p) notFound();
  if (!canEditPost(s.role, s.userId, p.createdBy)) return <Denied what="this history" />;
  const revs = await db().select({ id: schema.revisions.id, title: schema.revisions.title, note: schema.revisions.note, createdAt: schema.revisions.createdAt, bodyHtml: schema.revisions.bodyHtml, who: schema.user.name })
    .from(schema.revisions).leftJoin(schema.user, eq(schema.user.id, schema.revisions.authorUserId))
    .where(eq(schema.revisions.postId, id)).orderBy(desc(schema.revisions.createdAt)).limit(100);
  const revParam = Number((await searchParams).rev);
  const sel = revs.find((r) => r.id === revParam) ?? revs[0];
  const parts = sel ? diffWords(`${sel.title}\n\n${blockText(sel.bodyHtml)}`, `${p.title}\n\n${blockText(p.bodyHtml)}`) : [];
  const changed = parts.some((x) => x.type !== "same");
  return (
    <div className="studio studio-history">
      <PageHead eyebrow="Version history" title={p.title}
        sub={revs.length ? `${revs.length === 100 ? "The latest 100" : revs.length} saved version${revs.length === 1 ? "" : "s"}. Pick one to compare it with the current text.` : undefined}
        actions={<><Link className="btn" href={`/admin/posts/${id}`}>Back to editor</Link><Link className="btn ghost" href={`/admin/posts/${id}/preview`}>Preview</Link></>} />
      {!revs.length ? <div className="card"><Empty title="No saved versions yet">Versions are kept every few minutes while you write, and each time you press Save.</Empty></div> : (
        <div className="history">
          <nav className="card versions" aria-label="Versions">
            <ol>
              {revs.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/posts/${id}/history?rev=${r.id}`} aria-current={r.id === sel?.id ? "true" : undefined}>
                    <strong>{formatIst(r.createdAt)}</strong>
                    <span className="meta">{r.note || "Saved"} · {r.who || "Unknown"}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
          <section className="card studio-diff-card">
            <div className="row between">
              <div>
                <h2>Changes since this version</h2>
                {sel && <p className="meta">{formatIst(sel.createdAt)} · {sel.who || "Unknown"}</p>}
              </div>
              {sel && (
                <ActionForm action={restoreRevision} success="Version restored." confirm="Restore this version? The current text is saved as a version first." redirectTo={`/admin/posts/${id}`}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="revisionId" value={sel.id} />
                  <button className="btn primary">Restore this version</button>
                </ActionForm>
              )}
            </div>
            <p className="legend meta"><span className="d-add">Added since</span> <span className="d-del">Removed since</span></p>
            {changed ? (
              <div className="diff">{parts.map((x, i) => x.type === "same" ? <span key={i}>{x.text}</span> : x.type === "add" ? <ins key={i}>{x.text}</ins> : <del key={i}>{x.text}</del>)}</div>
            ) : <p className="meta">The current text matches this version.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
