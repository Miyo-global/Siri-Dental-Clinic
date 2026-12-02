import { and, desc, eq, ilike, inArray, lte, or, sql, ne } from "drizzle-orm";
import { db, schema } from "./db";

const { posts, categories, authors, tags, postTags } = schema;
export const PAGE_SIZE = 9;
export const TAG_POSTS = "posts";

export type PostCard = {
  id: number; title: string; slug: string; deck: string | null; excerpt: string | null;
  coverImage: string | null; coverAlt: string | null; coverGlyph: string | null;
  readTime: number; publishedAt: Date | null; updatedAt: Date;
  category: { name: string; slug: string; tint: string | null } | null;
  author: { name: string; slug: string } | null;
};

const published = () => and(eq(posts.status, "published"), lte(posts.publishedAt, sql`now()`));

const cardSelect = {
  id: posts.id, title: posts.title, slug: posts.slug, deck: posts.deck, excerpt: posts.excerpt,
  coverImage: posts.coverImage, coverAlt: posts.coverAlt, coverGlyph: posts.coverGlyph,
  readTime: posts.readTime, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt,
  catName: categories.name, catSlug: categories.slug, catTint: categories.tint,
  authorName: authors.name, authorSlug: authors.slug,
};

type Row = { [K in keyof typeof cardSelect]: unknown };
function toCard(r: Row): PostCard {
  return {
    id: r.id as number, title: r.title as string, slug: r.slug as string, deck: r.deck as string | null,
    excerpt: r.excerpt as string | null, coverImage: r.coverImage as string | null, coverAlt: r.coverAlt as string | null,
    coverGlyph: r.coverGlyph as string | null, readTime: r.readTime as number,
    publishedAt: r.publishedAt as Date | null, updatedAt: r.updatedAt as Date,
    category: r.catSlug ? { name: r.catName as string, slug: r.catSlug as string, tint: r.catTint as string | null } : null,
    author: r.authorSlug ? { name: r.authorName as string, slug: r.authorSlug as string } : null,
  };
}

function base() {
  return db().select(cardSelect).from(posts)
    .leftJoin(categories, eq(posts.categoryId, categories.id))
    .leftJoin(authors, eq(posts.authorId, authors.id));
}

export async function listPublished(opts: { page?: number; categoryId?: number; tagId?: number; authorId?: number; q?: string; limit?: number; excludeId?: number } = {}) {
  const page = Math.max(1, opts.page || 1);
  const limit = opts.limit || PAGE_SIZE;
  const conds = [published()];
  if (opts.categoryId) conds.push(eq(posts.categoryId, opts.categoryId));
  if (opts.authorId) conds.push(or(eq(posts.authorId, opts.authorId), eq(posts.reviewerId, opts.authorId))!);
  if (opts.excludeId) conds.push(ne(posts.id, opts.excludeId));
  if (opts.q) {
    const q = `%${opts.q.replace(/[%_]/g, "")}%`;
    conds.push(or(ilike(posts.title, q), ilike(posts.deck, q), ilike(posts.bodyHtml, q))!);
  }
  if (opts.tagId) {
    conds.push(inArray(posts.id, db().select({ id: postTags.postId }).from(postTags).where(eq(postTags.tagId, opts.tagId))));
  }
  const where = and(...conds);
  const rows = await base().where(where).orderBy(desc(posts.publishedAt)).limit(limit).offset((page - 1) * limit);
  const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(posts).where(where);
  return { items: rows.map(toCard), total: n, page, pages: Math.max(1, Math.ceil(n / limit)) };
}

export async function getPublishedPost(slug: string) {
  const [p] = await db().select().from(posts).where(and(eq(posts.slug, slug), published()));
  if (!p) return null;
  return hydrate(p);
}

export async function getPostAnyStatus(slug: string) {
  const [p] = await db().select().from(posts).where(eq(posts.slug, slug));
  return p ?? null;
}

