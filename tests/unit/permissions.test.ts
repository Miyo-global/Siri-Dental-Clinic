import { describe, expect, it } from "vitest";
import { assertCan, can, canEditPost } from "@/lib/permissions";

describe("permissions", () => {
  it("writer cannot publish", () => expect(can("writer", "post.publish")).toBe(false));
  it("reviewer cannot delete", () => expect(can("reviewer", "post.delete")).toBe(false));
  it("reviewer can approve", () => expect(can("reviewer", "post.approve")).toBe(true));
  it("editor can publish but not manage users", () => {
    expect(can("editor", "post.publish")).toBe(true);
    expect(can("editor", "users.manage")).toBe(false);
  });
  it("admin can do everything", () => expect(can("admin", "settings.manage")).toBe(true));
  it("no role means no access", () => expect(can(null, "post.create")).toBe(false));
  it("writer edits only own posts", () => {
    expect(canEditPost("writer", "u1", "u1")).toBe(true);
    expect(canEditPost("writer", "u1", "u2")).toBe(false);
    expect(canEditPost("editor", "u1", "u2")).toBe(true);
  });
  it("assertCan throws", () => expect(() => assertCan("writer", "post.publish")).toThrow(/Permission denied/));
});
