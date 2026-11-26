"use server";

import { eq, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteObject, publicUrl, r2Configured, ALLOWED_MIME, MAX_UPLOAD_BYTES } from "@/lib/r2";
import { isValidSlug, slugify } from "@/lib/slug";
import { act, formObj, UserError } from "@/lib/admin/guard";
import { validRedirectPath } from "@/lib/admin/redirects";

const { categories, tags, postTags, authors, media, redirects, feedback, posts } = schema;

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const slugField = z.string().trim().optional();
const pickSlug = (slug: string | undefined, name: string) => {
  const s = slug ? slug : slugify(name);
  if (!isValidSlug(s)) throw new UserError("Slug can use lowercase letters, numbers and single hyphens.");
  return s;
};
const idOpt = z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined));
const refreshBlog = () => { try { revalidatePath("/blogs", "layout"); } catch { } };

const Category = z.object({
  id: idOpt, name: z.string().trim().min(1, "Name is required.").max(80), slug: slugField,
  eyebrow: opt(80), description: opt(400), intro: opt(2000), seoTitle: opt(120), metaDescription: opt(320),
  tint: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Tint must be a hex colour like #9ED6C8.").default("#9ED6C8"),
  sort: z.coerce.number().int().min(0).max(999).default(0),
});

export async function saveCategory(fd: FormData) {
  return act("taxonomy.manage", async (s) => {
    const { id, slug, ...d } = Category.parse(formObj(fd));
    const values = { ...d, slug: pickSlug(slug, d.name) };
    if (id) await db().update(categories).set(values).where(eq(categories.id, id));
    else await db().insert(categories).values(values);
    refreshBlog();
    await audit(s, id ? "category.update" : "category.create", "category", id ?? values.slug, values);
  });
}

export async function deleteCategory(fd: FormData) {
  return act("taxonomy.manage", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(posts).where(eq(posts.categoryId, id));
    if (n) throw new UserError(`This category still has ${n} post(s). Move them first.`);
    await db().delete(categories).where(eq(categories.id, id));
    refreshBlog();
    await audit(s, "category.delete", "category", id);
  });
}

export async function saveTag(fd: FormData) {
  return act("taxonomy.manage", async (s) => {
    const { id, slug, ...d } = z.object({ id: idOpt, name: z.string().trim().min(1, "Name is required.").max(60), slug: slugField, description: opt(400) }).parse(formObj(fd));
    const values = { ...d, slug: pickSlug(slug, d.name) };
    if (id) await db().update(tags).set(values).where(eq(tags.id, id));
    else await db().insert(tags).values(values);
    refreshBlog();
    await audit(s, id ? "tag.update" : "tag.create", "tag", id ?? values.slug, values);
  });
}

export async function mergeTags(fd: FormData) {
  return act("taxonomy.manage", async (s) => {
    const { from, into } = z.object({ from: z.coerce.number().int().positive(), into: z.coerce.number().int().positive() }).parse(formObj(fd));
    if (from === into) throw new UserError("Choose two different tags.");
    const [a] = await db().select().from(tags).where(eq(tags.id, from));
    const [b] = await db().select().from(tags).where(eq(tags.id, into));
    if (!a || !b) throw new UserError("Tag not found.");
    await db().execute(sql`insert into post_tags (post_id, tag_id) select post_id, ${into} from post_tags where tag_id = ${from} on conflict do nothing`);
    await db().delete(tags).where(eq(tags.id, from));
    await db().insert(redirects).values({ from: `/blogs/tag/${a.slug}`, to: `/blogs/tag/${b.slug}`, code: 301, auto: true })
      .onConflictDoUpdate({ target: redirects.from, set: { to: `/blogs/tag/${b.slug}` } });
    refreshBlog();
    await audit(s, "tag.merge", "tag", into, { from: a.slug, into: b.slug });
  });
}

export async function deleteTag(fd: FormData) {
  return act("taxonomy.manage", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    await db().delete(postTags).where(eq(postTags.tagId, id));
    await db().delete(tags).where(eq(tags.id, id));
    refreshBlog();
    await audit(s, "tag.delete", "tag", id);
  });
}

const lines = (v: string | null) => (v || "").split("\n").map((l) => l.trim()).filter(Boolean);

