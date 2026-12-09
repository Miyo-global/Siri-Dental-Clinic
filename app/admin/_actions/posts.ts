"use server";

import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { can, canEditPost, PermissionError } from "@/lib/permissions";
import { sanitizeBody } from "@/lib/sanitize";
import { htmlBlocks } from "@/lib/html-block";
import { seoScore } from "@/lib/seo-score";
import { isValidSlug, slugify } from "@/lib/slug";
import { readTime, wordCount } from "@/lib/text";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { BULK_OPS, checklistComplete, publishDenial, REVIEW_CHECKLIST, type BulkOp } from "@/lib/admin/gate";
import { istLocalToUtc } from "@/lib/admin/ist";
import { blockersFor, loadPost, revalidateFor, type PostRow } from "@/lib/admin/publishing";
import { slugChangePlan } from "@/lib/admin/redirects";
import type { StaffSession } from "@/lib/auth";

const { posts, postTags, tags, revisions, comments, redirects } = schema;

const optText = (max: number) => z.string().trim().max(max, `Keep this to ${max} characters or fewer.`).nullish().transform((v) => v || null);
const optUrl = z.string().trim().max(1000).nullish()
  .refine((v) => !v || /^https:\/\//.test(v) || /^\/[^/]/.test(v), "Use an https:// link or a site path.")
  .transform((v) => v || null);
const optId = z.number().int().positive().nullish().transform((v) => v ?? null);

const PostInput = z.object({
  id: z.number().int().positive().optional(),
  title: z.string().trim().min(1, "Add a title first.").max(200, "Keep the title to 200 characters or fewer."),
  slug: z.string().trim().refine(isValidSlug, "Slug can use lowercase letters, numbers and single hyphens."),
  eyebrow: optText(80), deck: optText(400), excerpt: optText(600),
  categoryId: optId, authorId: optId, reviewerId: optId,
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  coverImage: optUrl, coverAlt: optText(300), ogImage: optUrl,
  seoTitle: optText(120), metaDescription: optText(320), focusKeyword: optText(80),
  canonical: z.string().trim().max(500).nullish().refine((v) => !v || /^https:\/\//.test(v), "Canonical must be a full https:// link.").transform((v) => v || null),
  robots: z.enum(["index,follow", "noindex,follow", "index,nofollow", "noindex,nofollow"]).default("index,follow"),
  schemaType: z.enum(["Article", "MedicalWebPage"]).default("MedicalWebPage"),
  faq: z.array(z.object({ q: z.string().trim().max(300), a: z.string().trim().max(3000) })).max(30).default([]),
  sources: z.array(z.object({
    title: z.string().trim().max(300),
    url: z.string().trim().max(1000).refine((v) => !v || /^https?:\/\//.test(v), "Source links must start with https://"),
  })).max(40).default([]),
  bodyHtml: z.string().max(600_000),
  bodyJson: z.unknown().optional(),
});
export type PostInputT = z.input<typeof PostInput>;

const REVISION_EVERY_MS = 5 * 60 * 1000;
const isLive = (p: PostRow) => p.status === "published" || p.status === "scheduled";

async function editable(s: StaffSession, id: number) {
  const p = await loadPost(id);
  if (!p) throw new UserError("This post no longer exists.");
  if (!canEditPost(s.role, s.userId, p.createdBy)) throw new PermissionError("post.edit");
  if (isLive(p) && !can(s.role, "post.publish")) throw new UserError("Only editors can change a live or scheduled post.");
  return p;
}

/** Only owner/admin may add, change or remove custom HTML blocks; other roles keep them as they are. */
function guardHtmlBlocks(s: StaffSession, next: string, prev: string | null | undefined) {
  if (!can(s.role, "post.custom_html") && JSON.stringify(htmlBlocks(next)) !== JSON.stringify(htmlBlocks(prev))) throw new UserError("Only admins can add, change or remove custom HTML blocks.");
}

async function syncTags(postId: number, names: string[]) {
  const wanted = [...new Map(names.map((n) => [slugify(n), n.trim()])).entries()].filter(([slug]) => slug);
  if (wanted.length) {
    await db().insert(tags).values(wanted.map(([slug, name]) => ({ slug, name }))).onConflictDoNothing();
  }
  const ids = wanted.length
    ? (await db().select({ id: tags.id }).from(tags).where(inArray(tags.slug, wanted.map(([s]) => s)))).map((t) => t.id)
    : [];
  await db().delete(postTags).where(eq(postTags.postId, postId));
  if (ids.length) await db().insert(postTags).values(ids.map((tagId) => ({ postId, tagId })));
}

async function applySlugRedirects(s: StaffSession, oldSlug: string, newSlug: string) {
  const existing = await db().select({ id: redirects.id, from: redirects.from, to: redirects.to }).from(redirects);
  const plan = slugChangePlan(oldSlug, newSlug, existing);
  if (plan.remove.length) await db().delete(redirects).where(inArray(redirects.id, plan.remove));
  for (const r of plan.retarget) await db().update(redirects).set({ to: r.to }).where(eq(redirects.id, r.id));
  if (plan.upsert) {
    await db().insert(redirects).values({ ...plan.upsert, code: 301, auto: true })
      .onConflictDoUpdate({ target: redirects.from, set: { to: plan.upsert.to, code: 301, auto: true } });
    await audit(s, "redirect.auto", "redirect", plan.upsert.from, { ...plan, oldSlug, newSlug });
  }
}

async function writeRevision(s: StaffSession, p: PostRow, note: string | null) {
  const tagRows = await db().select({ name: tags.name }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, p.id));
  const { bodyHtml, bodyJson, title, ...rest } = p;
  await db().insert(revisions).values({
    postId: p.id, title, bodyHtml, bodyJson, note, authorUserId: s.userId,
    snapshot: { ...rest, tags: tagRows.map((t) => t.name) },
  });
}

export async function savePost(input: PostInputT, opts: { explicit?: boolean; note?: string } = {}) {
  return act<{ id: number; slug: string; savedAt: string; status: string; redirected: boolean }>("post.create", async (s) => {
    const d = PostInput.parse(input);
    const body = sanitizeBody(d.bodyHtml);
    const words = wordCount(body);
    const { score } = seoScore({ ...d, bodyHtml: body });
    const existing = d.id ? await editable(s, d.id) : null;
    guardHtmlBlocks(s, body, existing?.bodyHtml);

    const clash = await db().select({ id: posts.id }).from(posts)
      .where(existing ? and(eq(posts.slug, d.slug), ne(posts.id, existing.id)) : eq(posts.slug, d.slug));
    if (clash.length) throw new UserError("Another post already uses this slug.");

    const { id: _id, tags: tagNames, bodyHtml: _b, bodyJson, ...fields } = d;
    void _id; void _b;
    const values = {
      ...fields, bodyHtml: body, bodyJson: bodyJson ?? null, wordCount: words, readTime: readTime(words),
      seoScore: score, faq: d.faq.filter((f) => f.q || f.a), sources: d.sources.filter((x) => x.title || x.url),
      updatedAt: new Date(),
    };

    let row: PostRow;
    if (existing) {
      [row] = await db().update(posts).set(values).where(eq(posts.id, existing.id)).returning();
    } else {
      [row] = await db().insert(posts).values({ ...values, createdBy: s.userId, status: "draft" }).returning();
    }
    await syncTags(row.id, tagNames);

    let redirected = false;
    if (existing && existing.status === "published" && existing.slug !== row.slug) {
      await applySlugRedirects(s, existing.slug, row.slug);
      redirected = true;
    }

    const [last] = await db().select({ at: revisions.createdAt }).from(revisions)
      .where(eq(revisions.postId, row.id)).orderBy(desc(revisions.createdAt)).limit(1);
    const due = !last || Date.now() - last.at.getTime() > REVISION_EVERY_MS;
    if (opts.explicit || due || !existing) {
      await writeRevision(s, row, opts.note || (opts.explicit ? "Saved" : "Autosave"));
      await audit(s, existing ? "post.update" : "post.create", "post", row.id, { explicit: !!opts.explicit, slug: row.slug });
    }
    if (existing?.status === "published") await revalidateFor(row, redirected ? existing.slug : null);
    return { id: row.id, slug: row.slug, savedAt: new Date().toISOString(), status: row.status, redirected };
  });
}

const IdForm = z.object({ id: z.coerce.number().int().positive() });

export async function submitForReview(fd: FormData) {
  return act<{ status: string }>("post.submit", async (s) => {
    const { id } = IdForm.parse(formObj(fd));
    const p = await editable(s, id);
    if (p.status !== "draft") throw new UserError("Only drafts can be sent for review.");
    await db().update(posts).set({ status: "in_review", updatedAt: new Date() }).where(eq(posts.id, id));
    await audit(s, "post.submit", "post", id);
    return { status: "in_review" };
  });
}

export async function moveToDraft(fd: FormData) {
  return act<{ status: string }>("post.create", async (s) => {
    const { id } = IdForm.parse(formObj(fd));
    const p = await editable(s, id);
    if (!["in_review", "approved", "archived"].includes(p.status)) throw new UserError("This post cannot move back to draft from here.");
    await db().update(posts).set({ status: "draft", updatedAt: new Date() }).where(eq(posts.id, id));
    await audit(s, "post.to_draft", "post", id, { from: p.status });
    return { status: "draft" };
  });
}

export async function approvePost(fd: FormData) {
  return act<{ status: string }>("post.approve", async (s) => {
    const raw = formObj(fd);
    const { id, reviewerId } = z.object({ id: z.coerce.number().int().positive(), reviewerId: z.coerce.number().int().positive({ message: "Choose the medical reviewer." }) }).parse(raw);
    const checklist = Object.fromEntries(REVIEW_CHECKLIST.map((i) => [i.id, raw[`check_${i.id}`] === "on"]));
    if (!checklistComplete(checklist)) throw new UserError("Tick every item on the reviewer checklist before approving.");
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    if (p.status !== "in_review") throw new UserError("Only posts in review can be approved.");
    await db().update(posts).set({ status: "approved", reviewerId, reviewedAt: new Date(), reviewChecklist: checklist, updatedAt: new Date() }).where(eq(posts.id, id));
    await audit(s, "post.approve", "post", id, { reviewerId, checklist });
    return { status: "approved" };
  });
}

export async function requestChanges(fd: FormData) {
  return act<{ status: string }>("post.review", async (s) => {
    const { id, comment } = z.object({ id: z.coerce.number().int().positive(), comment: z.string().trim().min(3, "Say what needs to change.").max(4000) }).parse(formObj(fd));
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    if (p.status !== "in_review") throw new UserError("Only posts in review can be sent back.");
    await db().update(posts).set({ status: "draft", updatedAt: new Date() }).where(eq(posts.id, id));
    await db().insert(comments).values({ postId: id, userId: s.userId, body: `Changes requested: ${comment}` });
    await audit(s, "post.request_changes", "post", id, { comment });
    return { status: "draft" };
  });
}

export async function publishPost(fd: FormData) {
  return act<{ status: string }>("post.publish", async (s) => {
    const denied = publishDenial(s, "post.publish");
    if (denied) throw new UserError(denied);
    const { id } = IdForm.parse(formObj(fd));
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    const blockers = blockersFor(p);
    if (blockers.length) throw new UserError(`Not ready to publish: ${blockers.join(" ")}`);
    const now = new Date();
    const [row] = await db().update(posts).set({ status: "published", publishedAt: p.publishedAt ?? now, scheduledFor: null, updatedAt: now }).where(eq(posts.id, id)).returning();
    await revalidateFor(row);
    await audit(s, "post.publish", "post", id, { slug: row.slug });
    return { status: "published" };
  });
}

export async function schedulePost(fd: FormData) {
  return act<{ status: string; scheduledFor: string }>("post.schedule", async (s) => {
    const denied = publishDenial(s, "post.schedule");
    if (denied) throw new UserError(denied);
    const { id, when } = z.object({ id: z.coerce.number().int().positive(), when: z.string().min(1, "Choose a date and time.") }).parse(formObj(fd));
    let at: Date;
    try { at = istLocalToUtc(when); } catch { throw new UserError("Enter a valid date and time."); }
    if (at.getTime() < Date.now() + 60_000) throw new UserError("Pick a time at least a minute from now.");
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    if (p.status === "published") throw new UserError("This post is already live.");
    const blockers = blockersFor(p);
    if (blockers.length) throw new UserError(`Not ready to schedule: ${blockers.join(" ")}`);
    await db().update(posts).set({ status: "scheduled", scheduledFor: at, updatedAt: new Date() }).where(eq(posts.id, id));
    await audit(s, "post.schedule", "post", id, { scheduledFor: at.toISOString() });
    return { status: "scheduled", scheduledFor: at.toISOString() };
  });
}

export async function unschedulePost(fd: FormData) {
  return act<{ status: string }>("post.schedule", async (s) => {
    const { id } = IdForm.parse(formObj(fd));
    const p = await loadPost(id);
    if (!p || p.status !== "scheduled") throw new UserError("This post is not scheduled.");
    await db().update(posts).set({ status: "approved", scheduledFor: null, updatedAt: new Date() }).where(eq(posts.id, id));
    await audit(s, "post.unschedule", "post", id);
    return { status: "approved" };
  });
}

export async function unpublishPost(fd: FormData) {
  return act<{ status: string }>("post.unpublish", async (s) => {
    const { id } = IdForm.parse(formObj(fd));
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    if (p.status !== "published") throw new UserError("Only live posts can be unpublished.");
    const [row] = await db().update(posts).set({ status: "archived", updatedAt: new Date() }).where(eq(posts.id, id)).returning();
    await revalidateFor(row);
    await audit(s, "post.unpublish", "post", id, { slug: p.slug });
    return { status: "archived" };
  });
}

export async function deletePost(fd: FormData) {
  return act("post.delete", async (s) => {
    const { id } = IdForm.parse(formObj(fd));
    const p = await loadPost(id);
    if (!p) throw new UserError("This post no longer exists.");
    if (p.status === "published") await revalidateFor(p);
    await db().delete(posts).where(eq(posts.id, id));
    await audit(s, "post.delete", "post", id, { title: p.title, slug: p.slug, status: p.status });
  });
}

export async function bulkPosts(fd: FormData) {
  const op = String(fd.get("op") || "") as BulkOp;
  if (!(op in BULK_OPS)) return { ok: false as const, error: "Choose an action." };
  return act<{ count: number }>(BULK_OPS[op], async (s) => {
    const ids = z.array(z.coerce.number().int().positive()).min(1, "Select at least one post.").max(200).parse(fd.getAll("ids"));
    const rows = await db().select().from(posts).where(inArray(posts.id, ids));
    const live = rows.filter((r) => r.status === "published");
    if (op === "delete") await db().delete(posts).where(inArray(posts.id, ids));
    else await db().update(posts).set({ status: op === "archive" ? "archived" : "draft", scheduledFor: null, updatedAt: new Date() }).where(inArray(posts.id, ids));
    for (const r of live) await revalidateFor(r);
    await audit(s, `post.bulk_${op}`, "post", ids.join(","), { count: rows.length });
    return { count: rows.length };
  });
}

export async function restoreRevision(fd: FormData) {
  return act("post.create", async (s) => {
    const { id, revisionId } = z.object({ id: z.coerce.number().int().positive(), revisionId: z.coerce.number().int().positive() }).parse(formObj(fd));
    const p = await editable(s, id);
    const [rev] = await db().select().from(revisions).where(and(eq(revisions.id, revisionId), eq(revisions.postId, id)));
    if (!rev) throw new UserError("That version was not found.");
    await writeRevision(s, p, `Before restoring version #${rev.id}`);
    const snap = (rev.snapshot || {}) as Partial<PostRow>;
    const body = sanitizeBody(rev.bodyHtml);
    guardHtmlBlocks(s, body, p.bodyHtml);
    const words = wordCount(body);
    const [row] = await db().update(posts).set({
      title: rev.title, bodyHtml: body, bodyJson: rev.bodyJson, wordCount: words, readTime: readTime(words),
      ...(snap.deck !== undefined ? { deck: snap.deck } : {}),
      ...(snap.excerpt !== undefined ? { excerpt: snap.excerpt } : {}),
      ...(snap.seoTitle !== undefined ? { seoTitle: snap.seoTitle } : {}),
      ...(snap.metaDescription !== undefined ? { metaDescription: snap.metaDescription } : {}),
      ...(snap.faq !== undefined ? { faq: snap.faq } : {}),
      ...(snap.sources !== undefined ? { sources: snap.sources } : {}),
      updatedAt: new Date(),
    }).where(eq(posts.id, id)).returning();
    if (row.status === "published") await revalidateFor(row);
    await audit(s, "post.restore", "post", id, { revisionId });
  });
}

export async function addComment(fd: FormData) {
  return act("post.create", async (s) => {
    const { id, body } = z.object({ id: z.coerce.number().int().positive(), body: z.string().trim().min(1, "Write a comment first.").max(4000) }).parse(formObj(fd));
    await db().insert(comments).values({ postId: id, userId: s.userId, body });
    await audit(s, "comment.add", "post", id);
  });
}

export async function resolveComment(fd: FormData) {
  return act("post.create", async (s) => {
    const { commentId, resolved } = z.object({ commentId: z.coerce.number().int().positive(), resolved: z.enum(["1", "0"]) }).parse(formObj(fd));
    await db().update(comments).set({ resolved: resolved === "1" }).where(eq(comments.id, commentId));
    await audit(s, resolved === "1" ? "comment.resolve" : "comment.reopen", "comment", commentId);
  });
}
