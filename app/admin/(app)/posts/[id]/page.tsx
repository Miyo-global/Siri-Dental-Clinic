import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { canEditPost, can } from "@/lib/permissions";
import { requireStaff, pgId } from "@/lib/admin/guard";
import { loadPost } from "@/lib/admin/publishing";
import { Editor } from "../../../_components/editor/Editor";
import { Denied } from "../../../_components/ui";
import { editorRefs, permsFor } from "../_data";

export const metadata = { title: "Edit post", robots: { index: false, follow: false } };

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  const id = pgId((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const p = await loadPost(id);
  if (!p) notFound();
  if (!canEditPost(s.role, s.userId, p.createdBy)) return <Denied what="this post" />;
  if ((p.status === "published" || p.status === "scheduled") && !can(s.role, "post.publish")) return <Denied what="a live post" />;
  const [refs, tagRows] = await Promise.all([
    editorRefs(id),
    db().select({ name: schema.tags.name }).from(schema.postTags).innerJoin(schema.tags, eq(schema.tags.id, schema.postTags.tagId)).where(eq(schema.postTags.postId, id)),
  ]);
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return (
    <Editor
      key={id}
      initial={{
        id: p.id, status: p.status, title: p.title, slug: p.slug, originalSlug: p.slug, eyebrow: p.eyebrow || "", deck: p.deck || "",
        excerpt: p.excerpt || "", categoryId: p.categoryId, authorId: p.authorId, reviewerId: p.reviewerId, tags: tagRows.map((t) => t.name),
        coverImage: p.coverImage || "", coverAlt: p.coverAlt || "", ogImage: p.ogImage || "", seoTitle: p.seoTitle || "",
        metaDescription: p.metaDescription || "", focusKeyword: p.focusKeyword || "", canonical: p.canonical || "",
        robots: p.robots || "index,follow", schemaType: p.schemaType, faq: p.faq || [], sources: p.sources || [],
        bodyHtml: p.bodyHtml, bodyJson: p.bodyJson ?? null, publishedAt: iso(p.publishedAt), scheduledFor: iso(p.scheduledFor),
        updatedAt: iso(p.updatedAt), reviewedAt: iso(p.reviewedAt),
      }}
      {...refs}
      perms={permsFor(s)}
    />
  );
}
