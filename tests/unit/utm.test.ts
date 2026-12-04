import { describe, expect, it } from "vitest";
import { captureUtm, UTM_KEY } from "@/lib/utm";

const fakeStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe("captureUtm", () => {
  it("records UTM tags, click ids, landing path and an outside referrer", () => {
    const s = fakeStore();
    const u = captureUtm("https://www.siridental.clinic/treatments?utm_source=google&utm_medium=cpc&utm_campaign=implants&utm_term=dentist&utm_content=a&gclid=abc&fbclid=xyz&x=1", "https://www.google.com/search?q=dentist", s);
    expect(u).toEqual({ source: "google", medium: "cpc", campaign: "implants", term: "dentist", content: "a", gclid: "abc", fbclid: "xyz", landing: "/treatments", referrer: "https://www.google.com/search" });
    expect(JSON.parse(s.m.get(UTM_KEY)!)).toEqual(u);
  });

  it("keeps the first touch for the session", () => {
    const s = fakeStore();
    captureUtm("https://www.siridental.clinic/?utm_source=instagram", "", s);
    const second = captureUtm("https://www.siridental.clinic/contact?utm_source=google", "https://www.siridental.clinic/", s);
    expect(second.source).toBe("instagram");
    expect(second.landing).toBe("/");
  });

  it("ignores same-site referrers and empty tags, and recovers from a corrupt entry", () => {
    const s = fakeStore();
    s.setItem(UTM_KEY, "{not json");
    const u = captureUtm("https://www.siridental.clinic/contact?utm_source=", "https://www.siridental.clinic/blogs", s);
    expect(u).toEqual({ landing: "/contact" });
  });
});
