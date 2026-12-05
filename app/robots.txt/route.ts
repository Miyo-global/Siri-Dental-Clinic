import { headers } from "next/headers";
import { isBeta, PROD_ORIGIN } from "@/lib/site";

export async function GET() {
  const host = ((await headers()).get("host") || "").toLowerCase();
  const blocked = isBeta || host.startsWith("adm.") || host.startsWith("crm.");
  const body = blocked
    ? "User-agent: *\nDisallow: /\n"
    : `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /blogs/search\n\nSitemap: ${PROD_ORIGIN}/sitemap.xml\n`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", ...(blocked ? { "X-Robots-Tag": "noindex, nofollow" } : {}) } });
}
