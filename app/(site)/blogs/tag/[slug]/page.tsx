import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/BlogShell";
import { CtaBand, PostGrid } from "@/components/BlogIndexView";
import { JsonLd } from "@/components/JsonLd";
import { getTag, listPublished } from "@/lib/content";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { absUrl } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = await getTag((await params).slug);
  if (!t) return {};
  const desc = t.description || `Every Siri Dental article about ${t.name.toLowerCase()}, written in plain language by our dental team and reviewed by a dentist before it is published.`;
  return buildMetadata({ title: `${t.name}: articles and guides`, description: desc, path: `/blogs/tag/${t.slug}` });
}

export default async function TagPage({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getTag((await params).slug);
  if (!t) notFound();
  const data = await listPublished({ tagId: t.id, limit: 60 });
  if (!data.items.length) notFound();
  return (
    <BlogShell>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "CollectionPage", name: `${t.name} articles`, url: absUrl(`/blogs/tag/${t.slug}`), inLanguage: "en-IN", isPartOf: { "@id": absUrl("/blogs#blog") } },
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blogs" }, { name: t.name, path: `/blogs/tag/${t.slug}` }]),
      ]} />
      <section className="intro blog-intro" aria-labelledby="tag-h1">
        <nav aria-label="Breadcrumb" className="crumbs blog-crumbs mono" style={{ marginBottom: 20 }}>
          <ol style={{ justifyContent: "flex-start" }}><li><a href="/">Home</a></li><li><a href="/blogs">Blog</a></li><li aria-current="page">#{t.name}</li></ol>
        </nav>
        <p className="eyebrow">Topic</p>
        <h1 id="tag-h1">{t.name}</h1>
        <p className="lede">{t.description || `${data.total} ${data.total === 1 ? "article" : "articles"} about ${t.name.toLowerCase()}.`}</p>
      </section>
      <div className="posts blog-posts"><PostGrid posts={data.items} heading={`Posts tagged ${t.name}`} /></div>
      <CtaBand />
      <div style={{ height: 80 }} />
    </BlogShell>
  );
}
