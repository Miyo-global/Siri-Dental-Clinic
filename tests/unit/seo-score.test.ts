import { describe, expect, it } from "vitest";
import { publishBlockers, seoScore, PUBLISH_MIN_SCORE } from "@/lib/seo-score";

const words = (n: number) => Array.from({ length: n }, (_, i) => (i % 12 === 11 ? "calm." : "calm")).join(" ");
const good = {
  title: "Does a root canal hurt?",
  slug: "does-a-root-canal-hurt",
  seoTitle: "Does a root canal hurt? What happens, step by step",
  metaDescription: "Worried a root canal will hurt? Here is exactly what happens in the chair, how it feels afterwards, and why most people say it felt like a long filling.",
  focusKeyword: "root canal",
  bodyHtml: `<p>A root canal is calm.</p><h2>Why a root canal</h2><p>${words(320)}</p><p><a href="/blogs/a">a</a> <a href="/blogs/b">b</a> <a href="/blogs/c">c</a> <a href="https://www.nhs.uk/x">nhs</a></p><img src="/x.jpg" alt="chair">`,
  coverImage: "/c.jpg", coverAlt: "A dental chair", ogImage: null, authorId: 1, reviewerId: 2,
};

describe("seo score", () => {
  it("scores a complete post at or above the gate", () => {
    expect(seoScore(good).score).toBeGreaterThanOrEqual(PUBLISH_MIN_SCORE);
  });
  it("penalises missing keyword, short body and bad lengths", () => {
    const r = seoScore({ ...good, focusKeyword: "", bodyHtml: "<p>short</p>", metaDescription: "too short", seoTitle: "x" });
    expect(r.score).toBeLessThan(PUBLISH_MIN_SCORE);
    expect(r.checks.find((c) => c.id === "words")!.pass).toBe(false);
  });
  it("flags an H1 in the body and images without alt", () => {
    const r = seoScore({ ...good, bodyHtml: good.bodyHtml + "<h1>no</h1><img src='/y.jpg'>" });
    expect(r.checks.find((c) => c.id === "no_h1")!.pass).toBe(false);
    expect(r.checks.find((c) => c.id === "img_alt")!.pass).toBe(false);
  });
  it("counts title length 50 to 60", () => {
    expect(seoScore({ ...good, seoTitle: "a".repeat(49) }).checks.find((c) => c.id === "title_len")!.pass).toBe(false);
    expect(seoScore({ ...good, seoTitle: "a".repeat(55) }).checks.find((c) => c.id === "title_len")!.pass).toBe(true);
  });
});

describe("publish gate", () => {
  it("blocks drafts that were never approved", () => {
    expect(publishBlockers({ ...good, status: "draft" })).toContain("A medical reviewer must approve the post first.");
  });
  it("allows an approved, complete post", () => {
    expect(publishBlockers({ ...good, status: "approved" })).toEqual([]);
  });
  it("blocks missing reviewer and cover alt", () => {
    const b = publishBlockers({ ...good, status: "approved", reviewerId: null, coverAlt: "" });
    expect(b.join(" ")).toMatch(/reviewer/);
    expect(b.join(" ")).toMatch(/alt text/);
  });
});
