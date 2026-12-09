import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { StaffSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import type { AuthorOpt, CommentRow, EditorData, MediaOpt, Perms } from "../../_components/editor/types";

const { categories, authors, media, tags, comments, user } = schema;

export async function editorRefs(postId?: number) {
  const [cats, auths, med, tagRows, coms] = await Promise.all([
    db().select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.sort, categories.name),
    db().select({ id: authors.id, name: authors.name, slug: authors.slug, credentials: authors.credentials, speciality: authors.speciality, sameAs: authors.sameAs, photo: authors.photo }).from(authors).orderBy(authors.name),
    db().select({ id: media.id, url: media.url, alt: media.alt }).from(media).orderBy(desc(media.createdAt)).limit(300),
    db().select({ name: tags.name }).from(tags).orderBy(tags.name),
    postId
      ? db().select({ id: comments.id, body: comments.body, resolved: comments.resolved, createdAt: comments.createdAt, who: user.name }).from(comments).leftJoin(user, eq(user.id, comments.userId)).where(eq(comments.postId, postId)).orderBy(asc(comments.createdAt))
      : Promise.resolve([]),
  ]);
  return {
    categories: cats,
    authors: auths as AuthorOpt[],
    media: med as MediaOpt[],
    allTags: tagRows.map((t) => t.name),
    comments: coms.map((c) => ({ ...c, who: c.who || "Former staff", createdAt: c.createdAt.toISOString() })) as CommentRow[],
  };
}

export function permsFor(s: StaffSession): Perms {
  return {
    publish: can(s.role, "post.publish"), schedule: can(s.role, "post.schedule"), unpublish: can(s.role, "post.unpublish"),
    del: can(s.role, "post.delete"), submit: can(s.role, "post.submit"), editLive: can(s.role, "post.publish"),
    customHtml: can(s.role, "post.custom_html"),
  };
}

export const blankPost: EditorData = {
  status: "draft", title: "", slug: "", originalSlug: "", eyebrow: "", deck: "", excerpt: "",
  categoryId: null, authorId: null, reviewerId: null, tags: [], coverImage: "", coverAlt: "", ogImage: "",
  seoTitle: "", metaDescription: "", focusKeyword: "", canonical: "", robots: "index,follow", schemaType: "MedicalWebPage",
  faq: [], sources: [], bodyHtml: "", bodyJson: null, publishedAt: null, scheduledFor: null, updatedAt: null, reviewedAt: null,
};
