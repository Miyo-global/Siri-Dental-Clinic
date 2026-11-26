import { stripHtml, wordCount } from "./text";

export type ScoreInput = {
  title: string;
  slug: string;
  seoTitle?: string | null;
  metaDescription?: string | null;
  focusKeyword?: string | null;
  bodyHtml: string;
  coverImage?: string | null;
  coverAlt?: string | null;
  ogImage?: string | null;
  authorId?: number | null;
  reviewerId?: number | null;
};

export type Check = { id: string; label: string; pass: boolean; weight: number; hint?: string };

const SITE_HOST = /siridental\.clinic/;

export function seoChecks(p: ScoreInput): Check[] {
  const kw = (p.focusKeyword || "").trim().toLowerCase();
  const seoTitle = (p.seoTitle || p.title || "").trim();
  const meta = (p.metaDescription || "").trim();
  const html = p.bodyHtml || "";
  const text = stripHtml(html);
  const firstP = stripHtml((html.match(/<p[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || "").toLowerCase();
  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => stripHtml(m[1]).toLowerCase());
  const links = [...html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
  const internal = links.filter((h) => h.startsWith("/") || SITE_HOST.test(h)).length;
  const external = links.filter((h) => /^https?:\/\//.test(h) && !SITE_HOST.test(h)).length;
  const imgs = [...html.matchAll(/<img\s[^>]*>/gi)].map((m) => m[0]);
  const imgsMissingAlt = imgs.filter((t) => !/\salt="[^"]+"/i.test(t)).length;
  const words = wordCount(html);
  const sentences = text.split(/[.!?]+\s/).filter((s) => s.trim().length > 0);
  const avgSentence = sentences.length ? words / sentences.length : 0;
  const passive = (text.match(/\b(is|are|was|were|be|been|being)\s+\w+ed\b/gi) || []).length;
  const passiveRatio = sentences.length ? passive / sentences.length : 0;
  const kwSlug = kw.replace(/\s+/g, "-");

  return [
    { id: "kw_set", label: "Focus keyword set", pass: kw.length > 0, weight: 6 },
    { id: "kw_title", label: "Keyword in SEO title", pass: !!kw && seoTitle.toLowerCase().includes(kw), weight: 8 },
    { id: "kw_first_p", label: "Keyword in first paragraph", pass: !!kw && firstP.includes(kw), weight: 6 },
    { id: "kw_h2", label: "Keyword in at least one H2", pass: !!kw && h2s.some((h) => h.includes(kw)), weight: 5 },
    { id: "kw_slug", label: "Keyword in slug", pass: !!kw && p.slug.includes(kwSlug), weight: 5 },
    { id: "title_len", label: "SEO title 50 to 60 characters", pass: seoTitle.length >= 50 && seoTitle.length <= 60, weight: 8, hint: `${seoTitle.length} chars` },
    { id: "meta_len", label: "Meta description 140 to 160 characters", pass: meta.length >= 140 && meta.length <= 160, weight: 8, hint: `${meta.length} chars` },
    { id: "no_h1", label: "No H1 in body (title is the H1)", pass: !/<h1[\s>]/i.test(html), weight: 5 },
    { id: "has_h2", label: "Body uses H2 sections", pass: h2s.length > 0, weight: 4 },
    { id: "words", label: "At least 300 words", pass: words >= 300, weight: 8, hint: `${words} words` },
    { id: "internal", label: "At least 3 internal links", pass: internal >= 3, weight: 6, hint: `${internal} found` },
    { id: "external", label: "At least 1 authoritative external source", pass: external >= 1, weight: 5, hint: `${external} found` },
    { id: "img_alt", label: "Every image has alt text", pass: imgsMissingAlt === 0, weight: 6, hint: imgsMissingAlt ? `${imgsMissingAlt} missing` : undefined },
    { id: "cover", label: "Cover image with alt text", pass: !!p.coverImage && !!(p.coverAlt || "").trim(), weight: 4 },
    { id: "og", label: "OG image set", pass: !!(p.ogImage || p.coverImage), weight: 3 },
    { id: "author", label: "Author assigned", pass: !!p.authorId, weight: 4 },
    { id: "reviewer", label: "Medical reviewer assigned", pass: !!p.reviewerId, weight: 4 },
    { id: "readability", label: "Short sentences (avg 20 words or fewer)", pass: avgSentence > 0 && avgSentence <= 20, weight: 3, hint: `${avgSentence.toFixed(1)} avg` },
    { id: "passive", label: "Low passive voice", pass: passiveRatio <= 0.15, weight: 2 },
  ];
}

export function seoScore(p: ScoreInput): { score: number; checks: Check[] } {
  const checks = seoChecks(p);
  const total = checks.reduce((s, c) => s + c.weight, 0);
  const got = checks.reduce((s, c) => s + (c.pass ? c.weight : 0), 0);
  return { score: Math.round((got / total) * 100), checks };
}

export const PUBLISH_MIN_SCORE = 80;

export type GateInput = ScoreInput & { status: string; reviewedAt?: Date | null };

export function publishBlockers(p: GateInput): string[] {
  const { score, checks } = seoScore(p);
  const out: string[] = [];
  if (!["approved", "scheduled", "published"].includes(p.status)) out.push("A medical reviewer must approve the post first.");
  if (score < PUBLISH_MIN_SCORE) out.push(`SEO score is ${score}; it must be at least ${PUBLISH_MIN_SCORE}.`);
  if (!checks.find((c) => c.id === "img_alt")!.pass || !(p.coverAlt || "").trim()) out.push("Every image, including the cover, needs alt text.");
  if (!p.slug) out.push("Slug is missing.");
  if (!(p.metaDescription || "").trim()) out.push("Meta description is missing.");
  if (!p.authorId || !p.reviewerId) out.push("Author and medical reviewer must both be assigned.");
  return out;
}
