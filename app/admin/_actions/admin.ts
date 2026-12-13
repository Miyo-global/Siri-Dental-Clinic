"use server";

import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { auth, getStaff } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { act, formObj, UserError, type Result } from "@/lib/admin/guard";
import { ASSIGNABLE_ROLES, canAssign, canManage, ROLES, type Role } from "@/lib/permissions";
import { normalizePhone } from "@/lib/crm/format";

const { settings, user, session } = schema;
const RESERVED = /^(invite:|views:)/;

/** Loads the target account and refuses unless the signed-in person ranks above it (owner > admin > manager > staff). */
async function managedTarget(actor: Role, id: string) {
  const [t] = await db().select({ id: user.id, role: user.role }).from(user).where(eq(user.id, id));
  if (!t) throw new UserError("That account no longer exists.");
  if (!canManage(actor, t.role as Role)) throw new UserError("Only someone above this person's role can change their account.");
  return t;
}
const assignable = (actor: Role, role: Role) => {
  if (!canAssign(actor, role)) throw new UserError(role === "owner" ? "There is only one owner. The owner role cannot be given out." : "You can only give roles below your own.");
};

export async function saveSetting(fd: FormData) {
  return act("settings.manage", async (s) => {
    const d = z.object({
      key: z.string().trim().regex(/^[a-z0-9_.-]{2,60}$/, "Key can use lowercase letters, numbers, dots, dashes and underscores."),
      value: z.string().max(10000),
    }).parse(formObj(fd));
    if (RESERVED.test(d.key)) throw new UserError("That key name is reserved.");
    let value: unknown = d.value;
    try { value = JSON.parse(d.value); } catch { }
    await db().insert(settings).values({ key: d.key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
    await audit(s, "setting.save", "setting", d.key);
  });
}

export async function deleteSetting(fd: FormData) {
  return act("settings.manage", async (s) => {
    const key = z.string().min(1).parse(fd.get("key"));
    if (RESERVED.test(key)) throw new UserError("That key name is reserved.");
    await db().delete(settings).where(eq(settings.key, key));
    await audit(s, "setting.delete", "setting", key);
  });
}

export async function inviteUser(fd: FormData) {
  return act("users.manage", async (s) => {
    const d = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email."), role: z.enum(ASSIGNABLE_ROLES as [Role, ...Role[]]), phone: z.string().optional() }).parse(formObj(fd));
    const phone = d.phone?.trim() ? normalizePhone(d.phone) : null;
    if (d.phone?.trim() && !phone) throw new UserError("Enter a valid mobile number, like 98480 12345.");
    assignable(s.role, d.role);
    const branchIds = fd.getAll("branch").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const [exists] = await db().select({ id: user.id }).from(user).where(eq(user.email, d.email));
    if (exists) throw new UserError("This person already has an account.");
    const value = { role: d.role, phone, branchIds, by: s.email, at: new Date().toISOString() };
    await db().insert(settings).values({ key: `invite:${d.email}`, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
    await audit(s, "user.invite", "user", d.email, { role: d.role });
  });
}

export async function revokeInvite(fd: FormData) {
  return act("users.manage", async (s) => {
    const email = z.string().trim().toLowerCase().email().parse(fd.get("email"));
    await db().delete(settings).where(eq(settings.key, `invite:${email}`));
    await audit(s, "user.invite_revoke", "user", email);
  });
}

export async function setUserRole(fd: FormData) {
  return act("users.manage", async (s) => {
    const d = z.object({ id: z.string().min(1), role: z.enum(ASSIGNABLE_ROLES as [Role, ...Role[]]) }).parse(formObj(fd));
    if (d.id === s.userId) throw new UserError("You cannot change your own role.");
    await managedTarget(s.role, d.id);
    assignable(s.role, d.role);
    await db().update(user).set({ role: d.role, updatedAt: new Date() }).where(eq(user.id, d.id));
    await audit(s, "user.role", "user", d.id, { role: d.role });
  });
}

export async function setUserAccess(fd: FormData) {
  return act("users.manage", async (s) => {
    const d = z.object({ id: z.string().min(1), phone: z.string().optional() }).parse(formObj(fd));
    const phone = d.phone?.trim() ? normalizePhone(d.phone) : null;
    if (d.phone?.trim() && !phone) throw new UserError("Enter a valid mobile number, like 98480 12345.");
    if (d.id !== s.userId) await managedTarget(s.role, d.id);
    const branchIds = fd.getAll("branch").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (phone) {
      const [taken] = await db().select({ id: user.id }).from(user).where(eq(user.phone, phone));
      if (taken && taken.id !== d.id) throw new UserError("Another staff account already uses this mobile.");
    }
    await db().update(user).set({ phone, branchIds, updatedAt: new Date() }).where(eq(user.id, d.id));
    await audit(s, "user.access", "user", d.id, { branchIds, phone: phone ? "set" : "none" });
  });
}

export async function setUserActive(fd: FormData) {
  return act("users.manage", async (s) => {
    const d = z.object({ id: z.string().min(1), active: z.enum(["1", "0"]) }).parse(formObj(fd));
    if (d.id === s.userId) throw new UserError("You cannot deactivate yourself.");
    await managedTarget(s.role, d.id);
    const active = d.active === "1";
    await db().update(user).set({ active, updatedAt: new Date() }).where(eq(user.id, d.id));
    if (!active) await db().delete(session).where(eq(session.userId, d.id));
    await audit(s, active ? "user.activate" : "user.deactivate", "user", d.id);
  });
}

export async function saveView(fd: FormData) {
  return act("post.create", async (s) => {
    const d = z.object({ name: z.string().trim().min(1, "Name the view.").max(40), query: z.string().max(500) }).parse(formObj(fd));
    const key = `views:${s.userId}`;
    const [row] = await db().select().from(settings).where(eq(settings.key, key));
    const views = ((row?.value as { name: string; query: string }[]) || []).filter((v) => v.name !== d.name);
    const value = [...views, { name: d.name, query: d.query.replace(/^\?/, "") }].slice(-12);
    await db().insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  });
}

export async function deleteView(fd: FormData) {
  return act("post.create", async (s) => {
    const name = z.string().min(1).parse(fd.get("name"));
    const key = `views:${s.userId}`;
    const [row] = await db().select().from(settings).where(eq(settings.key, key));
    const value = ((row?.value as { name: string; query: string }[]) || []).filter((v) => v.name !== name);
    await db().update(settings).set({ value, updatedAt: new Date() }).where(eq(settings.key, key));
  });
}

const Setup = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});

export async function setupAccount(fd: FormData): Promise<Result> {
  try {
    if (await getStaff()) return { ok: false, error: "You are already signed in." };
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!(await rateLimit(`setup:${ip}`, 5, 600))) return { ok: false, error: "Too many attempts. Please wait ten minutes." };
    const d = Setup.parse(formObj(fd));
    const generic = { ok: false as const, error: "This email cannot create an account. Ask an admin for an invite." };
    const [{ n }] = await db().select({ n: sql<number>`count(*)::int` }).from(user);
    const [invite] = await db().select().from(settings).where(eq(settings.key, `invite:${d.email}`));
    if (n > 0 && !invite) return generic;
    const iv = (invite?.value ?? {}) as { role?: (typeof ROLES)[number]; phone?: string | null; branchIds?: number[] };
    const role = n === 0 ? "owner" : (iv.role ?? "patient");
    await auth().api.signUpEmail({ body: { email: d.email, password: d.password, name: d.name } });
    const [created] = await db().update(user).set({ role: ROLES.includes(role) ? role : "patient", phone: iv.phone ?? null, branchIds: iv.branchIds ?? [], updatedAt: new Date() })
      .where(eq(user.email, d.email)).returning({ id: user.id });
    if (invite) await db().delete(settings).where(eq(settings.key, invite.key));
    await audit(created ? { userId: created.id, email: d.email } : null, n === 0 ? "user.setup_first_admin" : "user.setup_invited", "user", d.email, { role });
    return { ok: true };
  } catch (e) {
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message || "Please check the form." };
    const msg = (e as { body?: { message?: string } })?.body?.message;
    return { ok: false, error: msg || "Account could not be created. Please try again." };
  }
}
