import { describe, expect, it } from "vitest";
import { comingSoon, SOON } from "@/lib/coming-soon";
import { parseHours } from "@/lib/crm/appointments";
import { CATEGORIES, SERVICES } from "@/lib/services";

describe("coming soon helper", () => {
  it("never succeeds and no longer covers booking", () => {
    const r = comingSoon("feature");
    expect(r.ok).toBe(false);
    expect(r.soon).toBe(true);
    expect(r.message).toBe(SOON.feature);
    expect("booking" in SOON).toBe(false);
  });
});

describe("booking uses the clinic's opening hours", () => {
  it("matches the hours on the site", () => expect(parseHours("9:30 AM to 9:00 PM, all days")).toEqual({ open: 570, close: 1260 }));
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
