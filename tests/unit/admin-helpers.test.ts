import { describe, expect, it } from "vitest";
import { diffWords } from "../../lib/admin/diff";
import { slugChangePlan, validRedirectPath } from "../../lib/admin/redirects";
import { istLocalToUtc, utcToIstLocal, istDayKey, monthGrid, shiftMonth } from "../../lib/admin/ist";
import { publishDenial, checklistComplete, BULK_OPS } from "../../lib/admin/gate";
import { videoEmbedUrl } from "../../lib/admin/embed";
import { can } from "../../lib/permissions";

describe("diffWords", () => {
  it("marks additions and deletions", () => {
    const d = diffWords("the quick brown fox", "the slow brown fox jumps");
    expect(d.filter((p) => p.type === "del").map((p) => p.text.trim())).toEqual(["quick"]);
    expect(d.filter((p) => p.type === "add").map((p) => p.text.trim()).join(" ")).toContain("slow");
    expect(d.filter((p) => p.type === "add").map((p) => p.text).join("")).toContain("jumps");
  });
  it("rebuilds both sides", () => {
    const a = "one two three four", b = "zero one three four five";
    const d = diffWords(a, b);
    expect(d.filter((p) => p.type !== "add").map((p) => p.text).join("")).toBe(a);
    expect(d.filter((p) => p.type !== "del").map((p) => p.text).join("")).toBe(b);
  });
  it("identical input is one same part", () => {
    expect(diffWords("a b", "a b")).toEqual([{ type: "same", text: "a b" }]);
  });
});

describe("slugChangePlan", () => {
  it("does nothing when slug unchanged", () => {
    expect(slugChangePlan("a", "a", []).upsert).toBeNull();
  });
  it("adds old to new and retargets chains", () => {
    const p = slugChangePlan("old", "new", [
      { id: 1, from: "/blogs/older", to: "/blogs/old" },
      { id: 2, from: "/blogs/new", to: "/blogs/old" },
      { id: 3, from: "/blogs/x", to: "/blogs/y" },
    ]);
    expect(p.upsert).toEqual({ from: "/blogs/old", to: "/blogs/new" });
    expect(p.retarget).toEqual([{ id: 1, to: "/blogs/new" }]);
    expect(p.remove).toEqual([2]);
  });
  it("validates redirect paths", () => {
    expect(validRedirectPath("/blogs/a")).toBe(true);
    expect(validRedirectPath("blogs/a")).toBe(false);
    expect(validRedirectPath("//evil.com")).toBe(false);
  });
});

describe("IST conversion", () => {
  it("converts IST wall time to UTC and back", () => {
    const d = istLocalToUtc("2026-11-27T09:30");
    expect(d.toISOString()).toBe("2026-11-27T04:00:00.000Z");
    expect(utcToIstLocal(d)).toBe("2026-11-27T09:30");
  });
  it("crosses midnight correctly", () => {
    const d = istLocalToUtc("2026-01-01T02:00");
    expect(d.toISOString()).toBe("2025-12-31T20:30:00.000Z");
    expect(istDayKey(d)).toBe("2026-01-01");
  });
  it("rejects invalid input", () => {
    expect(() => istLocalToUtc("2026-02-30T10:00")).toThrow();
    expect(() => istLocalToUtc("tomorrow")).toThrow();
  });
  it("builds a 6 week Monday-first grid", () => {
    const g = monthGrid("2026-11");
    expect(g).toHaveLength(42);
    expect(g[0].key).toBe("2026-10-26");
    expect(g.filter((c) => c.inMonth)).toHaveLength(30);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("role gating", () => {
  it("requires role and MFA to publish", () => {
    expect(publishDenial({ role: "writer", mfa: true }, "post.publish")).toMatch(/role/);
    expect(publishDenial({ role: "admin", mfa: false }, "post.publish")).toMatch(/two-step/);
    expect(publishDenial({ role: "editor", mfa: true }, "post.schedule")).toBeNull();
  });
  it("bulk ops map to permissions writers lack", () => {
    for (const perm of Object.values(BULK_OPS)) expect(can("writer", perm)).toBe(false);
    expect(can("editor", BULK_OPS.delete)).toBe(true);
  });
  it("checklist must be fully ticked", () => {
    expect(checklistComplete({ medical_accuracy: true })).toBe(false);
    expect(checklistComplete({ medical_accuracy: true, no_claims: true, sources: true, disclaimer: true, plain_language: true })).toBe(true);
  });
});

describe("videoEmbedUrl", () => {
  it("maps YouTube and Vimeo to privacy friendly embeds", () => {
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
    expect(videoEmbedUrl("https://example.com/x")).toBeNull();
  });
});