export async function saveAuthor(fd: FormData) {
  return act("authors.manage", async (s) => {
    const d = z.object({
      id: idOpt, name: z.string().trim().min(1, "Name is required.").max(120), slug: slugField,
      credentials: opt(200), speciality: opt(120), registrationNo: opt(60),
      years: z.coerce.number().int().min(0).max(80).optional().or(z.literal("").transform(() => undefined)),
      bio: opt(4000), photo: opt(1000), socials: opt(2000), sameAs: opt(4000),
    }).parse(formObj(fd));
    const socials = Object.fromEntries(lines(d.socials).map((l) => {
      const i = l.indexOf(":");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }).filter(([k, v]) => k && /^https:\/\//.test(v)));
    const sameAs = lines(d.sameAs).filter((u) => /^https:\/\//.test(u));
    if (d.photo && !/^https:\/\//.test(d.photo) && !d.photo.startsWith("/")) throw new UserError("Photo must be an https:// link.");
    const values = {
      name: d.name, slug: pickSlug(d.slug, d.name), credentials: d.credentials, speciality: d.speciality,
      registrationNo: d.registrationNo, years: d.years ?? null, bio: d.bio, photo: d.photo, socials, sameAs, updatedAt: new Date(),
    };
    if (d.id) await db().update(authors).set(values).where(eq(authors.id, d.id));
    else await db().insert(authors).values(values);
    refreshBlog();
    await audit(s, d.id ? "author.update" : "author.create", "author", d.id ?? values.slug);
  });
}

export async function deleteAuthor(fd: FormData) {
  return act("authors.manage", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(posts).where(or(eq(posts.authorId, id), eq(posts.reviewerId, id)));
    if (n) throw new UserError(`This profile is on ${n} post(s). Reassign them first.`);
    await db().delete(authors).where(eq(authors.id, id));
    await audit(s, "author.delete", "author", id);
  });
}

const MediaInput = z.object({
  key: z.string().regex(/^uploads\/\d{4}\/\d{2}\/[a-z0-9-]+\.[a-z]+$/, "Upload key is not valid."),
  alt: z.string().trim().min(3, "Alt text is required.").max(300),
  caption: z.string().trim().max(500).optional(),
  credit: z.string().trim().max(200).optional(),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  mime: z.enum(ALLOWED_MIME),
  consent: z.literal(true, { message: "Confirm you have consent and rights to use this image." }),
});

export async function saveMedia(input: z.input<typeof MediaInput>) {
  return act<{ id: number; url: string }>("media.upload", async (s) => {
    const d = MediaInput.parse(input);
    const url = publicUrl(d.key);
    const [row] = await db().insert(media).values({
      r2Key: d.key, url, alt: d.alt, caption: d.caption || null, credit: d.credit || null,
      width: d.width ?? null, height: d.height ?? null, size: d.size, mime: d.mime, consentConfirmed: true, uploadedBy: s.userId,
    }).returning({ id: media.id });
    await audit(s, "media.upload", "media", row.id, { key: d.key });
    return { id: row.id, url };
  });
}

export async function updateMedia(fd: FormData) {
  return act("media.upload", async (s) => {
    const d = z.object({ id: z.coerce.number().int().positive(), alt: z.string().trim().min(3, "Alt text is required.").max(300), caption: opt(500), credit: opt(200) }).parse(formObj(fd));
    await db().update(media).set({ alt: d.alt, caption: d.caption, credit: d.credit }).where(eq(media.id, d.id));
    await audit(s, "media.update", "media", d.id);
  });
}

export async function deleteMedia(fd: FormData) {
  return act("media.delete", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const [m] = await db().select().from(media).where(eq(media.id, id));
    if (!m) throw new UserError("Image not found.");
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(posts)
      .where(or(eq(posts.coverImage, m.url), eq(posts.ogImage, m.url), sql`${posts.bodyHtml} like ${"%" + m.url + "%"}`));
    if (n) throw new UserError(`This image is used on ${n} post(s). Replace it there first.`);
    if (r2Configured()) await deleteObject(m.r2Key);
    await db().delete(media).where(eq(media.id, id));
    await audit(s, "media.delete", "media", id, { key: m.r2Key });
  });
}

export async function saveRedirect(fd: FormData) {
  return act("redirects.manage", async (s) => {
    const d = z.object({
      id: idOpt,
      from: z.string().trim().refine(validRedirectPath, "From must start with / and have no spaces."),
      to: z.string().trim().refine((v) => validRedirectPath(v) || /^https:\/\//.test(v), "To must start with / or https://"),
      code: z.coerce.number().refine((c) => [301, 302, 307, 308].includes(c), "Choose a redirect type."),
    }).parse(formObj(fd));
    if (d.from === d.to) throw new UserError("From and to cannot be the same.");
    const chain = await db().select({ id: redirects.id }).from(redirects).where(eq(redirects.from, d.to));
    if (chain.length) throw new UserError("The target already redirects somewhere else. Point to the final page instead.");
    if (d.id) await db().update(redirects).set({ from: d.from, to: d.to, code: d.code }).where(eq(redirects.id, d.id));
    else await db().insert(redirects).values({ from: d.from, to: d.to, code: d.code, auto: false });
    await audit(s, d.id ? "redirect.update" : "redirect.create", "redirect", d.id ?? d.from, d);
  });
}

export async function deleteRedirect(fd: FormData) {
  return act("redirects.manage", async (s) => {
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    await db().delete(redirects).where(eq(redirects.id, id));
    await audit(s, "redirect.delete", "redirect", id);
  });
}

export async function setFeedbackStatus(fd: FormData) {
  return act("feedback.view", async (s) => {
    const d = z.object({ id: z.coerce.number().int().positive(), status: z.enum(["new", "triaged", "done"]) }).parse(formObj(fd));
    await db().update(feedback).set({ status: d.status }).where(eq(feedback.id, d.id));
    await audit(s, "feedback.status", "feedback", d.id, { status: d.status });
  });
}
