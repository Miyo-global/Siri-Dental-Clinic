import { describe, expect, it } from "vitest";
import { dedupeKey, leadInputSchema, parseUtm } from "@/lib/crm/leads";

describe("leadInputSchema", () => {
  it("accepts and normalises a valid lead", () => {
    const d = leadInputSchema.parse({ name: "  Asha Rao ", phone: "098480 22345", email: "Asha@Example.com", source: "chatbot", service: "Implants", utm: { campaign: "diwali", medium: "" } });
    expect(d).toMatchObject({ name: "Asha Rao", phone: "+919848022345", email: "asha@example.com", source: "chatbot", service: "Implants", utm: { campaign: "diwali" } });
    expect(d.utm).not.toHaveProperty("medium");
  });
  it("needs a phone or an email", () => {
    const r = leadInputSchema.safeParse({ name: "A", source: "website" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/phone number or an email/);
  });
  it("rejects a bad phone", () => {
    const r = leadInputSchema.safeParse({ name: "A", phone: "12345", source: "website" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/valid phone/);
  });
  it("maps an unknown source to other and a missing one to website", () => {
    expect(leadInputSchema.parse({ name: "A", email: "a@b.in", source: "tiktok" }).source).toBe("other");
    expect(leadInputSchema.parse({ name: "A", email: "a@b.in", source: "" }).source).toBe("website");
  });
  it("caps the message length", () => {
    expect(leadInputSchema.safeParse({ name: "A", email: "a@b.in", source: "website", message: "x".repeat(2001) }).success).toBe(false);
  });
});

describe("parseUtm", () => {
  it("reads utm tags and the landing path", () => {
    const { utm, source } = parseUtm("https://www.siridental.clinic/treatments/implants?utm_source=instagram&utm_medium=social&utm_campaign=smile");
    expect(utm).toEqual({ source: "instagram", medium: "social", campaign: "smile", landing: "/treatments/implants" });
    expect(source).toBe("instagram");
  });
  it("infers google ads from gclid and facebook from fbclid", () => {
    expect(parseUtm(new URLSearchParams("gclid=abc")).source).toBe("google_ads");
    expect(parseUtm("?fbclid=xyz").source).toBe("facebook");
    expect(parseUtm("?utm_source=google&utm_medium=cpc").source).toBe("google_ads");
    expect(parseUtm("?utm_source=google&utm_medium=organic").source).toBe("google_search");
  });
  it("uses the referrer host when there are no tags", () => {
    const { utm, source } = parseUtm("/contact", "https://www.google.co.in/search?q=dentist");
    expect(utm).toEqual({ landing: "/contact", referrer: "google.co.in" });
    expect(source).toBe("google_search");
    expect(parseUtm("/contact", "https://example.com/").source).toBeNull();
  });
});

describe("dedupeKey", () => {
  it("prefers the normalised phone, then email", () => {
    expect(dedupeKey("98480 22345", "a@b.in")).toBe("p:+919848022345");
    expect(dedupeKey("+91 98480-22345")).toBe("p:+919848022345");
    expect(dedupeKey(null, " A@B.in ")).toBe("e:a@b.in");
    expect(dedupeKey("", "")).toBeNull();
  });
});
