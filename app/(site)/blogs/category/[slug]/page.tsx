import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/BlogShell";
import { BlogEmpty, CategoryChips, CtaBand, PostGrid } from "@/components/BlogIndexView";
import { JsonLd } from "@/components/JsonLd";
import { getCategories, getCategory, listPublished } from "@/lib/content";
import { breadcrumbJsonLd, buildMetadata } from "@/lib/seo";
import { absUrl } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await getCategory((await params).slug);
  if (!c) return {};
  return buildMetadata({
    title: c.seoTitle || `${c.name}: dental guides`,
    description: c.metaDescription || c.description || `${c.name} articles from Siri Dental across Andhra Pradesh and Telangana.`,
    path: `/blogs/category/${c.slug}`,
  });
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCategory((await params).slug);
  if (!c) notFound();
  const [data, cats] = await Promise.all([listPublished({ categoryId: c.id, limit: 60 }), getCategories()]);
  return (
    <BlogShell>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "CollectionPage", name: `${c.name} articles`, url: absUrl(`/blogs/category/${c.slug}`), inLanguage: "en-IN", isPartOf: { "@id": absUrl("/blogs#blog") }, description: c.metaDescription || c.description },
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blogs" }, { name: c.name, path: `/blogs/category/${c.slug}` }]),
      ]} />
      <section className="intro blog-intro" aria-labelledby="cat-h1">
        <nav aria-label="Breadcrumb" className="crumbs blog-crumbs mono" style={{ marginBottom: 20 }}>
          <ol style={{ justifyContent: "flex-start" }}><li><a href="/">Home</a></li><li><a href="/blogs">Blog</a></li><li aria-current="page">{c.name}</li></ol>
        </nav>
        <p className="eyebrow">{c.eyebrow || "Category"}</p>
        <h1 id="cat-h1">{c.name}</h1>
        <p className="lede">{c.intro || c.description}</p>
        <CategoryChips cats={cats} current={c.slug} />
      </section>
      <div className="posts blog-posts">
        {data.items.length ? <PostGrid posts={data.items} heading={`${c.name} posts`} /> : (
          <BlogEmpty title={`${c.name} guides are on the way.`}>
            <p>We have not published a {c.name.toLowerCase()} post yet. You can <a href="/blogs">see all posts</a>, or start with the links below.</p>
          </BlogEmpty>
        )}
      </div>
      <CtaBand />
      <div style={{ height: 80 }} />
    </BlogShell>
  );
}
