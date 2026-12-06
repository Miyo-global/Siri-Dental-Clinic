/**
 * Creates or resets one QA-TEST staff account per staff role.
 * Passwords are random and written ONLY to qa-accounts.local.txt (git-ignored). Never commit them.
 * The same file holds a DEMO_LOGINS line: put that value in the DEMO_LOGINS env var to show
 * one-click sign-in buttons on the login page. Remove the env var to hide them.
 *
 *   npx tsx --env-file=.env.development.local scripts/seed-qa.ts
 *
 * Their emails must also be in ADMIN_ALLOWED_EMAILS for sign-in to work.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import * as schema from "../lib/db/schema";
import type { Role } from "../lib/permissions";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const db = drizzle(neon(url), { schema });
const domain = process.env.QA_EMAIL_DOMAIN || "siridental.clinic";

const ACCOUNTS: { role: Role; name: string; branchIds?: number[] }[] = [
  { role: "owner", name: "QA-TEST Owner" },
  { role: "admin", name: "QA-TEST Admin" },
  { role: "manager", name: "QA-TEST Manager" },
  { role: "receptionist", name: "QA-TEST Receptionist" },
  { role: "doctor", name: "QA-TEST Doctor" },
  { role: "assistant", name: "QA-TEST Assistant", branchIds: [2, 3] },
  { role: "marketing", name: "QA-TEST Marketing" },
  { role: "support", name: "QA-TEST Support" },
  { role: "editor", name: "QA-TEST Editor" },
  { role: "reviewer", name: "QA-TEST Reviewer" },
  { role: "writer", name: "QA-TEST Writer" },
];
const demo: Record<string, [string, string]> = {};

const lines: string[] = [`# QA-TEST accounts for ${new URL(url).host.split(".")[0]} (generated ${new Date().toISOString()}). Do not commit.`];
for (const a of ACCOUNTS) {
  const email = `qa-${a.role}@${domain}`;
  const password = randomBytes(12).toString("base64url") + "!9a";
  const hash = await hashPassword(password);
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
  let id = existing?.id;
  if (id) {
    await db.update(schema.user).set({ role: a.role, active: true, name: a.name, ...(a.branchIds && { branchIds: a.branchIds }), updatedAt: new Date() }).where(eq(schema.user.id, id));
    await db.update(schema.account).set({ password: hash, updatedAt: new Date() })
      .where(and(eq(schema.account.userId, id), eq(schema.account.providerId, "credential")));
  } else {
    id = randomUUID();
    await db.insert(schema.user).values({ id, name: a.name, email, emailVerified: true, role: a.role, active: true, branchIds: a.branchIds ?? [] });
    await db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
  }
  lines.push(`${a.role.padEnd(13)} ${email}  ${password}`);
  demo[a.role] = [email, password];
}
lines.push("", `DEMO_LOGINS=${JSON.stringify(demo)}`);
writeFileSync("qa-accounts.local.txt", lines.join("\n") + "\n", { mode: 0o600 });
console.log(`QA accounts ready. Emails: ${ACCOUNTS.map((a) => `qa-${a.role}@${domain}`).join(", ")}. Passwords written to qa-accounts.local.txt`);
