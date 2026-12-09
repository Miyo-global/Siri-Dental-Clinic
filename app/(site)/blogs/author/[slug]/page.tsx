import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogShell } from "@/components/BlogShell";
import { BlogEmpty, CtaBand, PostGrid } from "@/components/BlogIndexView";
import { JsonLd } from "@/components/JsonLd";
import { getAuthor, listPublished } from "@/lib/content";
import { authorJsonLd, authorName, breadcrumbJsonLd, buildMetadata, isOrgAuthor } from "@/lib/seo";
import { absUrl } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = async () => [];

type Author = NonNullable<Awaited<ReturnType<typeof getAuthor>>>;

// The shared team profile is shown and marked up as the clinic; named dentists stay people.
const view = (a: Author) =>
  isOrgAuthor(a.name)
    ? { org: true, name: authorName(a.name), title: "Articles by the Siri Dental team",
        description: a.bio || "Articles written and reviewed by the Siri Dental team across Andhra Pradesh and Telangana." }
    : { org: false, name: a.name, title: `${a.name}${a.credentials ? `, ${a.credentials}` : ""}`,
        description: `${a.name}${a.credentials ? `, ${a.credentials}` : ""}${a.speciality ? `, ${a.speciality}` : ""} at Siri Dental across Andhra Pradesh and Telangana. Read the articles they wrote or medically reviewed for our blog.` };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = await getAuthor((await params).slug);
  if (!a) return {};
  const v = view(a);
  return buildMetadata({ title: v.title, description: v.description.slice(0, 160), path: `/blogs/author/${a.slug}`, type: "website" });
}

export default async function AuthorPage({ params }: { params: Promise<{ slug: string }> }) {
  const a = await getAuthor((await params).slug);
  if (!a) notFound();
  const v = view(a);
  const data = await listPublished({ authorId: a.id, limit: 60 });
  return (
    <BlogShell>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "ProfilePage", url: absUrl(`/blogs/author/${a.slug}`), inLanguage: "en-IN", mainEntity: authorJsonLd(a) },
        breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Blog", path: "/blogs" }, { name: v.name, path: `/blogs/author/${a.slug}` }]),
      ]} />
      <section className="intro blog-intro" aria-labelledby="au-h1">
        <nav aria-label="Breadcrumb" className="crumbs blog-crumbs mono" style={{ marginBottom: 20 }}>
          <ol style={{ justifyContent: "flex-start" }}><li><a href="/">Home</a></li><li><a href="/blogs">Blog</a></li><li aria-current="page">{v.name}</li></ol>
        </nav>
        <p className="eyebrow">{v.org ? "Editorial team" : a.isSample ? "Sample profile, fictional dentist" : "Author and medical reviewer"}</p>
        <h1 id="au-h1">{v.name}</h1>
        {v.org
          ? <p style={{ marginTop: 18, maxWidth: "60ch" }}>{v.description}</p>
          : <>
              <p className="lede">{[a.credentials, a.speciality, a.years ? `${a.years} years in practice` : null, a.registrationNo ? `Reg. no. ${a.registrationNo}` : null].filter(Boolean).join(" · ")}</p>
              {a.bio ? <p style={{ marginTop: 18, maxWidth: "60ch" }}>{a.bio}</p> : null}
            </>}
      </section>
      <div className="posts blog-posts">
        {data.items.length ? <PostGrid posts={data.items} heading={`Articles by ${v.name}`} /> : (
          <BlogEmpty title="No articles yet.">
            <p>Articles by {v.name} will appear here once they are published. Meanwhile you can <a href="/blogs">browse the blog</a>.</p>
          </BlogEmpty>
        )}
      </div>
      <CtaBand />
      <div style={{ height: 80 }} />
    </BlogShell>
  );
}
