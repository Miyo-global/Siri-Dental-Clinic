import type { Metadata } from "next";
import { BlogShell } from "@/components/BlogShell";
import { PostGrid, SearchBox } from "@/components/BlogIndexView";
import { listPublished } from "@/lib/content";
import { buildMetadata } from "@/lib/seo";
import { rateLimit } from "@/lib/ratelimit";
import { headers } from "next/headers";

export const metadata: Metadata = buildMetadata({
  title: "Search the blog",
  description: "Search Siri Dental's plain-language dental guides for answers on root canals, braces, implants, children's teeth, sensitivity and feeling calm at the dentist.",
  path: "/blogs/search",
  robots: "noindex,follow",
});

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q || "").trim().slice(0, 80);
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  const allowed = q ? await rateLimit(`search:${ip}`, 30, 60) : true;
  const data = q && allowed ? await listPublished({ q, limit: 30 }) : null;
  return (
    <BlogShell>
      <section className="intro" aria-labelledby="s-h1">
        <p className="eyebrow">Search</p>
        <h1 id="s-h1">{q ? `Results for "${q}"` : "Search the blog"}</h1>
        <SearchBox q={q} />
      </section>
      <div className="posts">
        {!allowed ? <div className="empty" role="status"><h2>Slow down a little.</h2><p>Too many searches. Try again in a minute.</p></div>
          : data && data.items.length ? <PostGrid posts={data.items} heading="Search results" />
          : q ? <div className="empty" role="status"><h2>No posts match that yet.</h2><p>Try a simpler word, like &quot;braces&quot; or &quot;pain&quot;, or <a href="/blogs">browse every post</a>.</p></div>
          : <p className="lede">Type a word above, for example &quot;root canal&quot;.</p>}
      </div>
    </BlogShell>
  );
}
