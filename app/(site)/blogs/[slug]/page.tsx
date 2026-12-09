import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/BlogShell";
import { JsonLd } from "@/components/JsonLd";
import { Cover } from "@/components/Cover";
import { PostCard } from "@/components/PostCard";
import { CtaBand } from "@/components/BlogIndexView";
import { getPublishedPost, relatedPosts } from "@/lib/content";
import { db, schema } from "@/lib/db";
import { and, eq, lte, sql } from "drizzle-orm";
import { authorJsonLd, authorName, breadcrumbJsonLd, buildMetadata, isOrgAuthor } from "@/lib/seo";
import { withHeadingIds } from "@/lib/text";
import { renderHtmlBlocks } from "@/lib/html-block";
import { absUrl, BUSINESS } from "@/lib/site";

export const revalidate = 3600;

export async function generateStaticParams() {
  if (!process.env.DATABASE_URL) return [];
  const rows = await db().select({ slug: schema.posts.slug }).from(schema.posts)
    .where(and(eq(schema.posts.status, "published"), lte(schema.posts.publishedAt, sql`now()`)));
  return rows.map((r) => ({ slug: r.slug }));
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
const nice = (d: Date | null | undefined) => (d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getPublishedPost((await params).slug);
  if (!p) return { title: "Post not found | Siri Dental", robots: { index: false } };
  return buildMetadata({
    title: p.seoTitle || p.title,
    absoluteTitle: !!p.seoTitle,
    description: p.metaDescription || p.deck || p.excerpt || "",
    path: `/blogs/${p.slug}`,
    canonical: p.canonical,
    image: p.ogImage || p.coverImage,
    imageAlt: p.coverAlt,
    type: "article",
    robots: p.robots,
    article: {
      publishedTime: iso(p.publishedAt), modifiedTime: iso(p.updatedAt), section: p.category?.name,
      tags: p.tags.map((t) => t.name), authors: p.author ? [absUrl(`/blogs/author/${p.author.slug}`)] : undefined,
    },
  });
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPublishedPost((await params).slug);
  if (!p) notFound();
  const { html, headings } = withHeadingIds(p.bodyHtml);
  const related = await relatedPosts(p.id, p.categoryId);
  const url = absUrl(`/blogs/${p.slug}`);
  const faq = (p.faq || []).filter((f) => f.q && f.a);
  const sources = (p.sources || []).filter((s) => s.url);
  const author = p.author ? authorJsonLd(p.author) : { "@id": absUrl("/#organization") };
  const reviewer = p.reviewer ? authorJsonLd(p.reviewer) : undefined;
  // A person gets a byline with credentials and an "About the author" box; the shared team profile prints as the clinic.
  const person = p.author && !isOrgAuthor(p.author.name) ? p.author : null;
  const who = (a: { name: string; slug: string; credentials: string | null }) =>
    <a href={`/blogs/author/${a.slug}`}>{authorName(a.name)}{!isOrgAuthor(a.name) && a.credentials ? `, ${a.credentials}` : ""}</a>;
  const image = p.ogImage || p.coverImage || absUrl("/og-default.jpg");
  const article = {
    "@context": "https://schema.org",
    "@type": p.schemaType === "MedicalWebPage" ? ["MedicalWebPage", "BlogPosting"] : ["BlogPosting", "Article"],
    "@id": `${url}#article`,
    headline: p.title, description: p.metaDescription || p.deck, image,
    datePublished: iso(p.publishedAt), dateModified: iso(p.updatedAt),
    author, ...(reviewer ? { reviewedBy: reviewer, lastReviewed: day(p.reviewedAt || p.updatedAt) } : {}),
    publisher: { "@id": absUrl("/#organization"), "@type": "Organization", name: "Siri Dental", logo: { "@type": "ImageObject", url: absUrl("/logo.png") } },
    mainEntityOfPage: url, inLanguage: "en-IN", articleSection: p.category?.name, keywords: p.tags.map((t) => t.name).join(", ") || undefined,
    wordCount: p.wordCount, ...(sources.length ? { citation: sources.map((s) => s.url) } : {}),
  };
  const crumbs = [{ name: "Home", path: "/" }, { name: "Blog", path: "/blogs" }, ...(p.category ? [{ name: p.category.name, path: `/blogs/category/${p.category.slug}` }] : []), { name: p.title, path: `/blogs/${p.slug}` }];
  const ld: unknown[] = [article, breadcrumbJsonLd(crumbs)];
  if (faq.length) ld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
  const share = encodeURIComponent(url);
  const toc = headings.length > 1 ? (
    <ol>{headings.map((h) => <li key={h.id} className={`l${h.level}`}><a href={`#${h.id}`}>{h.text}</a></li>)}</ol>
  ) : null;

  return (
    <BlogShell progress bodyClass="has-mbar">
      <JsonLd data={ld} />
      <article>
        <header className="post-head blog-post-head">
          <nav aria-label="Breadcrumb" className="crumbs mono">
            <ol>{crumbs.slice(0, -1).map((c) => <li key={c.path}><a href={c.path}>{c.name}</a></li>)}<li aria-current="page" className="sr">{p.title}</li></ol>
          </nav>
          <p className="eyebrow" style={{ marginTop: 22 }}>{p.eyebrow || p.category?.name || "Blog"}</p>
          <h1>{p.title}</h1>
          {p.deck ? <p className="dek">{p.deck}</p> : null}
          <div className="byline blog-byline mono">
            {p.author ? <span>By {who(p.author)}</span> : <span>Siri Dental team</span>}
            {p.reviewer ? <span>{isOrgAuthor(p.reviewer.name) ? "Reviewed by " : "Medically reviewed by "}{who(p.reviewer)}</span> : null}
            <span>Published <time dateTime={day(p.publishedAt)}>{nice(p.publishedAt)}</time></span>
            {day(p.updatedAt) !== day(p.publishedAt) ? <span>Updated <time dateTime={day(p.updatedAt)}>{nice(p.updatedAt)}</time></span> : null}
            <span>{p.readTime} min read</span>
          </div>
        </header>
        <figure className="hero-cover blog-hero-cover">
          <Cover image={p.coverImage} alt={p.coverAlt} glyph={p.coverGlyph} categorySlug={p.category?.slug} priority sizes="(max-width: 1180px) 100vw, 1180px" />
          {p.coverImage && p.coverAlt ? <figcaption className="sr">{p.coverAlt}</figcaption> : null}
        </figure>
        {toc ? <nav className="toc-mobile" aria-label="On this page (mobile)"><details><summary>On this page</summary>{toc}</details></nav> : null}
        <div className="post-layout blog-post-layout">
          {toc ? <aside className="toc blog-toc" aria-label="On this page"><p className="mono">On this page</p>{toc}</aside> : null}
          <div className="article blog-article">
            <div className="prose" dangerouslySetInnerHTML={{ __html: renderHtmlBlocks(html) }} />
            <aside className="cta-inline blog-cta-inline" aria-label="Book a visit">
              <div>
                <p>Want a dentist to look at your own teeth?</p>
                <span>A calm check-up, with the cost explained before anything starts.</span>
              </div>
              <a className="btn btn-primary" href={BUSINESS.whatsapp} rel="noopener noreferrer">Book a calm check-up</a>
            </aside>
            {faq.length ? (
              <section className="faq" aria-labelledby="faq-h">
                <h2 id="faq-h">Common questions</h2>
                {faq.map((f, i) => <details key={i}><summary>{f.q}</summary><p>{f.a}</p></details>)}
              </section>
            ) : null}
            <p className="disclaim">This article is general information, not a diagnosis or a promise of any result. Every mouth is different, so the best next step is a check-up where a dentist can see what is going on. <a href="/medical-disclaimer">Read our medical disclaimer</a>.</p>
            {sources.length ? (
              <section className="sources" aria-labelledby="src-h">
                <h2 id="src-h">Sources</h2>
                <ol>{sources.map((s) => <li key={s.url}><a href={s.url} rel="noopener noreferrer" target="_blank">{s.title || s.url}</a></li>)}</ol>
              </section>
            ) : null}
            {p.reviewer ? (
              <p className="blog-reviewed">
                <span className="blog-reviewed-mark" aria-hidden="true">&#10003;</span>
                <span>{isOrgAuthor(p.reviewer.name) ? "Reviewed by " : "Medically reviewed by "}{who(p.reviewer)}{p.reviewedAt ? <> on <time dateTime={day(p.reviewedAt)}>{nice(p.reviewedAt)}</time></> : null}.</span>
              </p>
            ) : null}
            {person ? (
              <section className="author-box blog-author-box" aria-labelledby="ab-h">
                <div className="av" aria-hidden="true">{person.name.replace(/^Dr\.?\s*/, "").slice(0, 1)}</div>
                <div>
                  <p className="eyebrow">{person.isSample ? "About the author (sample profile)" : "About the author"}</p>
                  <h2 id="ab-h"><a href={`/blogs/author/${person.slug}`} style={{ textDecoration: "none" }}>{person.name}{person.credentials ? `, ${person.credentials}` : ""}</a></h2>
                  {person.bio ? <p>{person.bio}</p> : null}
                </div>
              </section>
            ) : null}
            {p.tags.length ? (
              <nav className="blog-topics" aria-label="Topics">
                <span className="mono">Topics</span>
                <ul>{p.tags.map((t) => <li key={t.slug}><a href={`/blogs/tag/${t.slug}`}>{t.name}</a></li>)}</ul>
              </nav>
            ) : null}
            <div className="share blog-share" aria-label="Share this article" role="group">
              <span className="mono">Share</span>
              <a href={`https://wa.me/?text=${encodeURIComponent(p.title + " ")}${share}`} rel="noopener noreferrer" target="_blank">WhatsApp</a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${share}`} rel="noopener noreferrer" target="_blank">Facebook</a>
              <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${share}`} rel="noopener noreferrer" target="_blank">LinkedIn</a>
              <a href={`mailto:?subject=${encodeURIComponent(p.title)}&body=${share}`}>Email</a>
            </div>
          </div>
        </div>
      </article>
      {related.length ? (
        <section className="related blog-related" aria-labelledby="rel-h">
          <div className="wrap">
            <div className="blog-related-head"><h2 id="rel-h">Keep reading</h2><a href="/blogs">All posts</a></div>
            <div className="grid blog-grid">{related.map((r) => <PostCard key={r.id} post={r} />)}</div>
          </div>
        </section>
      ) : null}
      <CtaBand />
      <div style={{ height: 80 }} />
      <div className="mbar" role="group" aria-label="Quick actions">
        <a className="btn btn-primary" href={BUSINESS.whatsapp} rel="noopener noreferrer">Book a visit</a>
        <a className="btn btn-ghost" href={BUSINESS.whatsapp} rel="noopener noreferrer">WhatsApp</a>
      </div>
    </BlogShell>
  );
}
