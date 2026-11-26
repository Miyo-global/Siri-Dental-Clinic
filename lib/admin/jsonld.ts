import { absUrl, PROD_ORIGIN } from "../site";
import { personJsonLd, type PersonLd } from "../seo";

export type ArticleLdInput = {
  title: string; slug: string; seoTitle?: string | null; metaDescription?: string | null; excerpt?: string | null;
  schemaType: "Article" | "MedicalWebPage"; coverImage?: string | null; ogImage?: string | null;
  publishedAt?: Date | string | null; updatedAt?: Date | string | null; reviewedAt?: Date | string | null;
  canonical?: string | null; category?: { name: string } | null; tags?: string[];
  author?: PersonLd | null; reviewer?: PersonLd | null;
};

const iso = (d?: Date | string | null) => (d ? new Date(d).toISOString() : undefined);

export function articleJsonLd(p: ArticleLdInput) {
  const url = p.canonical || absUrl(`/blogs/${p.slug}`);
  const image = p.ogImage || p.coverImage;
  const base = {
    "@context": "https://schema.org",
    "@type": p.schemaType,
    "@id": `${url}#article`,
    headline: p.seoTitle || p.title,
    name: p.title,
    description: p.metaDescription || p.excerpt || undefined,
    url,
    mainEntityOfPage: url,
    inLanguage: "en-IN",
    image: image ? [image.startsWith("http") ? image : absUrl(image)] : undefined,
    datePublished: iso(p.publishedAt),
    dateModified: iso(p.updatedAt),
    articleSection: p.category?.name,
    keywords: p.tags?.length ? p.tags.join(", ") : undefined,
    author: p.author ? personJsonLd(p.author) : undefined,
    publisher: { "@id": `${PROD_ORIGIN}/#organization` },
  };
  if (p.schemaType !== "MedicalWebPage") return base;
  return {
    ...base,
    reviewedBy: p.reviewer ? personJsonLd(p.reviewer) : undefined,
    lastReviewed: iso(p.reviewedAt),
    audience: { "@type": "PeopleAudience", audienceType: "Patient" },
  };
}
