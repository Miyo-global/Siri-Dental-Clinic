import type { FaqItem, SourceItem } from "@/lib/db/schema";

export type EditorData = {
  id?: number; status: string; title: string; slug: string; originalSlug: string;
  eyebrow: string; deck: string; excerpt: string;
  categoryId: number | null; authorId: number | null; reviewerId: number | null; tags: string[];
  coverImage: string; coverAlt: string; ogImage: string;
  seoTitle: string; metaDescription: string; focusKeyword: string; canonical: string; robots: string;
  schemaType: "Article" | "MedicalWebPage";
  faq: FaqItem[]; sources: SourceItem[]; bodyHtml: string; bodyJson: unknown;
  publishedAt: string | null; scheduledFor: string | null; updatedAt: string | null; reviewedAt: string | null;
};

export type AuthorOpt = { id: number; name: string; slug: string; credentials: string | null; speciality: string | null; sameAs: string[] | null; photo: string | null };
export type MediaOpt = { id: number; url: string; alt: string };
export type CommentRow = { id: number; body: string; resolved: boolean; createdAt: string; who: string };
export type Perms = { publish: boolean; schedule: boolean; unpublish: boolean; del: boolean; submit: boolean; editLive: boolean; customHtml: boolean };
