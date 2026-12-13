import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { headers } from "next/headers";
import { cache } from "react";
import { and, eq, sql } from "drizzle-orm";
import { sendOutbound } from "./crm/channels";
import { rateLimit } from "./ratelimit";
import { db, schema } from "./db";
import type { Role } from "./permissions";

/** Optional extra allow-list from env. Staff are allowed by an active account or a pending invite in the database. */
export const allowedEmails = () =>
  (process.env.ADMIN_ALLOWED_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/**
 * One-click demo sign-in for local and preview testing. Set DEMO_LOGINS to {"role":["email","password"],...}
 * (scripts/seed-qa.ts prints it). Passwords stay on the server; only role names reach the login page.
 * Hard off on Vercel production and on any siridental.clinic host, whatever the env var says:
 * on a live CRM it would let anyone on the internet sign in as the owner.
 */
export function demoLoginsAllowed(host: string | null | undefined): boolean {
  if (process.env.VERCEL_ENV === "production") return false;
  const h = (host || "").toLowerCase().split(":")[0];
  return !!h && !h.endsWith("siridental.clinic");
}

export async function demoLogins(): Promise<Record<string, [string, string]>> {
  if (!demoLoginsAllowed((await headers()).get("host"))) return {};
  try { return JSON.parse(process.env.DEMO_LOGINS || "{}"); } catch { return {}; }
}

/** A new account may be created for the first user, an invited email or an env-listed email. */
export async function mayCreateAccount(email: string): Promise<boolean> {
  const e = email.toLowerCase();
  if (allowedEmails().includes(e)) return true;
  const [[invite], [{ n }]] = await Promise.all([
    db().select({ k: schema.settings.key }).from(schema.settings).where(eq(schema.settings.key, `invite:${e}`)),
    db().select({ n: sql<number>`count(*)::int` }).from(schema.user),
  ]);
  return !!invite || n === 0;
}

function trustedOrigins() {
  const list = ["https://adm.siridental.clinic", "https://crm.siridental.clinic", "https://beta.siridental.clinic", "http://localhost:3000"];
  if (process.env.NEXT_PUBLIC_SITE_URL) list.push(process.env.NEXT_PUBLIC_SITE_URL);
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_BRANCH_URL) list.push(`https://${process.env.VERCEL_BRANCH_URL}`);
  return list;
}

let _auth: ReturnType<typeof makeAuth> | null = null;
function makeAuth() {
  return betterAuth({
    appName: "Siri Dental Admin",
    secret: process.env.AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    trustedOrigins: trustedOrigins(),
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, rateLimit: schema.authRateLimit },
    }),
    emailAndPassword: {
      enabled: true, minPasswordLength: 12, autoSignIn: false, resetPasswordTokenExpiresIn: 60 * 30,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Sends only when an email provider is configured. Without one, the owner resets the password from Staff.
        const r = await sendOutbound({ channel: "email", to: user.email, subject: "Reset your Siri Dental password",
          body: `Someone asked to reset the password for ${user.email}. Open this link within 30 minutes to choose a new one: ${url}\n\nIf this was not you, ignore this email.` });
        console.info(`password reset email: ${r.status}${r.error ? ` (${r.error})` : ""}`);
      },
    },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60, cookieCache: { enabled: false } },
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "patient", input: false }, active: { type: "boolean", required: false, defaultValue: true, input: false }, branchIds: { type: "json", required: false, input: false } } },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 5 }, "/request-password-reset": { window: 300, max: 3 }, "/sign-up/email": { window: 300, max: 3 } },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (u) => {
            if (!(await mayCreateAccount(u.email))) {
              throw new APIError("FORBIDDEN", { message: "This email is not on the staff allow-list." });
            }
            return { data: u };
          },
        },
      },
      session: {
        create: {
          before: async (s) => {
            const [u] = await db().select({ id: schema.user.id }).from(schema.user)
              .where(and(eq(schema.user.id, s.userId), eq(schema.user.active, true)));
            if (!u) {
              throw new APIError("FORBIDDEN", { message: "Access revoked." });
            }
            return { data: s };
          },
        },
      },
    },
    // Atomic per-IP and per-account limits for sign-in and reset. They run for HTTP calls and for the
    // server actions (auth.api.*), which skip better-auth's own HTTP rate limiter.
    hooks: { before: createAuthMiddleware(async (ctx) => {
      const rule = AUTH_LIMITS[ctx.path];
      if (!rule) return;
      const email = String((ctx.body as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase();
      const ip = (ctx.headers?.get("x-forwarded-for") ?? ctx.request?.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
      const ok = (await rateLimit(`${rule.key}:ip:${ip}`, ...rule.ip)) && (!email || (await rateLimit(`${rule.key}:acct:${email}`, ...rule.account)));
      if (!ok) throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Please wait a few minutes and try again." });
    }) },
    plugins: [nextCookies()],
  });
}

/** [max, windowSeconds] per IP and per account email. */
const AUTH_LIMITS: Record<string, { key: string; ip: [number, number]; account: [number, number] }> = {
  "/sign-in/email": { key: "signin", ip: [5, 60], account: [10, 900] },
  "/request-password-reset": { key: "reset", ip: [3, 300], account: [1, 60] },
  "/reset-password": { key: "resetpw", ip: [10, 300], account: [10, 300] },
};

export function auth() {
  if (!_auth) _auth = makeAuth();
  return _auth;
}

export type StaffSession = { userId: string; email: string; name: string; role: Role; branchIds: number[] };

/** Cached per request: the layout and the page both ask, but the session is read once. */
export const getStaff = cache(async (): Promise<StaffSession | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: Role; active?: boolean; branchIds?: number[] };
  if (u.active === false) return null;
  return { userId: u.id, email: u.email, name: u.name, role: (u.role as Role) || "patient", branchIds: Array.isArray(u.branchIds) ? u.branchIds : [] };
});
