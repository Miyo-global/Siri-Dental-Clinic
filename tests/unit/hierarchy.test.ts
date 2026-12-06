import { expect, test } from "vitest";
import { canAssign, canManage } from "@/lib/permissions";

test("owner manages admins, admins manage staff but not each other or the owner", () => {
  expect(canManage("owner", "admin")).toBe(true);
  expect(canManage("admin", "admin")).toBe(false);
  expect(canManage("admin", "owner")).toBe(false);
  expect(canManage("manager", "owner")).toBe(false);
  expect(canManage("manager", "admin")).toBe(false);
  expect(canManage("manager", "receptionist")).toBe(true);
  expect(canManage("receptionist", "writer")).toBe(false);
});

test("nobody can hand out owner; you can only hand out roles below yours", () => {
  expect(canAssign("owner", "owner")).toBe(false);
  expect(canAssign("owner", "admin")).toBe(true);
  expect(canAssign("admin", "admin")).toBe(false);
  expect(canAssign("admin", "manager")).toBe(true);
  expect(canAssign("manager", "manager")).toBe(false);
  expect(canAssign("manager", "doctor")).toBe(true);
});
