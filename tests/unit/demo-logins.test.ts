import { afterEach, expect, test, vi } from "vitest";
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/db", () => ({ db: () => ({}), schema: {} }));
vi.mock("@/lib/crm/channels", () => ({ sendOutbound: async () => {} }));
const { demoLoginsAllowed } = await import("@/lib/auth");

afterEach(() => { delete process.env.VERCEL_ENV; });

test("demo sign-in never runs on the live CRM hosts or Vercel production", () => {
  expect(demoLoginsAllowed("adm.siridental.clinic")).toBe(false);
  expect(demoLoginsAllowed("crm.siridental.clinic")).toBe(false);
  expect(demoLoginsAllowed("adm.localhost:3200")).toBe(true);
  expect(demoLoginsAllowed("x-preview.vercel.app")).toBe(true);
  expect(demoLoginsAllowed("")).toBe(false);
  process.env.VERCEL_ENV = "production";
  expect(demoLoginsAllowed("x-preview.vercel.app")).toBe(false);
});
