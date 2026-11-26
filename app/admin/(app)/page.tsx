import Link from "next/link";
import { after } from "next/server";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireStaff } from "@/lib/admin/guard";
import { formatIst } from "@/lib/admin/ist";
import { publishDueScheduled } from "@/lib/admin/scheduler";
import { Empty, PageHead, STATUS, StatusBadge } from "../_components/ui";

export const metadata = { title: "Overview", robots: { index: false, follow: false } };

const { posts, auditLog } = schema;

export default async function Overview() {
  const s = await requireStaff();
  after(() => publishDueScheduled().catch((e) => console.error("[scheduler]", e)));
  const [counts, recent, scheduled, review] = await Promise.all([
    db().select({ status: posts.status, n: sql<number>`count(*)::int` }).from(posts).groupBy(posts.status),
    db().select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(10),
    db().select({ id: posts.id, title: posts.title, at: posts.scheduledFor }).from(posts).where(eq(posts.status, "scheduled")).orderBy(asc(posts.scheduledFor)).limit(5),
    db().select({ id: posts.id, title: posts.title, updatedAt: posts.updatedAt }).from(posts).where(eq(posts.status, "in_review")).orderBy(asc(posts.updatedAt)).limit(5),
  ]);
  const by = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  return (
    <>
      <PageHead eyebrow="Editorial console" title={`Welcome back, ${s.name.split(" ")[0]}`} sub="What needs attention across the blog today."
        actions={<Link href="/admin/posts/new" className="btn primary">Create new post</Link>} />
      <section className="stats" aria-label="Posts by status">
        {(["published", "in_review", "scheduled", "approved", "draft"] as const).map((k) => (
          <Link key={k} href={`/admin/posts?status=${k}`} className="card stat">
            <span className="eyebrow">{STATUS[k].label}</span>
            <strong>{by[k] ?? 0}</strong>
            <StatusBadge status={k} />
          </Link>
        ))}
      </section>
      <div className="grid-2">
        <section className="card">
          <h2>Needs your review</h2>
          {review.length ? (
            <ul className="list">
              {review.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/review#post-${p.id}`}>{p.title}</Link>
                  <span className="meta">Waiting since {formatIst(p.updatedAt)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="Nothing waiting">All posts have been reviewed.</Empty>}
        </section>
        <section className="card">
          <h2>Scheduled next</h2>
          {scheduled.length ? (
            <ul className="list">
              {scheduled.map((p) => (
                <li key={p.id}><Link href={`/admin/posts/${p.id}`}>{p.title}</Link><span className="meta">{formatIst(p.at)}</span></li>
              ))}
            </ul>
          ) : <Empty title="Nothing scheduled">Approved posts can be scheduled from the editor.</Empty>}
        </section>
      </div>
      <section className="card">
        <h2>Recent activity</h2>
        {recent.length ? (
          <ul className="list">
            {recent.map((a) => (
              <li key={a.id}>
                <span><code>{a.action}</code> on {a.entity}{a.entityId ? ` #${a.entityId}` : ""}</span>
                <span className="meta">{a.userEmail || "system"} · {formatIst(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty title="No activity yet" />}
      </section>
    </>
  );
}
