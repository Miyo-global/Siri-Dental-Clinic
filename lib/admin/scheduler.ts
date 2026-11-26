import { and, eq, lte, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { audit } from "../audit";
import { blockersFor, revalidateFor } from "./publishing";

const { posts } = schema;

export async function publishDueScheduled(): Promise<{ published: number[]; blocked: number[] }> {
  const due = await db().select().from(posts)
    .where(and(eq(posts.status, "scheduled"), lte(posts.scheduledFor, sql`now()`)));
  const published: number[] = [];
  const blocked: number[] = [];
  for (const p of due) {
    const reasons = blockersFor(p);
    if (reasons.length) {
      await db().update(posts).set({ status: "approved", scheduledFor: null, updatedAt: new Date() }).where(eq(posts.id, p.id));
      await audit(null, "post.schedule_blocked", "post", p.id, { reasons });
      blocked.push(p.id);
      continue;
    }
    const now = new Date();
    const [row] = await db().update(posts)
      .set({ status: "published", publishedAt: p.publishedAt ?? now, scheduledFor: null, updatedAt: now })
      .where(and(eq(posts.id, p.id), eq(posts.status, "scheduled")))
      .returning();
    if (!row) continue;
    await revalidateFor(row);
    await audit(null, "post.publish_scheduled", "post", p.id, { slug: p.slug });
    published.push(p.id);
  }
  return { published, blocked };
}
