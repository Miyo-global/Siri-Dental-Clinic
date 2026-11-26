import { describe, expect, it } from "vitest";
import { isValidSlug, slugify } from "@/lib/slug";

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
