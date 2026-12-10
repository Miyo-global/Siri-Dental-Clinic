import { sitemapData } from "@/lib/content";
import { isBeta, PROD_ORIGIN, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export async function GET() {
  const origin = isBeta ? SITE_URL : PROD_ORIGIN;
  const u = (p: string) => `${origin}${p}`;
  const d = await sitemapData();
  const now = new Date();
  const entries: { loc: string; lastmod: Date; image?: string | null }[] = [
    { loc: u("/"), lastmod: d.latest || now },
    { loc: u("/blogs"), lastmod: d.latest || now },
    { loc: u("/treatments"), lastmod: new Date("2026-12-04") },
    { loc: u("/contact"), lastmod: new Date("2026-12-04") },
    { loc: u("/locations"), lastmod: new Date("2026-12-05") },
    { loc: u("/doctors"), lastmod: new Date("2026-12-05") },
    { loc: u("/about"), lastmod: new Date("2026-12-05") },
    { loc: u("/book"), lastmod: new Date("2026-12-05") },
    ...d.posts.map((p) => ({ loc: u(`/blogs/${p.slug}`), lastmod: p.updatedAt, image: p.coverImage })),
    ...d.categories.map((c) => ({ loc: u(`/blogs/category/${c.slug}`), lastmod: c.lastmod })),
    ...d.tags.map((t) => ({ loc: u(`/blogs/tag/${t.slug}`), lastmod: t.lastmod })),
    ...d.authors.map((a) => ({ loc: u(`/blogs/author/${a.slug}`), lastmod: a.lastmod })),
    { loc: u("/privacy"), lastmod: new Date("2026-11-26") },
    { loc: u("/terms"), lastmod: new Date("2026-11-26") },
    { loc: u("/medical-disclaimer"), lastmod: new Date("2026-11-26") },
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.map((e) => `<url><loc>${esc(e.loc)}</loc><lastmod>${e.lastmod.toISOString()}</lastmod>${e.image ? `<image:image><image:loc>${esc(e.image)}</image:loc></image:image>` : ""}</url>`).join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
}
