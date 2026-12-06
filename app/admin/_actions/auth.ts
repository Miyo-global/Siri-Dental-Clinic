"use server";

import { and, eq } from "drizzle-orm";
import { emailConfigured } from "@/lib/crm/channels";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { db, schema } from "@/lib/db";
import { audit } from "@/lib/audit";
import { auth, demoLogins } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { act, formObj, UserError, type Result } from "@/lib/admin/guard";
import { normalizePhone } from "@/lib/crm/format";
import { canManage, type Role } from "@/lib/permissions";

const { user, account, session } = schema;
const GENERIC = "Email, mobile or password is wrong.";

async function ip() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Turns an email or a +91 mobile into the account email. Returns null when nothing matches. */
async function resolveEmail(identifier: string): Promise<string | null> {
  const id = identifier.trim().toLowerCase();
  if (id.includes("@")) return id;
  const phone = normalizePhone(id);
  if (!phone) return null;
  const [u] = await db().select({ email: user.email }).from(user).where(eq(user.phone, phone));
  return u?.email ?? null;
}

export async function signInStaff(fd: FormData): Promise<Result> {
  const d = z.object({ identifier: z.string().trim().min(3).max(200), password: z.string().min(1).max(128) }).safeParse(formObj(fd));
  if (!d.success) return { ok: false, error: "Enter your email or mobile and your password." };
  const email = await resolveEmail(d.data.identifier);
  if (!email) return { ok: false, error: GENERIC };
  try {
    await auth().api.signInEmail({ body: { email, password: d.data.password }, headers: await headers() });
    return { ok: true };
  } catch (e) {
    const status = (e as { status?: string })?.status;
    if (status === "FORBIDDEN") return { ok: false, error: "This account is switched off. Ask the clinic owner." };
    if (status === "TOO_MANY_REQUESTS") return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." };
    return { ok: false, error: GENERIC };
  }
}

export async function signInDemo(role: string): Promise<Result> {
  const d = (await demoLogins())[role];
  if (!d) return { ok: false, error: "Demo sign-in is switched off." };
  if (!(await rateLimit(`demo:${await ip()}`, 20, 300))) return { ok: false, error: "Too many sign-ins. Please wait five minutes." };
  try {
    await auth().api.signInEmail({ body: { email: d[0], password: d[1] }, headers: await headers() });
    return { ok: true };
  } catch (e) {
    const status = (e as { status?: string })?.status;
    return { ok: false, error: status === "TOO_MANY_REQUESTS" ? "Too many sign-ins. Please wait a minute." : "Demo sign-in failed. Please try again." };
  }
}

export async function requestReset(fd: FormData): Promise<Result<{ emailOn: boolean }>> {
  const identifier = String(fd.get("identifier") || "").trim();
  const emailOn = emailConfigured();
  if (!identifier) return { ok: false, error: "Enter your email or mobile." };
  if (!(await rateLimit(`reset:${await ip()}`, 5, 900))) return { ok: false, error: "Too many attempts. Please wait fifteen minutes." };
  const email = await resolveEmail(identifier);
  if (email) {
    try {
      await auth().api.requestPasswordReset({ body: { email, redirectTo: "/admin/reset" }, headers: await headers() });
    } catch (e) {
      // Same answer whether or not the account exists, except when the limit is hit.
      if ((e as { status?: string })?.status === "TOO_MANY_REQUESTS") return { ok: false, error: "A reset link was sent recently. Check your inbox, or wait a minute and try again." };
    }
  }
  return { ok: true, emailOn };
}

/** Owner or manager sets a new password for a staff member and signs them out everywhere. */
export async function setStaffPassword(fd: FormData) {
  return act("users.manage", async (s) => {
    const d = z.object({ id: z.string().min(1), password: z.string().min(12, "Use at least 12 characters.").max(128) }).parse(formObj(fd));
    if (d.id === s.userId) throw new UserError("Change your own password from My account.");
    const [t] = await db().select({ role: user.role }).from(user).where(eq(user.id, d.id));
    if (!t || !canManage(s.role, t.role as Role)) throw new UserError("Only someone above this person's role can reset their password.");
    const hash = await hashPassword(d.password);
    const r = await db().update(account).set({ password: hash, updatedAt: new Date() })
      .where(and(eq(account.userId, d.id), eq(account.providerId, "credential"))).returning({ id: account.id });
    if (!r.length) throw new UserError("This person has no password sign-in yet.");
    await db().delete(session).where(eq(session.userId, d.id));
    await audit(s, "user.password_reset", "user", d.id);
  });
}

const Prefs = z.object({
  theme: z.enum(["system", "light", "dark"]),
  language: z.enum(["en", "te", "hi"]),
  notifyLeads: z.string().optional(),
  notifyInvoices: z.string().optional(),
  notifyMessages: z.string().optional(),
});

export async function savePrefs(fd: FormData) {
  return act(null, async (s) => {
    const d = Prefs.parse(formObj(fd));
    const prefs = { theme: d.theme, language: d.language, notify: { leads: !!d.notifyLeads, invoices: !!d.notifyInvoices, messages: !!d.notifyMessages } };
    await db().update(user).set({ prefs, updatedAt: new Date() }).where(eq(user.id, s.userId));
    const jar = await cookies();
    if (d.theme === "system") jar.delete("adm-theme");
    else jar.set("adm-theme", d.theme, { path: "/", maxAge: 31536000, sameSite: "lax" });
    await audit(s, "user.prefs", "user", s.userId);
  });
}
