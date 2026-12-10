import { listPublished } from "@/lib/content";
import { absUrl } from "@/lib/site";

export const revalidate = 3600;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const { items } = await listPublished({ limit: 50 });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Siri Dental blog</title>
<link>${absUrl("/blogs")}</link>
<atom:link href="${absUrl("/blogs/rss.xml")}" rel="self" type="application/rss+xml"/>
<description>Calm answers to your dental questions, from Siri Dental across Andhra Pradesh and Telangana.</description>
<language>en-IN</language>
${items.map((p) => `<item><title>${esc(p.title)}</title><link>${absUrl(`/blogs/${p.slug}`)}</link><guid isPermaLink="true">${absUrl(`/blogs/${p.slug}`)}</guid>${p.publishedAt ? `<pubDate>${p.publishedAt.toUTCString()}</pubDate>` : ""}<description>${esc(p.excerpt || p.deck || "")}</description>${p.category ? `<category>${esc(p.category.name)}</category>` : ""}</item>`).join("\n")}
</channel>
</rss>`;
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
