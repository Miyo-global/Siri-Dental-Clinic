import { describe, expect, it } from "vitest";
import { comingSoon, SOON } from "@/lib/coming-soon";
import { CATEGORIES, SERVICES } from "@/lib/services";

describe("booking is coming soon", () => {
  it("returns the booking message and never succeeds", () => {
    const r = comingSoon("booking");
    expect(r.ok).toBe(false);
    expect(r.soon).toBe(true);
    expect(r.message).toBe(SOON.booking);
  });
});

describe("services catalogue", () => {
  it("has unique slugs", () => {
    const slugs = SERVICES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
  it("puts every service in a known category, and every category has services", () => {
    const ids = new Set(CATEGORIES.map((c) => c.id));
    for (const s of SERVICES) {
      expect(ids.has(s.category)).toBe(true);
      expect(s.leadService.length).toBeGreaterThan(0);
    }
    for (const c of CATEGORIES) expect(SERVICES.some((s) => s.category === c.id)).toBe(true);
  });
});
