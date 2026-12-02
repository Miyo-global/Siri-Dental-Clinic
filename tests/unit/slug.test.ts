import { describe, expect, it } from "vitest";
import { isValidSlug, mediaName, slugify, slugTyping } from "@/lib/slug";

describe("slugTyping (slug field while typing)", () => {
  it("keeps hyphens typed one key at a time", () => {
    let v = "";
    for (const ch of "qa-test-x") v = slugTyping(v + ch);
    expect(v).toBe("qa-test-x");
  });
  it("lowercases, turns spaces and symbols into single hyphens", () => {
    expect(slugTyping("QA Test__X")).toBe("qa-test-x");
    expect(slugTyping("--a--b")).toBe("a-b");
  });
  it("is cleaned to a valid slug by slugify on blur", () => {
    expect(isValidSlug(slugify(slugTyping("qa-test-")))).toBe(true);
  });
});

describe("mediaName", () => {
  it("drops the random upload prefix", () => {
    expect(mediaName("https://x.r2.dev/uploads/2026/12/7223d9c188a3-smile-clinic.png")).toBe("smile-clinic.png");
  });
});

describe("slugify", () => {
  it("lowercases, hyphenates and strips punctuation", () => {
    expect(slugify("Does a Root Canal Hurt? What really happens!")).toBe("does-a-root-canal-hurt-what-really-happens");
  });
  it("drops apostrophes and accents", () => {
    expect(slugify("Your child's first visit: café")).toBe("your-childs-first-visit-cafe");
  });
  it("caps length at 80 without trailing hyphen", () => {
    const s = slugify("a ".repeat(100));
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-")).toBe(false);
  });
  it("validates", () => {
    expect(isValidSlug("root-canal")).toBe(true);
    expect(isValidSlug("Root-Canal")).toBe(false);
    expect(isValidSlug("root--canal")).toBe(false);
    expect(isValidSlug("-root")).toBe(false);
  });
});
