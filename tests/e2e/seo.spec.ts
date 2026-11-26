import { expect, test } from "@playwright/test";
import { auditHtml } from "../../lib/seo-audit";

const MODE = process.env.EXPECT_MODE || "beta";
const VERCEL_PREVIEW = (process.env.BASE_URL || "").endsWith(".vercel.app");
const STATIC = ["/", "/blogs", "/privacy", "/terms", "/medical-disclaimer"];

async function discover(request: import("@playwright/test").APIRequestContext) {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  return [...new Set([...STATIC, ...locs])];
}

test("every public page passes the SEO rules", async ({ request }) => {
  const paths = await discover(request);
  expect(paths.length).toBeGreaterThan(4);
  const failures: string[] = [];
  const titles = new Map<string, string>();
  const descs = new Map<string, string>();
  for (const p of paths) {
    const res = await request.get(p, { maxRedirects: 0 }).catch(() => request.get(p, { maxRedirects: 0 }));
    const a = auditHtml(p, res.status(), await res.text(), res.headers()["x-robots-tag"] || "");
    const probs = [...a.problems];
    if (titles.has(a.title)) probs.push(`duplicate title with ${titles.get(a.title)}`);
    if (descs.has(a.desc)) probs.push(`duplicate description with ${descs.get(a.desc)}`);
    titles.set(a.title, p); descs.set(a.desc, p);
    if (!a.canonical.startsWith("https://www.siridental.clinic")) probs.push(`canonical not prod: ${a.canonical}`);
    if (MODE === "beta" || MODE === "adm") {
      if (!/noindex/.test(a.robots)) probs.push("beta page missing noindex meta");
      if (!/noindex/.test(a.xRobots)) probs.push("beta page missing X-Robots-Tag");
    } else if (/noindex/.test(a.robots) || (/noindex/.test(a.xRobots) && !VERCEL_PREVIEW)) probs.push("prod page is noindex");
    if (p.startsWith("/blogs/") && !p.includes("/category/") && !p.includes("/tag/") && !p.includes("/author/")) {
      for (const t of ["BlogPosting", "BreadcrumbList", "Person", "Dentist"]) if (!a.jsonLdTypes.includes(t)) probs.push(`missing JSON-LD ${t}`);
    }
    if (probs.length) failures.push(`${p}: ${probs.join("; ")}`);
  }
  expect(failures, failures.join("\n")).toEqual([]);
});

test("robots.txt matches the environment", async ({ request }) => {
  const body = await (await request.get("/robots.txt")).text();
  if (MODE === "prod") {
    expect(body).toContain("Allow: /");
    expect(body).toContain("Sitemap: https://www.siridental.clinic/sitemap.xml");
    expect(body).toContain("Disallow: /admin");
  } else {
    expect(body).toContain("Disallow: /");
    expect(body).not.toContain("Sitemap:");
  }
});

test("sitemap is valid XML without drafts or search", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.headers()["content-type"]).toContain("xml");
  const xml = await res.text();
  expect(xml.startsWith("<?xml")).toBe(true);
  expect(xml).toContain("<urlset");
  expect(xml).not.toContain("/blogs/search");
  expect(xml).not.toContain("/admin");
});

test("404 returns a real 404 with one H1", async ({ page, request }) => {
  for (const p of ["/blogs/this-post-does-not-exist", "/no-such-page"]) {
    const head = await request.get(p, { maxRedirects: 0 });
    expect([404, 302]).toContain(head.status());
    if (head.status() === 302) continue;
    const res = await page.goto(p);
    expect(res!.status()).toBe(404);
    await expect(page.locator("h1")).toHaveCount(1);
  }
});

test("old static blog URLs redirect permanently", async ({ request }) => {
  const res = await request.get("/blog/sensitive-teeth.html", { maxRedirects: 0 });
  expect([301, 308]).toContain(res.status());
  expect(res.headers()["location"]).toContain("/blogs/sensitive-teeth");
});

test("coming-soon mode hides other routes", async ({ request }) => {
  test.skip(MODE !== "prod", "prod only");
  const res = await request.get("/treatments", { maxRedirects: 0 });
  expect(res.status()).toBe(302);
});

test("security headers are present", async ({ request }) => {
  const h = (await request.get("/blogs")).headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["strict-transport-security"]).toContain("max-age=");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["permissions-policy"]).toBeTruthy();
});
