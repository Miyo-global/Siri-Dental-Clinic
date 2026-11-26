import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins/two-factor";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { db, schema } from "./db";
import type { Role } from "./permissions";

export const allowedEmails = () =>
  (process.env.ADMIN_ALLOWED_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

function trustedOrigins() {
  const list = ["https://adm.siridental.clinic", "https://beta.siridental.clinic", "http://localhost:3000"];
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
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, twoFactor: schema.twoFactor, rateLimit: schema.authRateLimit },
    }),
    emailAndPassword: { enabled: true, minPasswordLength: 12, autoSignIn: false },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60, cookieCache: { enabled: false } },
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "writer", input: false }, active: { type: "boolean", required: false, defaultValue: true, input: false } } },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 5 }, "/two-factor/verify-totp": { window: 60, max: 5 }, "/sign-up/email": { window: 300, max: 3 } },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (u) => {
            if (!allowedEmails().includes(u.email.toLowerCase())) {
              throw new APIError("FORBIDDEN", { message: "This email is not on the staff allow-list." });
            }
            return { data: u };
          },
        },
      },
      session: {
        create: {
          before: async (s) => {
            const [u] = await db().select({ email: schema.user.email, active: schema.user.active }).from(schema.user)
              .where((await import("drizzle-orm")).eq(schema.user.id, s.userId));
            if (!u || !u.active || !allowedEmails().includes(u.email.toLowerCase())) {
              throw new APIError("FORBIDDEN", { message: "Access revoked." });
            }
            return { data: s };
          },
        },
      },
    },
    plugins: [twoFactor({ issuer: "Siri Dental" }), nextCookies()],
  });
}

export function auth() {
  if (!_auth) _auth = makeAuth();
  return _auth;
}

export type StaffSession = { userId: string; email: string; name: string; role: Role; mfa: boolean };

export async function getStaff(): Promise<StaffSession | null> {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: Role; twoFactorEnabled?: boolean; active?: boolean };
  if (u.active === false) return null;
  if (!allowedEmails().includes(u.email.toLowerCase())) return null;
  return { userId: u.id, email: u.email, name: u.name, role: (u.role as Role) || "writer", mfa: !!u.twoFactorEnabled };
}
