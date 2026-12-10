import { describe, expect, it } from "vitest";
import { fullTitle } from "@/lib/seo";
import { isLiveInComingSoon } from "@/lib/site";
import { auditHtml } from "@/lib/seo-audit";

describe("titles", () => {
  it("adds the suffix and stays within 60 chars", () => {
    expect(fullTitle("Privacy policy")).toBe("Privacy policy | Siri Dental Hospital");
    expect(fullTitle("A".repeat(70)).length).toBeLessThanOrEqual(60);
  });
});

describe("coming soon routing", () => {
  it("keeps the blog, legal pages and SEO files live", () => {
    for (const p of ["/", "/blogs", "/blogs/x", "/blogs/category/treatments", "/privacy", "/sitemap.xml", "/robots.txt", "/blogs/rss.xml"]) expect(isLiveInComingSoon(p)).toBe(true);
    for (const p of ["/locations", "/doctors", "/about", "/book"]) expect(isLiveInComingSoon(p)).toBe(true);
  });
  it("sends other routes home", () => {
    for (const p of ["/pricing", "/aboutx", "/blogsx"]) expect(isLiveInComingSoon(p)).toBe(false);
  });
});

describe("seo audit", () => {
  it("passes a clean page and catches problems", () => {
    const ok = `<html lang="en-IN"><head><title>Page title here | Siri Dental, Hyderabad</title><meta name="description" content="${"d".repeat(150)}"><link rel="canonical" href="https://www.siridental.clinic/x"><meta property="og:image" content="https://www.siridental.clinic/og.jpg"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">{"@type":"Dentist"}</script></head><body><p class="eyebrow">Blog</p><h1>T</h1><h2>A</h2><p>x</p><img src="a" alt=""></body></html>`;
    expect(auditHtml("/x", 200, ok).problems).toEqual([]);
    const bad = auditHtml("/y", 200, `<html lang="en"><body><h1>a</h1><h1>b</h1><h3>c</h3><img src="x"></body></html>`);
    expect(bad.problems.join(" ")).toMatch(/2 H1/);
    expect(bad.problems.join(" ")).toMatch(/skipped heading/);
    expect(bad.problems.join(" ")).toMatch(/without alt/);
  });
});

import { fitDescription } from "@/lib/seo";
describe("fitDescription", () => {
  it("pads short text into range", () => {
    const d = fitDescription("x".repeat(130));
    expect(d.length).toBeGreaterThanOrEqual(140);
    expect(d.length).toBeLessThanOrEqual(160);
  });
  it("trims long text at a word boundary", () => {
    const d = fitDescription("word ".repeat(50));
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.endsWith(".")).toBe(true);
  });
  it("leaves in-range text alone", () => expect(fitDescription("y".repeat(150))).toBe("y".repeat(150)));
});

describe("team byline", () => {
  it("treats the shared team profile as the clinic and dentists as people", async () => {
    const { authorName, authorJsonLd, isOrgAuthor } = await import("@/lib/seo");
    for (const n of ["Siri Dental team", "Admin", "siri admin", "Editorial"]) expect(isOrgAuthor(n)).toBe(true);
    expect(isOrgAuthor("Dr. Meera Iyer")).toBe(false);
    expect(authorName("Admin")).toBe("Siri Dental team");
    expect(authorJsonLd({ name: "Siri Dental team", slug: "siri-dental-team" })).toEqual({ "@id": expect.stringMatching(/#organization$/) });
    expect(authorJsonLd({ name: "Dr. Meera Iyer", slug: "dr-meera-iyer" })).toMatchObject({ "@type": "Person" });
  });
});