export async function hydrate(p: typeof posts.$inferSelect) {
  const [cat] = p.categoryId ? await db().select().from(categories).where(eq(categories.id, p.categoryId)) : [];
  const [author] = p.authorId ? await db().select().from(authors).where(eq(authors.id, p.authorId)) : [];
  const [reviewer] = p.reviewerId ? await db().select().from(authors).where(eq(authors.id, p.reviewerId)) : [];
  const tagRows = await db().select({ id: tags.id, name: tags.name, slug: tags.slug }).from(postTags)
    .innerJoin(tags, eq(postTags.tagId, tags.id)).where(eq(postTags.postId, p.id));
  return { ...p, category: cat ?? null, author: author ?? null, reviewer: reviewer ?? null, tags: tagRows };
}

export async function relatedPosts(postId: number, categoryId: number | null, limit = 3) {
  const same = categoryId ? (await listPublished({ categoryId, excludeId: postId, limit })).items : [];
  if (same.length >= limit) return same;
  const more = (await listPublished({ excludeId: postId, limit: limit + same.length })).items.filter((c) => !same.some((s) => s.id === c.id));
  return [...same, ...more].slice(0, limit);
}

export const getCategories = () => db().select().from(categories).orderBy(categories.sort, categories.name);
export async function getCategory(slug: string) { const [c] = await db().select().from(categories).where(eq(categories.slug, slug)); return c ?? null; }
export async function getTag(slug: string) { const [t] = await db().select().from(tags).where(eq(tags.slug, slug)); return t ?? null; }
export async function getAuthor(slug: string) { const [a] = await db().select().from(authors).where(eq(authors.slug, slug)); return a ?? null; }

export async function tagsWithPosts() {
  return db().select({ id: tags.id, name: tags.name, slug: tags.slug, n: sql<number>`count(*)::int` })
    .from(tags).innerJoin(postTags, eq(postTags.tagId, tags.id)).innerJoin(posts, eq(posts.id, postTags.postId))
    .where(published()).groupBy(tags.id);
}

const newest = (ds: (Date | null | undefined)[]) => ds.reduce<Date | null>((m, d) => (d && (!m || d > m) ? d : m), null);

/** Sitemap rows. Each archive page's lastmod is the newest update among its own indexable posts. */
export async function sitemapData() {
  const ps = await db().select({ id: posts.id, slug: posts.slug, updatedAt: posts.updatedAt, coverImage: posts.coverImage, categoryId: posts.categoryId, authorId: posts.authorId, reviewerId: posts.reviewerId, robots: posts.robots })
    .from(posts).where(published());
  const indexable = ps.filter((p) => !(p.robots || "").includes("noindex"));
  const byId = new Map(indexable.map((p) => [p.id, p]));
  const cats = await getCategories();
  const usedCats = cats.filter((c) => indexable.some((p) => p.categoryId === c.id))
    .map((c) => ({ ...c, lastmod: newest(indexable.filter((p) => p.categoryId === c.id).map((p) => p.updatedAt))! }));
  const links = indexable.length ? await db().select({ tagId: postTags.tagId, postId: postTags.postId }).from(postTags).where(inArray(postTags.postId, [...byId.keys()])) : [];
  const tg = (await tagsWithPosts())
    .map((t) => ({ ...t, lastmod: newest(links.filter((l) => l.tagId === t.id).map((l) => byId.get(l.postId)?.updatedAt)) }))
    .filter((t): t is typeof t & { lastmod: Date } => !!t.lastmod);
  const authorIds = new Set(indexable.flatMap((p) => [p.authorId, p.reviewerId]).filter(Boolean) as number[]);
  const au = (authorIds.size ? await db().select({ id: authors.id, slug: authors.slug, updatedAt: authors.updatedAt }).from(authors).where(inArray(authors.id, [...authorIds])) : [])
    .map((a) => ({ ...a, lastmod: newest([a.updatedAt, ...indexable.filter((p) => p.authorId === a.id || p.reviewerId === a.id).map((p) => p.updatedAt)])! }));
  const latest = newest(indexable.map((p) => p.updatedAt));
  return { posts: indexable, categories: usedCats, tags: tg, authors: au, latest };
}

export async function findRedirect(path: string) {
  const [r] = await db().select().from(schema.redirects).where(eq(schema.redirects.from, path));
  return r ?? null;
}
