import { hydrate } from "@/lib/content";
import { canEditPost, can } from "@/lib/permissions";
import type { StaffSession } from "@/lib/auth";
import { loadPost } from "@/lib/admin/publishing";
import { renderPreviewDoc } from "@/lib/admin/preview";

export async function previewHtml(s: StaffSession, rawId: string): Promise<{ html: string; title: string } | null> {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const p = await loadPost(id);
  if (!p) return null;
  if (!canEditPost(s.role, s.userId, p.createdBy) && !can(s.role, "post.review")) return null;
  const h = await hydrate(p);
  return { html: renderPreviewDoc(h), title: p.title };
}
