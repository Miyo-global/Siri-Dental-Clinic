import { notFound } from "next/navigation";
import { BlogShell } from "@/components/BlogShell";
import { BlogEmpty, CategoryChips, CtaBand, Featured, Pager, PostGrid, SearchBox, TipsSignup } from "@/components/BlogIndexView";
import { JsonLd } from "@/components/JsonLd";
import { getCategories, listPublished } from "@/lib/content";
import { absUrl } from "@/lib/site";
import { breadcrumbJsonLd } from "@/lib/seo";

export async function BlogIndex({ page }: { page: number }) {
  const [data, cats] = await Promise.all([listPublished({ page }), getCategories()]);
  if (page > 1 && page > data.pages) notFound();
  const [first, ...rest] = data.items;
  const showFeature = page === 1 && first;
  return (
    <BlogShell>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "Blog", "@id": absUrl("/blogs#blog"), name: "Siri Dental blog", url: absUrl("/blogs"), inLanguage: "en-IN", publisher: { "@id": absUrl("/#organization") },
          blogPost: data.items.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: absUrl(`/blogs/${p.slug}`), datePublished: p.publishedAt?.toISOString() })) },
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blogs" }]),
      ]} />
      <section className="intro blog-intro" aria-labelledby="blog-h1">
        <p className="eyebrow">Blog</p>
        <h1 id="blog-h1">Calm answers to your <em>dental</em> questions.</h1>
        <p className="lede">Plain-language guides from the Siri Dental team, reviewed by our dentists. What really happens in the chair, what it costs, and how to feel less nervous about it.{page > 1 ? ` Page ${page} of ${data.pages}.` : ""}</p>
        <SearchBox />
        <CategoryChips cats={cats} />
      </section>
      <div className="posts blog-posts">
        {data.items.length === 0 ? (
          <BlogEmpty eyebrow="First guides coming soon" title="Our dentists are writing the first guides.">
            <p>Soon you will find plain answers here about root canals, braces, implants, children&apos;s teeth and feeling calm in the chair. Until then, these are good places to start.</p>
          </BlogEmpty>
        ) : (
          <>
            {showFeature ? <Featured post={first} /> : null}
            <PostGrid posts={showFeature ? rest : data.items} heading="Latest posts" />
            <Pager page={page} pages={data.pages} base="/blogs" />
          </>
        )}
      </div>
      <TipsSignup />
      <CtaBand />
      <div style={{ height: 80 }} />
    </BlogShell>
  );
}
