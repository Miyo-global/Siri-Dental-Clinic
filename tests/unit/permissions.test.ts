import { describe, expect, it } from "vitest";
import { assertCan, can, canEditPost, ROLES, usesBlog, type Action } from "@/lib/permissions";

describe("blog permissions (unchanged)", () => {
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

describe("clinic CRM roles", () => {
  const grid: [Action, owner: boolean, receptionist: boolean, doctor: boolean, marketing: boolean][] = [
    ["patients.view", true, true, true, false],
    ["patients.edit", true, true, true, false],
    ["patients.clinical", true, false, true, false],
    ["leads.view", true, true, false, true],
    ["leads.edit", true, true, false, true],
    ["inbox.use", true, true, false, true],
    ["invoices.view", true, true, true, false],
    ["invoices.edit", true, true, false, false],
    ["invoices.void", true, false, false, false],
    ["reports.view", true, false, false, true],
    ["automations.manage", true, false, false, true],
    ["webhooks.manage", true, false, false, false],
    ["connectors.manage", true, false, false, false],
    ["crm.settings", true, false, false, false],
    ["users.manage", true, false, false, false],
    ["audit.view", true, false, false, false],
    ["post.publish", true, false, false, true],
    ["appointments.view", true, true, true, false],
    ["appointments.edit", true, true, true, false],
  ];
  it.each(grid)("%s", (action, owner, receptionist, doctor, marketing) => {
    expect(can("owner", action)).toBe(owner);
    expect(can("receptionist", action)).toBe(receptionist);
    expect(can("doctor", action)).toBe(doctor);
    expect(can("marketing", action)).toBe(marketing);
  });
  it("owner and admin are equal", () => {
    for (const [a] of grid) expect(can("owner", a)).toBe(can("admin", a));
  });
  it("blog-only roles never see the CRM", () => {
    for (const r of ["writer", "reviewer", "editor"] as const) {
      expect(can(r, "crm.view")).toBe(false);
      expect(can(r, "patients.view")).toBe(false);
    }
  });
  it("blog menu only for roles that write", () => {
    expect(usesBlog("receptionist")).toBe(false);
    expect(usesBlog("doctor")).toBe(false);
    expect(usesBlog("marketing")).toBe(true);
  });
  it("every role is listed", () => expect(ROLES).toHaveLength(12));
  it("only roles with patients.all see every patient", () => {
    expect(can("receptionist", "patients.all")).toBe(true);
    expect(can("doctor", "patients.all")).toBe(false);
    expect(can("assistant", "patients.all")).toBe(false);
  });
  it("receptionist, manager, assistant and marketing never see clinical notes", () => {
    for (const r of ["receptionist", "manager", "assistant", "marketing", "support"] as const) expect(can(r, "patients.clinical")).toBe(false);
  });
  it("marketing and support cannot open patient records", () => {
    expect(can("marketing", "patients.view")).toBe(false);
    expect(can("support", "patients.view")).toBe(false);
  });
  it("appointments follow patient access: assistant works the queue, support and marketing see none", () => {
    expect(can("assistant", "appointments.edit")).toBe(true);
    expect(can("manager", "appointments.edit")).toBe(true);
    expect(can("support", "appointments.view")).toBe(false);
    expect(can("marketing", "appointments.view")).toBe(false);
  });
  it("support is read only and patient has nothing", () => {
    for (const a of ["leads.edit", "invoices.edit", "patients.edit", "users.manage"] as const) expect(can("support", a)).toBe(false);
    expect(can("patient", "crm.view")).toBe(false);
  });
});
