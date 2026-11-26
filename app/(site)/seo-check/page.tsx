import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { isBeta } from "@/lib/site";
import { sitemapData } from "@/lib/content";
import { auditHtml, type PageAudit } from "@/lib/seo-audit";

export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "SEO check | Siri Dental beta" }, robots: { index: false, follow: false } };

export default async function SeoCheck() {
  if (!isBeta) notFound();
  const h = await headers();
  const host = h.get("host") || "localhost:3000";
  const proto = host.startsWith("localhost") ? "http" : "https";
  const origin = `${proto}://${host}`;
  const d = await sitemapData();
  const paths = ["/", "/coming-soon", "/blogs", "/blogs/search?q=tooth", "/privacy", "/terms", "/medical-disclaimer",
    ...d.posts.map((p) => `/blogs/${p.slug}`), ...d.categories.map((c) => `/blogs/category/${c.slug}`),
    ...d.tags.map((t) => `/blogs/tag/${t.slug}`), ...d.authors.map((a) => `/blogs/author/${a.slug}`)];
  const auth = h.get("authorization");
  const results: PageAudit[] = await Promise.all(paths.map(async (p) => {
    const res = await fetch(origin + p, { cache: "no-store", headers: auth ? { authorization: auth } : {} });
    return auditHtml(p, res.status, await res.text(), res.headers.get("x-robots-tag") || "");
  }));
  const bad = results.filter((r) => r.problems.length).length;
  return (
    <main id="main" style={{ padding: "40px clamp(16px,4vw,48px)", fontSize: 14 }}>
      <p className="eyebrow">Beta only</p>
      <h1 style={{ fontSize: 40 }}>SEO check</h1>
      <p style={{ marginTop: 10 }}>{results.length} pages checked, {bad} with problems. Beta pages are expected to show robots noindex,nofollow; everything else should match production.</p>
      <div style={{ overflowX: "auto", marginTop: 24 }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr>{["URL", "Title (len)", "Description (len)", "Canonical", "Robots", "H1", "Eyebrow", "No alt", "JSON-LD", "Outline", "Problems"].map((c) => <th key={c} scope="col" style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #7FA9A2" }}>{c}</th>)}</tr></thead>
          <tbody>{results.map((r) => (
            <tr key={r.url} style={{ verticalAlign: "top", borderBottom: "1px solid rgba(127,169,162,.4)" }}>
              <td style={{ padding: 8 }}><a href={r.url}>{r.url}</a></td>
              <td style={{ padding: 8 }}>{r.title} ({r.titleLen})</td>
              <td style={{ padding: 8, maxWidth: 280 }}>{r.desc} ({r.descLen})</td>
              <td style={{ padding: 8 }}>{r.canonical}</td>
              <td style={{ padding: 8 }}>{r.robots}<br />{r.xRobots}</td>
              <td style={{ padding: 8 }}>{r.h1Count}</td>
              <td style={{ padding: 8 }}>{r.eyebrowBeforeH1 ? "yes" : "no"}</td>
              <td style={{ padding: 8 }}>{r.imgsMissingAlt}</td>
              <td style={{ padding: 8 }}>{r.jsonLdTypes.join(", ")}</td>
              <td style={{ padding: 8 }}><details><summary>{r.outline.length} headings</summary><ul>{r.outline.map((o, i) => <li key={i}>{o}</li>)}</ul></details></td>
              <td style={{ padding: 8, color: r.problems.length ? "#B42318" : "#2F7D5B", fontWeight: 600 }}>{r.problems.length ? `✕ ${r.problems.join("; ")}` : "✓ OK"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </main>
  );
}
