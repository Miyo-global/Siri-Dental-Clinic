import { eq, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import { hydrate } from "../content";
import { revalidatePost } from "../revalidate";
import { publishBlockers } from "../seo-score";

const { posts } = schema;
export type PostRow = typeof posts.$inferSelect;

export async function loadPost(id: number): Promise<PostRow | null> {
  const [p] = await db().select().from(posts).where(eq(posts.id, id));
  return p ?? null;
}

export const blockersFor = (p: PostRow) => publishBlockers({ ...p, bodyHtml: p.bodyHtml });

export async function revalidateFor(p: PostRow, oldSlug?: string | null) {
  try {
    const h = await hydrate(p);
    revalidatePost({
      slug: p.slug, oldSlug, categorySlug: h.category?.slug,
      tagSlugs: h.tags.map((t) => t.slug),
      authorSlugs: [h.author?.slug, h.reviewer?.slug].filter(Boolean) as string[],
    });
  } catch (e) {
    console.error("[revalidate]", e);
  }
}

export async function setStatusMany(ids: number[], status: PostRow["status"]) {
  if (!ids.length) return;
  await db().update(posts).set({ status, updatedAt: new Date() }).where(inArray(posts.id, ids));
}
